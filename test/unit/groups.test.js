const assert = require('node:assert/strict');
const sinon = require('sinon');
const {createGroupService, membersList, pushLimited} = require('../../src/server/groups');

function fakeSocket(name) {
    return {name: name, channel: null, write: sinon.fake()};
}

function makeUsers() {
    return {
        alice: fakeSocket('alice'),
        bob: fakeSocket('bob'),
        david: fakeSocket('david')
    };
}

describe('Membres d’un groupe', function () {
    let groups;

    beforeEach(function () {
        groups = createGroupService();
        groups.create('wob', 'alice');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, {name: 'alice'}, 'Syntax');
    });

    it('ajoute David au groupe d’Alice', function () {
        groups.join('wob', 'david');
        assert.deepEqual([...groups.members('wob')].sort(), ['alice', 'david']);
    });

    it('commence avec Alice seule, même après le test précédent', function () {
        assert.deepEqual(groups.members('wob'), ['alice']);
    });
});

describe('Création et adhésion', function () {
    let users;

    beforeEach(function () {
        users = makeUsers();
    });

    it('crée un groupe dont la créatrice est seule membre et admin', function () {
        const groups = createGroupService(users);

        groups.create('wob', users.alice);

        assert.deepEqual(groups.membersOf('wob'), [['alice'], ['alice']]);
    });

    it('ajoute David au groupe d’Alice après invitation', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');

        groups.join('wob', users.david);

        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
    });

    it('refuse une adhésion sans invitation, sans changer les membres', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);

        assert.throws(() => groups.join('wob', users.david), {message: 'Not invited to this group'});
        assert.deepEqual(groups.members('wob'), ['alice']);
    });

    it('refuse une seconde création du même groupe', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);

        assert.throws(() => groups.create('wob', users.bob), {message: 'Group name already used'});
        assert.deepEqual(groups.members('wob'), ['alice']);
    });

    it('refuse une commande sur un groupe inexistant', function () {
        const groups = createGroupService(users);

        assert.throws(() => groups.join('inconnu', users.david), {message: 'Group does not exist'});
    });

    it('refuse une seconde adhésion du même membre', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);

        assert.throws(() => groups.join('wob', users.david), {message: 'Already member of this group'});
        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
    });

    it('la liste des groupes contient wob une seule fois après création', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);

        assert.deepEqual(groups.names(), ['wob']);
    });

    it('la liste des groupes contient chaque groupe une seule fois', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.create('team', users.bob);

        assert.deepEqual(groups.names().sort(), ['team', 'wob']);
    });

    it('l’invitation prépare David sans lui donner de droits d’admin', function () {
        const groups = createGroupService(users);
        groups.create('wob', users.alice);

        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');

        assert.equal(groups.get('wob').invited.david, 'alice');

        groups.join('wob', users.david);

        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
        assert.deepEqual(Object.keys(groups.get('wob').admins), ['alice']);
    });
});

describe('Adhésion avec un contrôle de bannissement simulé', function () {
    it('ajoute David lorsque le contrôle répond non banni', function () {
        const isBanned = sinon.fake.returns(false);
        const notifyMemberJoined = sinon.fake();
        const groups = createGroupService({isBanned, notifyMemberJoined});
        groups.create('wob', 'alice');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, {name: 'alice'}, 'Syntax');
        groups.join('wob', 'david');

        assert.deepEqual([...groups.members('wob')].sort(), ['alice', 'david']);
        assert.equal(isBanned.callCount, 1);
        assert.deepEqual(isBanned.firstCall.args, ['wob', 'david']);
        assert.equal(notifyMemberJoined.callCount, 1);
        assert.deepEqual(notifyMemberJoined.firstCall.args, ['wob', 'david']);
    });

    it('refuse David lorsque le contrôle répond banni', function () {
        const isBanned = sinon.fake.returns(true);
        const notifyMemberJoined = sinon.fake();
        const groups = createGroupService({isBanned, notifyMemberJoined});
        groups.create('wob', 'alice');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, {name: 'alice'}, 'Syntax');
        assert.throws(() => groups.join('wob', 'david'), {message: 'Banned from this group'});

        assert.deepEqual(groups.members('wob'), ['alice']);
        assert.equal(isBanned.callCount, 1);
        assert.deepEqual(isBanned.firstCall.args, ['wob', 'david']);
        assert.equal(notifyMemberJoined.callCount, 0);
    });

    it('propage l’échec du contrôle sans laisser d’adhésion partielle', function () {
        const isBanned = sinon.fake.throws(new Error('base indisponible'));
        const notifyMemberJoined = sinon.fake();
        const groups = createGroupService({isBanned, notifyMemberJoined});
        groups.create('wob', 'alice');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, {name: 'alice'}, 'Syntax');

        assert.throws(() => groups.join('wob', 'david'), {message: 'base indisponible'});

        assert.deepEqual(groups.members('wob'), ['alice']);
        assert.equal(isBanned.callCount, 1);
        assert.equal(notifyMemberJoined.callCount, 0);
    });

    it('ne notifie pas une seconde adhésion refusée', function () {
        const isBanned = sinon.fake.returns(false);
        const notifyMemberJoined = sinon.fake();
        const groups = createGroupService({isBanned, notifyMemberJoined});
        groups.create('wob', 'alice');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, {name: 'alice'}, 'Syntax');

        groups.join('wob', 'david');
        assert.throws(() => groups.join('wob', 'david'), {message: 'Already member of this group'});

        assert.equal(isBanned.callCount, 1);
        assert.equal(notifyMemberJoined.callCount, 1);
        assert.deepEqual(groups.members('wob'), ['alice', 'david']);
    });

    it('ne notifie pas une adhésion sans invitation', function () {
        const isBanned = sinon.fake.returns(false);
        const notifyMemberJoined = sinon.fake();
        const groups = createGroupService({isBanned, notifyMemberJoined});
        groups.create('wob', 'alice');

        assert.throws(() => groups.join('wob', 'david'), {message: 'Not invited to this group'});

        assert.equal(isBanned.callCount, 1);
        assert.equal(notifyMemberJoined.callCount, 0);
        assert.deepEqual(groups.members('wob'), ['alice']);
    });
});

describe('Départ d’un membre', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);
    });

    it('retire un membre simple sans toucher aux admins', function () {
        groups.leave('wob', users.david);

        assert.deepEqual(groups.members('wob'), ['alice']);
        assert.deepEqual(Object.keys(groups.get('wob').admins), ['alice']);
    });

    it('transfère les droits au membre suivant quand l’admin part', function () {
        const result = groups.leave('wob', users.alice);
        assert.deepEqual(groups.members('wob'), ['david']);
        assert.deepEqual(Object.keys(groups.get('wob').admins), ['david']);
        assert.deepEqual(result, {deleted: false, newAdmin: 'david'});
    });

    it('ne désigne pas de nouvel admin quand un simple membre part', function () {
        assert.deepEqual(groups.leave('wob', users.david), {deleted: false, newAdmin: null});
    });

    it('supprime le groupe quand le dernier admin est seul membre', function () {
        groups.leave('wob', users.david);
        groups.leave('wob', users.alice);

        assert.equal(groups.exists('wob'), false);
    });
});

describe('Exclusion (kick)', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);
    });

    it('retire David des membres sans le bannir', function () {
        groups.kick({sender: 'alice', group: 'wob', dest: 'david', reason: 'hors sujet'}, users.alice, 'Syntax');

        assert.deepEqual(groups.members('wob'), ['alice']);
        assert.deepEqual(groups.get('wob').banned, {});
    });

    it('un exclu peut être réinvité et revenir (règle de la partie 2)', function () {
        groups.kick({sender: 'alice', group: 'wob', dest: 'david', reason: 'hors sujet'}, users.alice, 'Syntax');

        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);

        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
    });

    it('on ne peut pas kicker un admin', function () {
        assert.throws(() => groups.kick({sender: 'alice', group: 'wob', dest: 'alice', reason: 'x'}, users.alice, 'Syntax'), {message: 'Admins cannot be kicked.'});
        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
    });
});

describe('Bannissement', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.ban({sender: 'alice', group: 'wob', dest: 'david', reason: 'trop de bruit'}, users.alice, 'Syntax');
    });

    it('exclut David et retient qui l’a banni et pourquoi', function () {
        assert.deepEqual(groups.members('wob'), ['alice']);
        assert.deepEqual(groups.get('wob').banned.david, {by: 'alice', reason: 'trop de bruit'});
    });

    it('adhésion refusée pour David banni : membres, bannissements et messages intacts', function () {
        const before = {
            members: [...groups.members('wob')],
            banned: {...groups.get('wob').banned},
            messages: [...groups.get('wob').messages]
        };

        assert.throws(() => groups.join('wob', users.david), {message: 'Banned from this group'});

        assert.deepEqual(groups.members('wob'), before.members);
        assert.deepEqual({...groups.get('wob').banned}, before.banned);
        assert.deepEqual([...groups.get('wob').messages], before.messages);
    });

    it('David autorisé devient membre une seule fois', function () {
        groups.unban({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');

        groups.join('wob', users.david);

        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
        assert.throws(() => groups.join('wob', users.david), {message: 'Already member of this group'});
        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);
    });

    it('unban rend le droit de demander l’adhésion sans rendre membre', function () {
        groups.unban({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');

        assert.deepEqual(groups.get('wob').banned, {});
        assert.throws(() => groups.join('wob', users.david), {message: 'Not invited to this group'});
        assert.deepEqual(groups.members('wob'), ['alice']);
    });

    it('un second ban est refusé', function () {
        assert.throws(() => groups.ban({sender: 'alice', group: 'wob', dest: 'david', reason: 'encore'}, users.alice, 'Syntax'), {message: 'User already banned.'});
    });

    it('on ne peut pas bannir un admin', function () {
        assert.throws(() => groups.ban({sender: 'alice', group: 'wob', dest: 'alice', reason: 'auto'}, users.alice, 'Syntax'), {message: 'Admins cannot be banned.'});
    });
});

describe('Messages et événements de groupe', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);
    });

    it('conserve les messages du groupe avec leur expéditeur', function () {
        groups.post('wob', users.alice, 'hello world');

        assert.deepEqual(groups.get('wob').messages.map((m) => ({sender: m.sender, msg: m.msg})),
            [{sender: 'alice', msg: 'hello world'}]);
    });

    it('conserve au plus 100 messages', function () {
        for (let i = 0; i < 102; i++) {
            groups.post('wob', users.alice, 'message-' + i);
        }

        const messages = groups.get('wob').messages;
        assert.equal(messages.length, 100);
        assert.equal(messages[0].msg, 'message-2');
        assert.equal(messages[99].msg, 'message-101');
    });

    it('enregistre les événements dans l’ordre prévu, avec les bons utilisateurs', function () {
        const states = groups.get('wob').states.map((s) => ({type: s.type, sender: s.sender, dest: s.dest}));

        assert.deepEqual(states, [
            {type: 'create', sender: 'alice', dest: null},
            {type: 'invite', sender: 'alice', dest: 'david'},
            {type: 'join', sender: 'david', dest: null}
        ]);
    });

    it('la diffusion ne touche que les membres du groupe au moment de l’envoi', function () {
        groups.post('wob', users.alice, 'hello world');
        assert.deepEqual(groups.members('wob').sort(), ['alice', 'david']);

        groups.leave('wob', users.david);
        groups.post('wob', users.alice, 'second message');
        assert.deepEqual(groups.members('wob'), ['alice']);
    });

    it('un non-membre ne peut pas publier', function () {
        assert.throws(() => groups.post('wob', users.bob, 'coucou'), {message: 'Not a member of this group.'});
        assert.deepEqual(groups.get('wob').messages, []);
    });
});

describe('Résolution d’une requête de groupe', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
    });

    it('retourne le groupe pour une requête valide', function () {
        const group = groups.resolve(users.alice, {sender: 'alice', group: 'wob'}, 'Syntax');

        assert.equal(group, groups.get('wob'));
    });

    it('refuse un expéditeur qui ne correspond pas à la session', function () {
        assert.throws(() => groups.resolve(users.alice, {sender: 'bob', group: 'wob'}, 'Syntax'),
            {message: 'Sender identity does not match user identity.'});
    });

    it('refuse un groupe inexistant', function () {
        assert.throws(() => groups.resolve(users.alice, {sender: 'alice', group: 'inconnu'}, 'Syntax'),
            {message: 'Group does not exist.'});
    });

    it('refuse un destinataire non connecté', function () {
        assert.throws(() => groups.resolve(users.alice, {sender: 'alice', group: 'wob', dest: 'zoe'}, 'Syntax', {dest: true}),
            {message: 'User not found'});
    });

    it('refuse un non-membre', function () {
        assert.throws(() => groups.resolve(users.bob, {sender: 'bob', group: 'wob'}, 'Syntax'),
            {message: 'Not a member of this group.'});
    });

    it('refuse un non-admin quand les droits sont requis', function () {
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);

        assert.throws(() => groups.resolve(users.david, {sender: 'david', group: 'wob'}, 'Syntax', {admin: true}),
            {message: 'Not an admin member of this group.'});
    });

    it('refuse une raison qui n’est pas une chaîne', function () {
        const msg = {sender: 'alice', group: 'wob', dest: 'david', reason: 42};

        assert.throws(() => groups.resolve(users.alice, msg, 'Syntax : kick;group;dest;reason', {dest: true, reason: true}),
            {message: 'Syntax : kick;group;dest;reason'});
    });

    it('un refus laisse l’état du groupe intact', function () {
        const before = {
            members: {...groups.get('wob').members},
            admins: {...groups.get('wob').admins},
            banned: {...groups.get('wob').banned},
            messages: [...groups.get('wob').messages],
            states: [...groups.get('wob').states]
        };

        try {
            groups.resolve(users.bob, {sender: 'bob', group: 'wob'}, 'Syntax');
        } catch (err) {}

        assert.deepEqual({...groups.get('wob').members}, before.members);
        assert.deepEqual({...groups.get('wob').admins}, before.admins);
        assert.deepEqual({...groups.get('wob').banned}, before.banned);
        assert.deepEqual([...groups.get('wob').messages], before.messages);
        assert.deepEqual([...groups.get('wob').states], before.states);
    });
});

describe('Fonctions auxiliaires', function () {
    it('membersList sépare les admins des membres sans doublon', function () {
        const admins = {alice: 'alice'};
        const members = {alice: 'alice', david: 'david'};

        assert.deepEqual(membersList(admins, members), [['alice'], ['alice', 'david']]);
    });

    it('pushLimited conserve au plus 100 éléments dans l’ordre', function () {
        const list = [];
        for (let i = 1; i <= 105; i++) {
            pushLimited(list, i);
        }

        assert.equal(list.length, 100);
        assert.equal(list[0], 6);
        assert.equal(list[99], 105);
    });
});

describe('Règles de la mise en commun', function () {
    let users, groups;

    beforeEach(function () {
        users = makeUsers();
        groups = createGroupService(users);
        groups.create('wob', users.alice);
        groups.invite({sender: 'alice', group: 'wob', dest: 'david'}, users.alice, 'Syntax');
        groups.join('wob', users.david);
    });

    it('seul l’admin peut inviter', function () {
        assert.throws(() => groups.invite({sender: 'david', group: 'wob', dest: 'bob'}, users.david, 'Syntax'),
            {message: 'Not an admin member of this group.'});
    });

    it('accepte un message de 100 caractères et refuse 101 caractères', function () {
        groups.post('wob', users.alice, 'x'.repeat(100));

        assert.throws(() => groups.post('wob', users.alice, 'x'.repeat(101)), {message: 'Message too long (max 100 characters)'});
        assert.equal(groups.get('wob').messages.length, 1);
    });

    it('à la déconnexion de l’admin, le membre suivant devient admin', function () {
        assert.deepEqual(groups.handleDisconnect('alice', 'wob'), {wasMember: true, deleted: false, newAdmin: 'david'});
        assert.deepEqual(Object.keys(groups.get('wob').admins), ['david']);
    });

    it('à la déconnexion du dernier membre, le groupe est supprimé', function () {
        groups.handleDisconnect('david', 'wob');

        assert.deepEqual(groups.handleDisconnect('alice', 'wob'), {wasMember: true, deleted: true, newAdmin: null});
        assert.equal(groups.exists('wob'), false);
    });

    it('à la déconnexion d’un invité non membre, l’invitation disparaît', function () {
        groups.invite({sender: 'alice', group: 'wob', dest: 'bob'}, users.alice, 'Syntax');

        assert.deepEqual(groups.handleDisconnect('bob', 'wob'), {wasMember: false, deleted: false, newAdmin: null});
        assert.throws(() => groups.join('wob', users.bob), {message: 'Not invited to this group'});
    });
});