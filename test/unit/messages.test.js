const assert = require('node:assert/strict');
const sinon = require('sinon');
const {serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverNonValid,
       serverUserConnected, serverUserDisconnected, serverCreateGroup, serverListGroups,
       serverJoinGroup, serverLeaveGroup, serverMembersGroup, serverBroadcastGroup,
       serverMessagesGroup, serverInviteGroup, serverKickGroup, serverBanGroup,
       serverUnbanGroup, serverStatesGroup, serverAuthResult, serverNewAdmin, serverDeleteGroup,
       serverHistory} = require('../../src/server/messages');
const {createMessageService} = require('../../src/server/messaging');

describe('Réponses de messagerie du serveur', function () {
    it('construit la réponse hello', function () {
        assert.deepEqual(serverHello('alice', 'Welcome alice'), {sender: 'alice', msg: 'Welcome alice', action: 'server-hello'});
    });

    it('construit server-hello sans msg pour les autres clients', function () {
        assert.deepEqual(serverHello('alice'), {sender: 'alice', action: 'server-hello'});
    });

    it('construit la réponse du message privé s;david;hello world', function () {
        assert.deepEqual(serverSend('alice', 'david', 'hello world'), {
            sender: 'alice',
            dest: 'david',
            action: 'server-send',
            msg: 'hello world'
        });
    });

    it('construit la réponse de diffusion b;hello world', function () {
        assert.deepEqual(serverBroadcast('alice', 'hello world'), {
            sender: 'alice',
            msg: 'hello world',
            action: 'server-broadcast'
        });
    });

    it('construit la réponse de la liste des clients', function () {
        assert.deepEqual(serverListClients('alice', ['alice', 'david'], 'ls'), {
            sender: 'alice',
            clients: ['alice', 'david'],
            cmd: 'ls',
            action: 'server-list-clients'
        });
    });

    it('construit la réponse de déconnexion q;', function () {
        assert.deepEqual(serverQuit('alice'), {sender: 'alice', action: 'server-quit'});
    });

    it('construit une réponse d’erreur avec le message exact', function () {
        assert.deepEqual(serverNonValid('alice', 'User not found'), {
            sender: 'alice',
            msg: 'User not found',
            action: 'non-valid'
        });
    });

    it('annonce la connexion d’un utilisateur', function () {
        assert.deepEqual(serverUserConnected('david'), {sender: 'david', action: 'server-user-connected'});
    });

    it('annonce la déconnexion d’un utilisateur', function () {
        assert.deepEqual(serverUserDisconnected('david'), {sender: 'david', action: 'server-user-disconnected'});
    });
});

describe('Réponses de groupe du serveur', function () {
    const cases = [
        {
            build: serverCreateGroup,
            args: ['alice', 'wob'],
            expected: {sender: 'alice', group: 'wob', action: 'server-cgroupe'}
        },
        {
            build: serverListGroups,
            args: ['alice', ['wob']],
            expected: {sender: 'alice', groups: ['wob'], action: 'server-groups'}
        },
        {
            build: serverJoinGroup,
            args: ['david', 'wob'],
            expected: {sender: 'david', group: 'wob', action: 'server-join'}
        },
        {
            build: serverLeaveGroup,
            args: ['david', 'wob'],
            expected: {sender: 'david', group: 'wob', action: 'server-leave'}
        },
        {
            build: serverMembersGroup,
            args: ['alice', 'wob', [['alice'], ['alice', 'david']], 'members'],
            expected: {sender: 'alice', group: 'wob', members: [['alice'], ['alice', 'david']], cmd: 'members', action: 'server-members'}
        },
        {
            build: serverBroadcastGroup,
            args: ['alice', 'wob', 'hello world'],
            expected: {sender: 'alice', group: 'wob', message: 'hello world', action: 'server-gbroadcast'}
        },
        {
            build: serverMessagesGroup,
            args: ['alice', 'wob', [{sender: 'alice', msg: 'hello world', date: '2024-01-01T00:00:00.000Z'}]],
            expected: {sender: 'alice', group: 'wob', messages: [{sender: 'alice', msg: 'hello world', date: '2024-01-01T00:00:00.000Z'}], action: 'server-msgs'}
        },
        {
            build: serverInviteGroup,
            args: ['alice', 'wob', 'david'],
            expected: {sender: 'alice', group: 'wob', dest: 'david', action: 'server-invite'}
        },
        {
            build: serverKickGroup,
            args: ['alice', 'wob', 'david', 'raison'],
            expected: {sender: 'alice', group: 'wob', dest: 'david', reason: 'raison', action: 'server-kick'}
        },
        {
            build: serverBanGroup,
            args: ['alice', 'wob', 'david', 'raison'],
            expected: {sender: 'alice', group: 'wob', dest: 'david', reason: 'raison', action: 'server-ban'}
        },
        {
            build: serverUnbanGroup,
            args: ['alice', 'wob', 'david'],
            expected: {sender: 'alice', group: 'wob', dest: 'david', action: 'server-unban'}
        },
        {
            build: serverStatesGroup,
            args: ['alice', 'wob', [{type: 'join', sender: 'david', dest: null, reason: null, date: '2024-01-01T00:00:00.000Z'}]],
            expected: {sender: 'alice', group: 'wob', states: [{type: 'join', sender: 'david', dest: null, reason: null, date: '2024-01-01T00:00:00.000Z'}], action: 'server-states'}
        }, 
        {   build: serverNewAdmin, 
            args: ['wob', 'david'], 
            expected: {group: 'wob', newAdmin: 'david', 
            action: 'server-new-admin'}
        },
        {   build: serverDeleteGroup,
            args: ['wob'], expected: {group: 'wob',
            action: 'server-delete-group'} 
        }
    ];

    for (const {build, args, expected} of cases) {
        it(`construit la réponse ${expected.action}`, function () {
            assert.deepEqual(build(...args), expected);
        });
    }
});

describe('Réponses de compte du serveur', function () {
    it('construit un auth-result positif', function () {
        assert.deepEqual(serverAuthResult(true, 'ok'), {action: 'auth-result', ok: true, code: 'ok'});
    });

    it('construit un auth-result refusé', function () {
        assert.deepEqual(serverAuthResult(false, 'auth-failed'), {action: 'auth-result', ok: false, code: 'auth-failed'});
    });

    it('construit la réponse d’historique', function () {
        const rows = [{kind: 'private', body: 'alice -> david : hello world'}];
        assert.deepEqual(serverHistory('alice', rows), {
            sender: 'alice',
            history: rows,
            action: 'server-history'
        });
    });
});

function fakeSocket(name, userId) {
    return {name: name, userId: userId, channel: null, end: sinon.fake(), write: sinon.fake()};
}

function setup() {
    const users = {
        alice: fakeSocket('alice', 1),
        bob: fakeSocket('bob', 2),
        david: fakeSocket('david', 3)
    };
    const send = sinon.fake();
    const remember = sinon.fake();
    const messaging = createMessageService(users, {send, remember});
    return {users, send, remember, messaging};
}

describe('Message privé : destinataires et contenu', function () {
    it('envoie à David et confirme à Alice, pas aux autres', function () {
        const {users, send, messaging} = setup();

        const error = messaging.privateMessage(users.alice, {dest: 'david', msg: 'hello world'});

        assert.equal(error, null);
        assert.equal(send.callCount, 2);
        assert.equal(send.firstCall.args[0], users.david);
        assert.deepEqual(send.firstCall.args[1], {
            sender: 'alice',
            dest: 'david',
            action: 'server-send',
            msg: 'hello world'
        });
        assert.equal(send.secondCall.args[0], users.alice);
        assert.deepEqual(send.secondCall.args[1], send.firstCall.args[1]);
    });

    it('retient l’historique pour Alice et David seulement', function () {
        const {users, remember, messaging} = setup();

        messaging.privateMessage(users.alice, {dest: 'david', msg: 'hello world'});

        assert.equal(remember.callCount, 2);
        assert.deepEqual(remember.firstCall.args, [1, 'private', 'alice -> david : hello world']);
        assert.deepEqual(remember.secondCall.args, [3, 'private', 'alice -> david : hello world']);
    });

    it('un message à soi-même n’est envoyé ni retenu qu’une seule fois', function () {
        const {users, send, remember, messaging} = setup();

        const error = messaging.privateMessage(users.alice, {dest: 'alice', msg: 'note pour moi'});

        assert.equal(error, null);
        assert.equal(send.callCount, 1);
        assert.equal(send.firstCall.args[0], users.alice);
        assert.equal(remember.callCount, 1);
        assert.deepEqual(remember.firstCall.args, [1, 'private', 'alice -> alice : note pour moi']);
    });

    it('refuse un message de plus de 100 caractères sans rien envoyer ni retenir', function () {
        const {users, send, remember, messaging} = setup();
        assert.equal(messaging.privateMessage(users.alice, {dest: 'david', msg: 'x'.repeat(101)}), 'Message too long (max 100 characters)');
        assert.equal(send.callCount, 0);
        assert.equal(remember.callCount, 0);
    });

    it('refuse un message sans destinataire sans rien envoyer ni retenir', function () {
        const {users, send, remember, messaging} = setup();

        assert.equal(messaging.privateMessage(users.alice, {dest: '', msg: 'hello world'}), 'Syntax : s;dest;message');

        assert.equal(send.callCount, 0);
        assert.equal(remember.callCount, 0);
    });

    it('refuse un destinataire inconnu sans rien envoyer ni retenir', function () {
        const {users, send, remember, messaging} = setup();

        assert.equal(messaging.privateMessage(users.alice, {dest: 'zoe', msg: 'hello world'}), 'User not found');

        assert.equal(send.callCount, 0);
        assert.equal(remember.callCount, 0);
    });
});

describe('Diffusion générale : destinataires et contenu', function () {
    it('envoie à tous les clients connectés, Alice comprise', function () {
        const {users, send, messaging} = setup();

        const error = messaging.broadcastAll(users.alice, {msg: 'hello world'});

        assert.equal(error, null);
        assert.equal(send.callCount, 3);
        assert.equal(send.firstCall.args[0], users.alice);
        assert.equal(send.secondCall.args[0], users.bob);
        assert.equal(send.thirdCall.args[0], users.david);
        for (const call of [send.firstCall, send.secondCall, send.thirdCall]) {
            assert.deepEqual(call.args[1], {sender: 'alice', msg: 'hello world', action: 'server-broadcast'});
        }
    });

    it('retient l’historique de diffusion pour chaque client', function () {
        const {users, remember, messaging} = setup();

        messaging.broadcastAll(users.alice, {msg: 'hello world'});

        assert.equal(remember.callCount, 3);
        assert.deepEqual(remember.firstCall.args, [1, 'broadcast', 'alice : hello world']);
        assert.deepEqual(remember.secondCall.args, [2, 'broadcast', 'alice : hello world']);
        assert.deepEqual(remember.thirdCall.args, [3, 'broadcast', 'alice : hello world']);
    });

    it('refuse une diffusion de plus de 100 caractères sans rien envoyer ni retenir', function () {
        const {users, send, remember, messaging} = setup();
        assert.equal(messaging.broadcastAll(users.alice, {msg: 'x'.repeat(101)}), 'Message too long (max 100 characters)');
        assert.equal(send.callCount, 0);
        assert.equal(remember.callCount, 0);
    });

    it('refuse une diffusion vide sans rien envoyer ni retenir', function () {
        const {users, send, remember, messaging} = setup();

        assert.equal(messaging.broadcastAll(users.alice, {msg: ''}), 'Syntax : b;message');

        assert.equal(send.callCount, 0);
        assert.equal(remember.callCount, 0);
    });
});

describe('Liste des clients et déconnexion', function () {
    it('liste les clients connectés', function () {
        const {users, send, messaging} = setup();

        messaging.listClients(users.alice, 'ls');

        assert.equal(send.callCount, 1);
        assert.equal(send.firstCall.args[0], users.alice);
        assert.deepEqual(send.firstCall.args[1], {
            sender: 'alice',
            clients: ['alice', 'bob', 'david'],
            cmd: 'ls',
            action: 'server-list-clients'
        });
    });

    it('quit envoie la confirmation puis ferme la socket', function () {
        const {users, send, messaging} = setup();

        messaging.quit(users.alice);

        assert.equal(send.callCount, 1);
        assert.deepEqual(send.firstCall.args[1], {sender: 'alice', action: 'server-quit'});
        assert.equal(users.alice.end.callCount, 1);
    });
});

describe('Identité de session : le champ sender est ignoré', function () {
    it('un message privé signé d’un autre nom part quand même de la session', function () {
        const {users, send, remember, messaging} = setup();

        messaging.privateMessage(users.alice, {sender: 'david', dest: 'bob', msg: 'hello world'});

        assert.equal(send.callCount, 2);
        assert.equal(send.firstCall.args[1].sender, 'alice');
        assert.equal(send.secondCall.args[1].sender, 'alice');
        assert.deepEqual(remember.firstCall.args, [1, 'private', 'alice -> bob : hello world']);
    });

    it('une diffusion signée d’un autre nom part quand même de la session', function () {
        const {users, send, messaging} = setup();

        messaging.broadcastAll(users.alice, {sender: 'david', msg: 'hello world'});

        assert.equal(send.callCount, 3);
        for (const call of [send.firstCall, send.secondCall, send.thirdCall]) {
            assert.equal(call.args[1].sender, 'alice');
        }
    });
});