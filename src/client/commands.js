const {CLIENT_ACTIONS} = require('../common/constants');

const COMMANDS = {
    history:  {syntax: 'history;',                args: 0, build: (name) => clientHistory(name)},
    s:        {syntax: 's;dest;message',          args: 2, build: (name, a) => clientSend(name, a[0], a[1])},
    b:        {syntax: 'b;message',               args: 1, build: (name, a) => clientBroadcast(name, a[0])},
    ls:       {syntax: 'ls;',                     args: 0, build: (name) => clientListClients(name, true)},
    q:        {syntax: 'q;',                      args: 0, build: (name) => clientQuit(name)},
    cg:       {syntax: 'cg;group',                args: 1, build: (name, a) => clientCreateGroup(name, a[0])},
    groups:   {syntax: 'groups;',                 args: 0, build: (name) => clientListGroups(name, true)},
    j:        {syntax: 'j;group',                 args: 1, build: (name, a) => clientJoinGroup(name, a[0])},
    leave:    {syntax: 'leave;group',             args: 1, build: (name, a) => clientLeaveGroup(name, a[0])},
    members:  {syntax: 'members;group',           args: 1, build: (name, a) => clientMembersGroup(name, a[0], true)},
    bg:       {syntax: 'bg;group;msg',            args: 2, build: (name, a) => clientBroadcastGroup(name, a[0], a[1])},
    messages: {syntax: 'messages;group',          args: 1, build: (name, a) => clientMessagesGroup(name, a[0])},
    states:   {syntax: 'states;group',            args: 1, build: (name, a) => clientStatesGroup(name, a[0])},
    invite:   {syntax: 'invite;group;dest',       args: 2, build: (name, a) => clientInviteGroup(name, a[0], a[1])},
    kick:     {syntax: 'kick;group;dest;reason',  args: 3, rest: true, build: (name, a) => clientKickGroup(name, a[0], a[1], a[2])},
    ban:      {syntax: 'ban;group;dest;reason',   args: 3, rest: true, build: (name, a) => clientBanGroup(name, a[0], a[1], a[2])},
    unban:    {syntax: 'unban;group;dest',        args: 2, build: (name, a) => clientUnbanGroup(name, a[0], a[1])}
};

function parseCommand(line, name) {
    const parts = line.split(';');
    const spec = COMMANDS[parts[0].trim()];
    if (!spec) {
        throw new Error('Command does not exist');
    }
    const syntaxError = new Error('Syntax : ' + spec.syntax);

    let args = parts.slice(1);
    if (spec.args === 0) {
        if (parts.length !== 2 || parts[1] !== '') throw syntaxError;
        args = [];
    } else {
        if (args.length < spec.args || (!spec.rest && args.length > spec.args)) throw syntaxError;
        if (spec.rest) {
            args = [...args.slice(0, spec.args - 1), args.slice(spec.args - 1).join(';')];
        }
        if (args.some((arg) => arg.trim() === '')) throw syntaxError;
    }
    return spec.build(name, args);
}

function clientHello(sender) {
    return {sender: sender, action: CLIENT_ACTIONS.HELLO};
}

function clientSend(name, dest, message) {
    return {sender: name, dest: dest, msg: message, action: CLIENT_ACTIONS.SEND};
}

function clientBroadcast(name, message) {
    return {sender: name, msg: message, action: CLIENT_ACTIONS.BROADCAST};
}

function clientListClients(name, cmd) {
    return {sender: name, cmd: cmd, action: CLIENT_ACTIONS.LIST};
}

function clientQuit(name) {
    return {sender: name, action: CLIENT_ACTIONS.QUIT};
}

function clientCreateGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.CREATE_GROUP};
}

function clientListGroups(name) {
    return {name: name, action: CLIENT_ACTIONS.LIST_GROUPS};
}

function clientJoinGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.JOIN_GROUP};
}

function clientLeaveGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.LEAVE_GROUP};
}

function clientMembersGroup(name, group, cmd) {
    return {sender: name, group: group, cmd: cmd, action: CLIENT_ACTIONS.MEMBERS_GROUP};
}

function clientBroadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: CLIENT_ACTIONS.BROADCAST_GROUP};
}

function clientMessagesGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.MESSAGES_GROUP};
}

function clientInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.INVITE_GROUP};
}

function clientKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: CLIENT_ACTIONS.KICK_GROUP};
}

function clientBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: CLIENT_ACTIONS.BAN_GROUP};
}

function clientUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.UNBAN_GROUP};
}

function clientStatesGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.STATES_GROUP};
}

function clientAdminGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.ADMIN};
}

function clientRegister(name, password) {
    return {action: CLIENT_ACTIONS.REGISTER, name: name, password: password};
}

function clientAuth(name, password) {
    return {action: CLIENT_ACTIONS.AUTH, name: name, password: password};
}

function clientHistory(name) {
    return {sender: name, action: CLIENT_ACTIONS.HISTORY};
}


module.exports = {
    parseCommand,
    clientHello,
    clientSend,
    clientBroadcast,
    clientListClients,
    clientQuit,
    clientCreateGroup,
    clientListGroups,
    clientJoinGroup,
    clientLeaveGroup,
    clientMembersGroup,
    clientBroadcastGroup,
    clientMessagesGroup,
    clientInviteGroup,
    clientKickGroup,
    clientBanGroup,
    clientUnbanGroup,
    clientStatesGroup,
    clientAdminGroup,
    clientRegister,
    clientAuth, 
    clientHistory
};