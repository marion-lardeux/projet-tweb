const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
    createHandshake, clientKeyMessage, serverKeyMessage, readKeyMessage,
    deriveKeys, createChannel, MAX_MESSAGE_BYTES
} = require('../../src/common/crypto');

function negotiate() {
    const client = createHandshake();
    const server = createHandshake();
    const clientMsg = JSON.parse(JSON.stringify(clientKeyMessage(client)));
    const serverMsg = JSON.parse(JSON.stringify(serverKeyMessage(server)));
    const fromClient = readKeyMessage(clientMsg, 'client-key', 'clientNonce');
    const fromServer = readKeyMessage(serverMsg, 'server-key', 'serverNonce');
    return {
        client, server, clientMsg, serverMsg, fromClient, fromServer,
        clientKeys: deriveKeys(client, fromServer.publicKey, client.nonce, fromServer.nonce),
        serverKeys: deriveKeys(server, fromClient.publicKey, fromClient.nonce, server.nonce)
    };
}

function channels() {
    const n = negotiate();
    return {client: createChannel(n.clientKeys), server: createChannel(n.serverKeys)};
}

function flipFirstByte(base64) {
    const buffer = Buffer.from(base64, 'base64');
    buffer[0] ^= 0x01;
    return buffer.toString('base64');
}

describe('Négociation ECDH', function () {
    it('le client et le serveur obtiennent les mêmes clés, sans que la clé privée circule', function () {
        const n = negotiate();
        assert.equal(n.clientKeys.encryptionKey.length, 32);
        assert.equal(n.clientKeys.macKey.length, 32);
        assert.deepEqual(n.clientKeys.encryptionKey, n.serverKeys.encryptionKey);
        assert.deepEqual(n.clientKeys.macKey, n.serverKeys.macKey);
        assert.notDeepEqual(n.clientKeys.encryptionKey, n.clientKeys.macKey);

        const wire = JSON.stringify([n.clientMsg, n.serverMsg]);
        assert.ok(!wire.includes(n.client.ecdh.getPrivateKey('base64')));
        assert.ok(!wire.includes(n.server.ecdh.getPrivateKey('base64')));
    });

    it('le secret brut calculé des deux côtés est identique', function () {
        const client = createHandshake();
        const server = createHandshake();
        const a = client.ecdh.computeSecret(server.ecdh.getPublicKey());
        const b = server.ecdh.computeSecret(client.ecdh.getPublicKey());
        assert.deepEqual(a, b);
    });

    it('deux connexions successives donnent des clés différentes (paires éphémères)', function () {
        const first = negotiate();
        const second = negotiate();
        assert.notDeepEqual(first.clientKeys.encryptionKey, second.clientKeys.encryptionKey);
        assert.notDeepEqual(first.clientKeys.macKey, second.clientKeys.macKey);
    });

    it('HKDF : l\'ordre des nonces fait partie du contrat', function () {
        const n = negotiate();
        const swapped = deriveKeys(n.client, n.fromServer.publicKey, n.fromServer.nonce, n.client.nonce);
        assert.notDeepEqual(swapped.encryptionKey, n.serverKeys.encryptionKey);
    });
});

describe('Messages de clé invalides', function () {
    it('un message de clé invalide est refusé', function () {
        const good = clientKeyMessage(createHandshake());
        const cases = {
            'mauvaise action': {...good, action: 'server-key'},
            'mauvaise courbe': {...good, curve: 'secp256k1'},
            'clé publique absente': {...good, publicKey: undefined},
            'clé publique pas en base64': {...good, publicKey: '***pas-du-base64***'},
            'clé publique trop courte': {...good, publicKey: Buffer.alloc(33, 2).toString('base64')},
            'clé publique non compressée mal préfixée': {...good, publicKey: Buffer.alloc(65, 7).toString('base64')},
            'nonce trop court': {...good, clientNonce: Buffer.alloc(8).toString('base64')},
            'nonce absent': {...good, clientNonce: undefined},
            'ce n\'est pas un objet': 'bonjour',
            'null': null
        };
        for (const [name, message] of Object.entries(cases)) {
            assert.throws(() => readKeyMessage(message, 'client-key', 'clientNonce'), {message: 'invalid-key-message'}, name);
        }
    });

    it('un point qui n\'est pas sur la courbe est refusé sans faire tomber le programme', function () {
        const fake = Buffer.concat([Buffer.from([0x04]), crypto.randomBytes(64)]);
        const message = {...clientKeyMessage(createHandshake()), publicKey: fake.toString('base64')};
        const peer = readKeyMessage(message, 'client-key', 'clientNonce');
        const mine = createHandshake();
        assert.throws(() => deriveKeys(mine, peer.publicKey, peer.nonce, mine.nonce), {message: 'invalid-key-message'});
    });
});

describe('Enveloppe chiffrée', function () {
    it('aller-retour dans les deux sens', function () {
        const {client, server} = channels();
        const request = {action: 'auth', name: 'vincent', password: 'mot-de-passe-fictif', texte: 'é à ü ✓'};
        assert.deepEqual(server.open(client.seal(request)), request);
        const answer = {action: 'auth-result', ok: true, code: 'ok'};
        assert.deepEqual(client.open(server.seal(answer)), answer);
    });

    it('deux messages identiques donnent des chiffrés différents', function () {
        const {client} = channels();
        const message = {action: 'client-broadcast', msg: 'bonjour'};
        const a = client.seal(message);
        const b = client.seal(message);
        assert.notEqual(a.iv, b.iv);
        assert.notEqual(a.ciphertext, b.ciphertext);
        assert.notEqual(a.mac, b.mac);
        assert.deepEqual([a.sequence, b.sequence], [1, 2]);
    });

    it('le contenu en clair n\'apparaît pas dans l\'enveloppe', function () {
        const {client} = channels();
        const text = JSON.stringify(client.seal({action: 'auth', name: 'vincent', password: 'mot-de-passe-fictif'}));
        assert.ok(!text.includes('mot-de-passe-fictif'));
        assert.ok(!text.includes('vincent'));
    });

    it('IV, texte chiffré, HMAC, séquence ou version modifiés sont rejetés', function () {
        const {client, server} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'bonjour'});
        const tampered = {
            'IV altéré': {...envelope, iv: flipFirstByte(envelope.iv)},
            'texte chiffré altéré': {...envelope, ciphertext: flipFirstByte(envelope.ciphertext)},
            'HMAC altéré': {...envelope, mac: flipFirstByte(envelope.mac)},
            'séquence modifiée': {...envelope, sequence: 2},
            'version modifiée': {...envelope, version: 2}
        };
        for (const [name, bad] of Object.entries(tampered)) {
            assert.throws(() => server.open(bad), {message: 'invalid-envelope'}, name);
        }
        assert.deepEqual(server.open(envelope), {action: 'client-broadcast', msg: 'bonjour'});
    });

    it('format invalide (champs manquants, mauvaises tailles, mauvais types) rejeté', function () {
        const {client, server} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'x'});
        const bad = [
            null, 'texte', [], {},
            {...envelope, action: 'autre'},
            {...envelope, iv: undefined},
            {...envelope, iv: Buffer.alloc(8).toString('base64')},
            {...envelope, mac: Buffer.alloc(16).toString('base64')},
            {...envelope, ciphertext: Buffer.alloc(15).toString('base64')},
            {...envelope, ciphertext: ''},
            {...envelope, ciphertext: '***'},
            {...envelope, sequence: '1'},
            {...envelope, sequence: 0},
            {...envelope, sequence: 1.5}
        ];
        for (const item of bad) {
            assert.throws(() => server.open(item), {message: 'invalid-envelope'});
        }
    });

    it('un message trop grand est refusé à l\'envoi', function () {
        const {client} = channels();
        assert.throws(() => client.seal({msg: 'x'.repeat(MAX_MESSAGE_BYTES + 1)}), {message: 'message-too-large'});
    });
});

describe('Sessions et rejeu', function () {
    it('une autre session ne peut pas lire l\'enveloppe', function () {
        const {client} = channels();
        const {server: otherServer} = channels();
        assert.throws(() => otherServer.open(client.seal({action: 'client-broadcast', msg: 'x'})), {message: 'invalid-envelope'});
    });

    it('une enveloppe déjà acceptée est rejetée', function () {
        const {client, server} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'une seule fois'});
        server.open(envelope);
        assert.throws(() => server.open(envelope), {message: 'invalid-envelope'});
    });

    it('une ancienne enveloppe est rejetée même après de nouveaux messages', function () {
        const {client, server} = channels();
        const first = client.seal({msg: 'un'});
        const second = client.seal({msg: 'deux'});
        server.open(first);
        server.open(second);
        assert.throws(() => server.open(first), {message: 'invalid-envelope'});
    });

    it('séquence : un saut est rejeté, puis l\'ordre normal est accepté', function () {
        const {client, server} = channels();
        const e1 = client.seal({msg: 'un'});
        const e2 = client.seal({msg: 'deux'});
        const e3 = client.seal({msg: 'trois'});
        assert.throws(() => server.open(e3), {message: 'invalid-envelope'});
        assert.throws(() => server.open(e2), {message: 'invalid-envelope'});
        assert.equal(server.open(e1).msg, 'un');
        assert.equal(server.open(e2).msg, 'deux');
        assert.equal(server.open(e3).msg, 'trois');
    });

    it('chaque champ de l\'enveloppe, supprimé ou remplacé, provoque un rejet', function () {
        const {client, server} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'bonjour'});
        for (const field of ['action', 'version', 'sequence', 'iv', 'ciphertext', 'mac']) {
            const missing = {...envelope};
            delete missing[field];
            assert.throws(() => server.open(missing), {message: 'invalid-envelope'}, field + ' supprimé');
            assert.throws(() => server.open({...envelope, [field]: 12345}), {message: 'invalid-envelope'}, field + ' remplacé par un nombre');
            assert.throws(() => server.open({...envelope, [field]: null}), {message: 'invalid-envelope'}, field + ' remplacé par null');
        }
        assert.equal(server.open(envelope).msg, 'bonjour');
    });
});

describe('Altérations exhaustives et limites', function () {
    it('chaque octet du texte chiffré ou du HMAC modifié provoque un rejet', function () {
        const {client, server} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'bonjour'});
        for (const field of ['ciphertext', 'mac', 'iv']) {
            const bytes = Buffer.from(envelope[field], 'base64');
            for (let i = 0; i < bytes.length; i++) {
                const copy = Buffer.from(bytes);
                copy[i] ^= 0x01;
                assert.throws(() => server.open({...envelope, [field]: copy.toString('base64')}), {message: 'invalid-envelope'}, `${field}[${i}]`);
            }
        }
        assert.equal(server.open(envelope).msg, 'bonjour');
    });

    it('taille : un texte chiffré démesuré est rejeté avant tout calcul', function () {
        const {client, server} = channels();
        const envelope = client.seal({msg: 'x'});
        const huge = Buffer.alloc(MAX_MESSAGE_BYTES + 1024, 1).toString('base64');
        assert.throws(() => server.open({...envelope, ciphertext: huge}), {message: 'invalid-envelope'});
    });

    it('limite connue (voir README) : une enveloppe renvoyée à son expéditeur est acceptée', function () {
        const {client} = channels();
        const envelope = client.seal({action: 'client-broadcast', msg: 'renvoyé'});
        assert.deepEqual(client.open(envelope), {action: 'client-broadcast', msg: 'renvoyé'});
    });
});