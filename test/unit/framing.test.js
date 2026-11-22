const assert = require('node:assert/strict');
const {encode, createParser} = require('../../src/common/protocol');
const {createHandshake, clientKeyMessage, serverKeyMessage, readKeyMessage, deriveKeys, createChannel} = require('../../src/common/crypto');

function negotiateKeys() {
    const client = createHandshake();
    const server = createHandshake();
    const fromClient = readKeyMessage(clientKeyMessage(client), 'client-key', 'clientNonce');
    const fromServer = readKeyMessage(serverKeyMessage(server), 'server-key', 'serverNonce');
    return {
        clientKeys: deriveKeys(client, fromServer.publicKey, client.nonce, fromServer.nonce),
        serverKeys: deriveKeys(server, fromClient.publicKey, fromClient.nonce, server.nonce)
    };
}

function collect(maxLength) {
    const messages = [];
    const errors = [];
    const feed = createParser((m) => messages.push(m), (e) => errors.push(e.message), maxLength);
    return {messages, errors, feed};
}

describe('Encodage des messages', function () {
    it('termine chaque message par un retour à la ligne', function () {
        const line = encode({action: 'client-broadcast', msg: 'bonjour'});

        assert.ok(line.endsWith('\n'));
        assert.deepEqual(JSON.parse(line), {action: 'client-broadcast', msg: 'bonjour'});
    });

    it('conserve les espaces du contenu', function () {
        assert.deepEqual(JSON.parse(encode({msg: 'hello world'})), {msg: 'hello world'});
    });
});

describe('Reconstruction des messages', function () {
    it('reconstruit un message coupé en deux morceaux', function () {
        const bytes = Buffer.from(encode({action: 'client-send', msg: 'hello'}));

        for (let cut = 1; cut < bytes.length; cut++) {
            const {messages, errors, feed} = collect();
            feed(bytes.subarray(0, cut));
            feed(bytes.subarray(cut));

            assert.equal(errors.length, 0, 'coupure à ' + cut);
            assert.deepEqual(messages, [{action: 'client-send', msg: 'hello'}], 'coupure à ' + cut);
        }
    });

    it('reconstruit un message envoyé octet par octet', function () {
        const {messages, errors, feed} = collect();

        for (const byte of Buffer.from(encode({action: 'client-quit'}))) {
            feed(Buffer.from([byte]));
        }

        assert.equal(errors.length, 0);
        assert.deepEqual(messages, [{action: 'client-quit'}]);
    });

    it('reconstruit un caractère multi-octets coupé en deux, quelle que soit la coupure', function () {
        const bytes = Buffer.from(encode({msg: 'é✓np'}));

        for (let cut = 1; cut < bytes.length; cut++) {
            const {messages, feed} = collect();
            feed(bytes.subarray(0, cut));
            feed(bytes.subarray(cut));

            assert.deepEqual(messages, [{msg: 'é✓np'}], 'coupure à ' + cut);
        }
    });

    it('sépare plusieurs messages envoyés dans un seul paquet', function () {
        const {messages, errors, feed} = collect();

        feed(encode({action: 'client-quit'}) + encode({action: 'client-list-clients'}));

        assert.equal(errors.length, 0);
        assert.deepEqual(messages, [{action: 'client-quit'}, {action: 'client-list-clients'}]);
    });

    it('ignore les lignes vides', function () {
        const {messages, errors, feed} = collect();

        feed('\n\n' + encode({action: 'client-quit'}) + '\n');

        assert.equal(errors.length, 0);
        assert.deepEqual(messages, [{action: 'client-quit'}]);
    });
});

describe('Messages invalides', function () {
    it('signale un JSON invalide sans perdre le message suivant', function () {
        const {messages, errors, feed} = collect();

        feed('ceci n est pas du json\n' + encode({action: 'client-quit'}));

        assert.equal(errors.length, 1);
        assert.deepEqual(messages, [{action: 'client-quit'}]);
    });

    it('signale un message trop long et continue sur le suivant', function () {
        const {messages, errors, feed} = collect(50);

        feed(encode({msg: 'x'.repeat(41)}) + encode({action: 'client-quit'}));

        assert.deepEqual(errors, ['message-too-large']);
        assert.deepEqual(messages, [{action: 'client-quit'}]);
    });
});

describe('Tampon limité', function () {
    it('une ligne sans LF qui grossit est refusée une seule fois, puis ignorée jusqu\'au LF', function () {
        const {messages, errors, feed} = collect(100);

        for (let i = 0; i < 50; i++) feed(Buffer.from('x'.repeat(60)));

        assert.deepEqual(errors, ['message-too-large']);

        feed(Buffer.from('fin de la ligne trop longue\n{"apres":1}\n'));

        assert.deepEqual(messages, [{apres: 1}]);
        assert.deepEqual(errors, ['message-too-large']);
    });

    it('une ligne trop longue reçue en un seul morceau avec son LF est refusée', function () {
        const {messages, errors, feed} = collect(100);

        feed(Buffer.from('{"msg":"' + 'a'.repeat(200) + '"}\n{"suite":1}\n'));

        assert.deepEqual(errors, ['message-too-large']);
        assert.deepEqual(messages, [{suite: 1}]);
    });

    it('une ligne qui fait exactement la limite est acceptée', function () {
        const limit = 40;
        const line = JSON.stringify({m: 'a'.repeat(limit - 8)});
        assert.equal(line.length, limit);

        const {messages, errors, feed} = collect(limit);
        feed(Buffer.from(line + '\n'));

        assert.equal(errors.length, 0);
        assert.equal(messages.length, 1);
    });

    it('20 Mo sans LF avec la limite par défaut ne provoquent qu\'une erreur', function () {
        const {errors, feed} = collect();
        const chunk = Buffer.alloc(64 * 1024, 'x');

        for (let i = 0; i < 320; i++) feed(chunk);

        assert.deepEqual(errors, ['message-too-large']);
    });
});

describe('Cadrage du canal chiffré', function () {
    it('une enveloppe chiffrée coupée à n\'importe quel endroit est reconstituée puis déchiffrée', function () {
        const keys = negotiateKeys();
        const original = {action: 'client-broadcast', msg: 'bonjour é à ✓'};
        const bytes = Buffer.from(encode(createChannel(keys.clientKeys).seal(original)));

        for (let cut = 1; cut < bytes.length; cut++) {
            const {messages, errors, feed} = collect();
            feed(bytes.subarray(0, cut));
            feed(bytes.subarray(cut));

            assert.equal(errors.length, 0, 'coupure à ' + cut);
            assert.equal(messages.length, 1, 'coupure à ' + cut);
            assert.deepEqual(createChannel(keys.serverKeys).open(messages[0]), original, 'coupure à ' + cut);
        }
    });

    it('une enveloppe envoyée octet par octet est reconstituée puis déchiffrée', function () {
        const keys = negotiateKeys();
        const original = {action: 'client-broadcast', msg: 'octet par octet'};
        const bytes = Buffer.from(encode(createChannel(keys.clientKeys).seal(original)));
        const {messages, errors, feed} = collect();

        for (const byte of bytes) feed(Buffer.from([byte]));

        assert.equal(errors.length, 0);
        assert.deepEqual(createChannel(keys.serverKeys).open(messages[0]), original);
    });

    it('deux enveloppes regroupées dans un seul morceau donnent deux messages déchiffrés, dans l\'ordre', function () {
        const keys = negotiateKeys();
        const sender = createChannel(keys.clientKeys);
        const receiver = createChannel(keys.serverKeys);
        const first = {action: 'client-broadcast', msg: 'premier'};
        const second = {action: 'client-broadcast', msg: 'second'};

        const {messages, errors, feed} = collect();
        feed(Buffer.from(encode(sender.seal(first)) + encode(sender.seal(second))));

        assert.equal(errors.length, 0);
        assert.equal(messages.length, 2);
        assert.deepEqual(receiver.open(messages[0]), first);
        assert.deepEqual(receiver.open(messages[1]), second);
    });

    it('une enveloppe et demie, puis le reste : la moitié reste dans le tampon', function () {
        const keys = negotiateKeys();
        const sender = createChannel(keys.clientKeys);
        const receiver = createChannel(keys.serverKeys);
        const text = encode(sender.seal({msg: 'un'})) + encode(sender.seal({msg: 'deux'}));
        const cut = Math.floor(text.length * 0.75);

        const {messages, errors, feed} = collect();
        feed(Buffer.from(text.slice(0, cut)));
        assert.equal(messages.length, 1);

        feed(Buffer.from(text.slice(cut)));
        assert.equal(messages.length, 2);
        assert.equal(errors.length, 0);
        assert.deepEqual([receiver.open(messages[0]).msg, receiver.open(messages[1]).msg], ['un', 'deux']);
    });
});