const crypto = require('node:crypto');

const CURVE = 'prime256v1';
const CONTEXT = 'messagerie-tcp-v1';
const VERSION = 1;
const MAX_MESSAGE_BYTES = 64 * 1024;
const MAX_SEQUENCE = 0xFFFFFFFF;

function fromBase64(value) {
    return typeof value === 'string' ? Buffer.from(value, 'base64') : Buffer.alloc(0);
}

function createHandshake() {
    const ecdh = crypto.createECDH(CURVE);
    ecdh.generateKeys();
    return {ecdh: ecdh, nonce: crypto.randomBytes(16)};
}

function clientKeyMessage(handshake) {
    return {
        action: 'client-key',
        curve: CURVE,
        publicKey: handshake.ecdh.getPublicKey('base64'),
        clientNonce: handshake.nonce.toString('base64')
    };
}

function serverKeyMessage(handshake) {
    return {
        action: 'server-key',
        curve: CURVE,
        publicKey: handshake.ecdh.getPublicKey('base64'),
        serverNonce: handshake.nonce.toString('base64')
    };
}

function readKeyMessage(message, expectedAction, nonceField) {
    if (!message || message.action !== expectedAction || message.curve !== CURVE) {
        throw new Error('invalid-key-message');
    }
    const publicKey = fromBase64(message.publicKey);
    const nonce = fromBase64(message[nonceField]);
    if (publicKey.length !== 65 || publicKey[0] !== 0x04 || nonce.length !== 16) {
        throw new Error('invalid-key-message');
    }
    return {publicKey: publicKey, nonce: nonce};
}

function deriveKeys(handshake, peerPublicKey, clientNonce, serverNonce) {
    let sharedSecret;
    try {
        sharedSecret = handshake.ecdh.computeSecret(peerPublicKey);
    } catch (err) {
        throw new Error('invalid-key-message');
    }
    const salt = Buffer.concat([clientNonce, serverNonce]);
    const material = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, salt, Buffer.from(CONTEXT), 64));
    return {
        encryptionKey: material.subarray(0, 32),
        macKey: material.subarray(32, 64)
    };
}

// Données signées par le HMAC : version (1 octet) | séquence (4 octets) | IV (16 octets) | texte chiffré.
function computeMac(macKey, sequence, iv, ciphertext) {
    const header = Buffer.alloc(5);
    header.writeUInt8(VERSION, 0);
    header.writeUInt32BE(sequence, 1);
    return crypto.createHmac('sha256', macKey).update(Buffer.concat([header, iv, ciphertext])).digest();
}

// Canal d'une connexion, avec un compteur par direction :
//  - seal() numérote les messages envoyés (1, 2, 3...) ;
//  - open() n'accepte que le numéro attendu (précédent + 1) : rejeu et trou sont rejetés.
function createChannel(keys) {
    let sendSequence = 0;
    let receiveSequence = 0;

    function reject() {
        return new Error('invalid-envelope');
    }

    return {
        seal(message) {
            if (sendSequence >= MAX_SEQUENCE) throw new Error('sequence-overflow');
            const plaintext = Buffer.from(JSON.stringify(message), 'utf8');
            if (plaintext.length > MAX_MESSAGE_BYTES) throw new Error('message-too-large');

            const sequence = sendSequence + 1;
            const iv = crypto.randomBytes(16);
            const cipher = crypto.createCipheriv('aes-256-cbc', keys.encryptionKey, iv);
            const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
            const mac = computeMac(keys.macKey, sequence, iv, ciphertext);

            sendSequence = sequence;
            return {
                action: 'secure',
                version: VERSION,
                sequence: sequence,
                iv: iv.toString('base64'),
                ciphertext: ciphertext.toString('base64'),
                mac: mac.toString('base64')
            };
        },

        open(envelope) {
            if (!envelope || envelope.action !== 'secure' || envelope.version !== VERSION) throw reject();
            if (envelope.sequence !== receiveSequence + 1) throw reject();

            const iv = fromBase64(envelope.iv);
            const ciphertext = fromBase64(envelope.ciphertext);
            const mac = fromBase64(envelope.mac);
            if (iv.length !== 16 || mac.length !== 32) throw reject();
            if (ciphertext.length === 0 || ciphertext.length % 16 !== 0 || ciphertext.length > MAX_MESSAGE_BYTES + 16) throw reject();

            const expected = computeMac(keys.macKey, envelope.sequence, iv, ciphertext);
            if (!crypto.timingSafeEqual(expected, mac)) throw reject();

            let message;
            try {
                const decipher = crypto.createDecipheriv('aes-256-cbc', keys.encryptionKey, iv);
                message = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8'));
            } catch (err) {
                throw reject();
            }
            if (typeof message !== 'object' || message === null) throw reject();

            receiveSequence = envelope.sequence;
            return message;
        }
    };
}

module.exports = {
    CURVE,
    createHandshake,
    clientKeyMessage,
    serverKeyMessage,
    readKeyMessage,
    deriveKeys,
    createChannel,
    MAX_MESSAGE_BYTES
};