const assert = require('node:assert/strict');
const {parseCommand, clientHello, clientRegister, clientAuth} = require('../../src/client/commands');

describe('Commandes du client', function () {
  it('transforme s;david;hello world en message privé envoyé par Alice', function () {
    const obtained = parseCommand('s;david;hello world', 'alice');

    const expected = {
      sender: 'alice',
      dest: 'david',
      msg: 'hello world',
      action: 'client-send'
    };

    assert.deepEqual(obtained, expected);
  });
});

describe('Commandes de messagerie (partie 1)', function () {
  it('transforme b;hello world en demande de diffusion', function () {
    assert.deepEqual(parseCommand('b;hello world', 'alice'), {
      sender: 'alice', msg: 'hello world', action: 'client-broadcast'
    });
  });

  it('transforme ls; en demande de liste des clients', function () {
    assert.deepEqual(parseCommand('ls;', 'alice'), {
      sender: 'alice', cmd: true, action: 'client-list-clients'
    });
  });

  it('transforme q; en demande de déconnexion, sans quitter le programme', function () {
    assert.deepEqual(parseCommand('q;', 'alice'), {
      sender: 'alice', action: 'client-quit'
    });
  });

  it('utilise les vraies valeurs saisies, pas des valeurs codées en dur', function () {
    assert.deepEqual(parseCommand('s;alice;bonjour à tous', 'bob'), {
      sender: 'bob', dest: 'alice', msg: 'bonjour à tous', action: 'client-send'
    });
    assert.deepEqual(parseCommand('b;un autre message', 'zoe'), {
      sender: 'zoe', msg: 'un autre message', action: 'client-broadcast'
    });
  });
});

describe('Commandes de groupe (partie 2)', function () {
  const cases = [
    { line: 'cg;wob',                 expected: { sender: 'alice', group: 'wob', action: 'client-cgroupe' } },
    { line: 'j;wob',                  expected: { sender: 'alice', group: 'wob', action: 'client-join' } },
    { line: 'bg;wob;hello world',     expected: { sender: 'alice', group: 'wob', msg: 'hello world', action: 'client-gbroadcast' } },
    { line: 'members;wob',            expected: { sender: 'alice', group: 'wob', cmd: true, action: 'client-members' } },
    { line: 'messages;wob',           expected: { sender: 'alice', group: 'wob', action: 'client-msgs' } },
    { line: 'groups;',                expected: { name: 'alice', action: 'client-groups' } },
    { line: 'leave;wob',              expected: { sender: 'alice', group: 'wob', action: 'client-leave' } },
    { line: 'invite;wob;david',       expected: { sender: 'alice', group: 'wob', dest: 'david', action: 'client-invite' } },
    { line: 'kick;wob;david;raison',  expected: { sender: 'alice', group: 'wob', dest: 'david', reason: 'raison', action: 'client-kick' } },
    { line: 'ban;wob;david;raison',   expected: { sender: 'alice', group: 'wob', dest: 'david', reason: 'raison', action: 'client-ban' } },
    { line: 'unban;wob;david',        expected: { sender: 'alice', group: 'wob', dest: 'david', action: 'client-unban' } },
    { line: 'states;wob',             expected: { sender: 'alice', group: 'wob', action: 'client-states' } }
  ];

  for (const { line, expected } of cases) {
    it(`construit la bonne requête pour ${line}`, function () {
      assert.deepEqual(parseCommand(line, 'alice'), expected);
    });
  }

  it('garde les points-virgules dans la raison d’un kick ou d’un ban', function () {
    assert.equal(parseCommand('kick;wob;david;trop; de bruit', 'alice').reason, 'trop; de bruit');
    assert.equal(parseCommand('ban;wob;david;a;b;c', 'alice').reason, 'a;b;c');
  });
});

describe('Commande ajoutée en partie 3', function () {
  it('transforme history; en demande d’historique', function () {
    assert.deepEqual(parseCommand('history;', 'alice'), { sender: 'alice', action: 'client-history' });
  });
});

describe('Présentation et comptes (partie 3)', function () {
  it('construit la présentation hello', function () {
    assert.deepEqual(clientHello('alice'), {sender: 'alice', action: 'client-hello'});
  });

  it('construit la demande de création de compte register', function () {
    assert.deepEqual(clientRegister('alice', 'mot-de-passe-fictif'), {
      action: 'register', name: 'alice', password: 'mot-de-passe-fictif'
    });
  });

  it('construit la demande d’authentification auth', function () {
    assert.deepEqual(clientAuth('alice', 'mot-de-passe-fictif'), {
      action: 'auth', name: 'alice', password: 'mot-de-passe-fictif'
    });
  });
});

describe('Saisies incorrectes', function () {
  it('refuse un message privé sans destinataire', function () {
    assert.throws(() => parseCommand('s;;hello world', 'alice'), { message: 'Syntax : s;dest;message' });
  });

  it('refuse un message privé sans texte', function () {
    assert.throws(() => parseCommand('s;david;', 'alice'), { message: 'Syntax : s;dest;message' });
  });

  it('refuse un argument qui ne contient que des espaces', function () {
    assert.throws(() => parseCommand('cg;   ', 'alice'), { message: 'Syntax : cg;group' });
  });

  it('refuse une commande inconnue', function () {
    assert.throws(() => parseCommand('random;x', 'alice'), { message: 'Command does not exist' });
  });

  it('refuse une ligne vide', function () {
    assert.throws(() => parseCommand('', 'alice'), { message: 'Command does not exist' });
  });

  it('refuse un argument manquant', function () {
    assert.throws(() => parseCommand('j;', 'alice'), { message: 'Syntax : j;group' });
    assert.throws(() => parseCommand('invite;wob', 'alice'), { message: 'Syntax : invite;group;dest' });
    assert.throws(() => parseCommand('kick;wob;david', 'alice'), { message: 'Syntax : kick;group;dest;reason' });
  });

  it('refuse une raison vide pour kick et ban', function () {
    assert.throws(() => parseCommand('kick;wob;david;', 'alice'), { message: 'Syntax : kick;group;dest;reason' });
    assert.throws(() => parseCommand('ban;wob;david;  ', 'alice'), { message: 'Syntax : ban;group;dest;reason' });
  });

  it('refuse un argument en trop', function () {
    assert.throws(() => parseCommand('j;wob;en-trop', 'alice'), { message: 'Syntax : j;group' });
    assert.throws(() => parseCommand('ls;en-trop', 'alice'), { message: 'Syntax : ls;' });
    assert.throws(() => parseCommand('s;david;un;deux', 'alice'), { message: 'Syntax : s;dest;message' });
  });

  it('refuse une commande sans argument écrite sans le point-virgule final', function () {
    assert.throws(() => parseCommand('ls', 'alice'), { message: 'Syntax : ls;' });
    assert.throws(() => parseCommand('q', 'alice'), { message: 'Syntax : q;' });
    assert.throws(() => parseCommand('groups', 'alice'), { message: 'Syntax : groups;' });
  });
});