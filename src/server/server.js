const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, ACTIONS} = require('../constants');
const {encode, createParser} = require('../protocol');
const {serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverError, serverUserConnected, serverUserDisconnected,
       serverCreateGroup, serverListGroups, serverJoinGroup, serverLeaveGroup, serverMembersGroup, serverBroadcastGroup, serverAdmin,
       serverMessagesGroup, serverInviteGroup, serverKickGroup, serverBanGroup, serverUnbanGroup, serverStatesGroup} = require('../messages');

const users = {};
const groups = {};
const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;

function sendError(socket, message) { 
    socket.write(encode(serverError(message)));
}

function broadcast(message, except = null) {
    const data = encode(message);
    for (const name in users) {
        if (except !== users[name]) {
            users[name].write(data);
        }
    }
}

function groupBroadcast(message, members, except = null) {
    const data = encode(message);
    for (const name in users) {
        if (members[name] && except !== users[name]) {
            users[name].write(data);
        }
    }
}

function membersList(admins, members) {
    var res = [[],[]];
    for (const m in members) {
        if (admins[m]) {
            res[0].push(m);
        }
        res[1].push(m);
    }
    return res;
}

function removeGroupMember(name, group, cmd = false) {
    if (Object.keys(groups[group].admins).length === 1 && groups[group].admins[name]) {
        if (Object.keys(groups[group].members).length === 1) {
            delete groups[group];
        }
        else {
            if (cmd) {
                sendError(users[name], 'Give admin rights to another member before leaving.');
                return false;
            }
            else {
                delete groups[group].members[name];
                delete groups[group].admins[name];
                const usr = Object.keys(groups[group].members)[0]
                groups[group].admins[usr] = users[usr];
            }
        }
    }
    else {
        delete groups[group].members[name];
        delete groups[group].admins[name];
    }
    return true;
}

const MAX_HISTORY = 100;

function pushLimited(list, item) {
    list.push(item);
    if (list.length > MAX_HISTORY) {
        list.shift();
    }
}

function addState(group, type, sender, dest = null, reason = null) {
    if (!groups[group]) {
        return;
    }
    pushLimited(groups[group].states, {type: type, sender: sender, dest: dest, reason: reason, date: new Date().toISOString()});
}

function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function isFilled(value) {
    return typeof value === 'string' && value.trim() !== '';
}

function resolveGroup(socket, msg, syntax, {dest = false, reason = false, admin = false} = {}) {
    if (msg.sender !== socket.name) {
        sendError(socket, 'Sender does not match your identity.');
        return null;
    }
    if (!isFilled(msg.group) || (dest && !isFilled(msg.dest)) || (reason && typeof msg.reason !== 'string')) {
        sendError(socket, syntax);
        return null;
    }
    if (!has(groups, msg.group)) {
        sendError(socket, 'Group does not exist.');
        return null;
    }
    const group = groups[msg.group];
    if (!has(group.members, socket.name)) {
        sendError(socket, admin ? 'Not an admin member of this group.' : 'Not a member of this group.');
        return null;
    }
    if (admin && !has(group.admins, socket.name)) {
        sendError(socket, 'Not an admin member of this group.');
        return null;
    }
    return group;
}

function isInitialized(socket) {
    return socket.name && users[socket.name] === socket;
}

const server = net.createServer((socket) => {
    console.log('CONNECTED from ' + socket.remoteAddress + ':' + socket.remotePort);
    socket.on('data', createParser(
        function(msg) {
            console.log('DATA received from ' + socket.remoteAddress + ':', msg);
            switch(msg.action) {
                case ACTIONS.CLIENT_HELLO:
                    break;
                default:
                    if (!isInitialized(socket)) {
                        return sendError(socket, 'Introductions first...');
                    }
                    break;
            }
            switch(msg.action) {
                case ACTIONS.CLIENT_HELLO:
                    if (!msg.sender) {
                        return sendError(socket, 'Syntax : hello');
                    }
                    if (socket.name) {
                        return sendError(socket, 'Client already initialized');
                    }
                    if (users[msg.sender]) {
                        return sendError(socket, 'Name already used');
                    }
                    users[msg.sender] = socket;
                    socket.name = msg.sender;
                    socket.write(encode(serverHello(msg.sender)))
                    broadcast(serverUserConnected(msg.sender), socket);
                    broadcast(serverListClients(Object.keys(users)));
                    break;

                case ACTIONS.CLIENT_SEND:
                    if (!msg.dest || !msg.msg) {
                        return sendError(socket, 'Syntax : s;dest;message');
                    }
                    if (!users[msg.dest]) {
                        return sendError(socket, 'User not found');
                    }
                    users[msg.dest].write(encode(serverSend(socket.name, msg.dest, msg.msg)));
                    if (msg.dest !== socket.name) {
                        socket.write(encode(serverSend(socket.name, msg.dest, msg.msg)));
                    }
                    break;

                case ACTIONS.CLIENT_BROADCAST:
                    if (!msg.msg) {
                        return sendError(socket, 'Syntax : b;message');
                    }
                    broadcast(serverBroadcast(socket.name, msg.msg));
                    break;

                case ACTIONS.CLIENT_LIST_CLIENTS:
                    socket.write(encode(serverListClients(Object.keys(users), msg.cmd)));
                    break;

                case ACTIONS.CLIENT_QUIT:
                    socket.write(encode(serverQuit(socket.name))); 
                    socket.end();
                    break;

                case ACTIONS.CLIENT_GCREATE:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : cg;group');
                    }
                    if (groups[msg.group]) {
                        return sendError(socket, 'Group name already used');
                    }
                    groups[msg.group] = {admins: {}, members: {}, banned: {}, invited: {}, messages: [], states: []};
                    groups[msg.group].admins[socket.name] = users[socket.name];
                    groups[msg.group].members[socket.name] = users[socket.name];
                    addState(msg.group, 'create', socket.name);
                    socket.write(encode(serverCreateGroup(msg.group)));
                    groupBroadcast(serverMembersGroup(msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                case ACTIONS.CLIENT_GLIST:
                    socket.write(encode(serverListGroups(Object.keys(groups))));
                    break;

                case ACTIONS.CLIENT_GJOIN:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : j;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist');
                    }
                    if (groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Already member of this group');
                    }
                    if (groups[msg.group].banned[socket.name]) {
                        return sendError(socket, 'Banned from this group');
                    }
                    groups[msg.group].members[socket.name] = users[socket.name];
                    delete groups[msg.group].invited[socket.name];
                    addState(msg.group, 'join', socket.name);
                    groupBroadcast(serverJoinGroup(socket.name, msg.group), groups[msg.group].members);
                    groupBroadcast(serverMembersGroup(msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                case ACTIONS.CLIENT_GLEAVE:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : leave;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist');
                    }
                    if (!groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Not a member of this group');
                    }
                    if (removeGroupMember(socket.name, msg.group, true)) {
                        addState(msg.group, 'leave', socket.name);
                        socket.write(encode(serverLeaveGroup(socket.name, msg.group)));
                        socket.write(encode(serverMembersGroup()));
                        if (groups[msg.group]) {
                            groupBroadcast(serverLeaveGroup(socket.name, msg.group), groups[msg.group].members);
                            groupBroadcast(serverMembersGroup(msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                        }
                    }
                    break;

                case ACTIONS.CLIENT_GMEMBERS:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : members;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist.');
                    }
                    if (!groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Not a member of this group.');
                    }
                    socket.write(encode(serverMembersGroup(msg.group, membersList(groups[msg.group].admins, groups[msg.group].members), msg.cmd)));
                    break;

                case ACTIONS.CLIENT_GBROADCAST:
                    if (!msg.group || !msg.msg) {
                        return sendError(socket, 'Syntax : bg;group;msg');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist.');
                    }
                    if (!groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Not a member of this group.');
                    }
                    pushLimited(groups[msg.group].messages, {sender: socket.name, msg: msg.msg, date: new Date().toISOString()});
                    groupBroadcast(serverBroadcastGroup(socket.name, msg.group, msg.msg), groups[msg.group].members);
                    break;

                case ACTIONS.CLIENT_GMSGS: {
                    const group = resolveGroup(socket, msg, 'Syntax : messages;group');
                    if (!group) {
                        return;
                    }
                    socket.write(encode(serverMessagesGroup(msg.group, group.messages)));
                    break;
                }

                case ACTIONS.CLIENT_GSTATES: {
                    const group = resolveGroup(socket, msg, 'Syntax : states;group');
                    if (!group) {
                        return;
                    }
                    socket.write(encode(serverStatesGroup(msg.group, group.states)));
                    break;
                }

                case ACTIONS.CLIENT_GINVITE: {
                    const group = resolveGroup(socket, msg, 'Syntax : invite;group;dest', {dest: true});
                    if (!group) {
                        return;
                    }
                    if (!has(users, msg.dest)) {
                        return sendError(socket, 'User not found.');
                    }
                    if (has(group.members, msg.dest)) {
                        return sendError(socket, 'User already member of this group.');
                    }
                    if (has(group.banned, msg.dest)) {
                        return sendError(socket, 'User is banned from this group.');
                    }
                    if (has(group.invited, msg.dest)) {
                        return sendError(socket, 'User already invited.');
                    }
                    group.invited[msg.dest] = socket.name;
                    addState(msg.group, 'invite', socket.name, msg.dest);
                    socket.write(encode(serverInviteGroup(socket.name, msg.group, msg.dest)));
                    users[msg.dest].write(encode(serverInviteGroup(socket.name, msg.group, msg.dest)));
                    break;
                }

                case ACTIONS.CLIENT_GKICK: {
                    const group = resolveGroup(socket, msg, 'Syntax : kick;group;dest;reason', {dest: true, reason: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (msg.dest === socket.name) {
                        return sendError(socket, 'You cannot kick yourself.');
                    }
                    if (!has(group.members, msg.dest)) {
                        return sendError(socket, 'User is not a member of this group.');
                    }
                    if (has(group.admins, msg.dest)) {
                        return sendError(socket, 'You cannot kick an admin.');
                    }
                    delete group.members[msg.dest];
                    addState(msg.group, 'kick', socket.name, msg.dest, msg.reason);
                    users[msg.dest].write(encode(serverKickGroup(socket.name, msg.group, msg.dest, msg.reason)));
                    groupBroadcast(serverKickGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                    groupBroadcast(serverMembersGroup(msg.group, membersList(group.admins, group.members)), group.members);
                    break;
                }

                case ACTIONS.CLIENT_GBAN: {
                    const group = resolveGroup(socket, msg, 'Syntax : ban;group;dest;reason', {dest: true, reason: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (msg.dest === socket.name) {
                        return sendError(socket, 'You cannot ban yourself.');
                    }
                    if (has(group.admins, msg.dest)) {
                        return sendError(socket, 'You cannot ban an admin.');
                    }
                    if (!has(users, msg.dest)) {
                        return sendError(socket, 'User not found.');
                    }
                    if (has(group.banned, msg.dest)) {
                        return sendError(socket, 'User already banned.');
                    }
                    delete group.members[msg.dest];
                    delete group.invited[msg.dest];
                    group.banned[msg.dest] = {by: socket.name, reason: msg.reason};
                    addState(msg.group, 'ban', socket.name, msg.dest, msg.reason);
                    users[msg.dest].write(encode(serverBanGroup(socket.name, msg.group, msg.dest, msg.reason)));
                    groupBroadcast(serverBanGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                    groupBroadcast(serverMembersGroup(msg.group, membersList(group.admins, group.members)), group.members);
                    break;
                }

                case ACTIONS.CLIENT_GUNBAN: {
                    const group = resolveGroup(socket, msg, 'Syntax : unban;group;dest', {dest: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (!has(group.banned, msg.dest)) {
                        return sendError(socket, 'User is not banned from this group.');
                    }
                    delete group.banned[msg.dest];
                    addState(msg.group, 'unban', socket.name, msg.dest);
                    groupBroadcast(serverUnbanGroup(socket.name, msg.group, msg.dest), group.members);
                    if (has(users, msg.dest)) {
                        users[msg.dest].write(encode(serverUnbanGroup(socket.name, msg.group, msg.dest)));
                    }
                    break;
                }

                case ACTIONS.CLIENT_ADMIN:
                    if (!msg.group || !msg.member) {
                        return sendError(socket, 'Syntax : admin;group;member');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist.');
                    }
                    if (!groups[msg.group].members[socket.name] || !groups[msg.group].admins[socket.name] ) {
                        return sendError(socket, 'Not an admin member of this group.');
                    }
                    if (!users[msg.member] || !groups[msg.group].members[msg.member]) {
                        return sendError(socket, 'User not found.');
                    }
                    if (groups[msg.group].admins[msg.member]) {
                        return sendError(socket, 'User already admin in this group.');
                    }
                    groups[msg.group].admins[msg.member] = users[msg.member];
                    socket.write(encode(serverAdmin(socket.name, msg.group, msg.member)));
                    users[msg.member].write(encode(serverAdmin(socket.name, msg.group, msg.member)));
                    groupBroadcast(serverMembersGroup(msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                default:
                    sendError(socket, 'Unknown command');
            }
        },
        function() {
            sendError(socket, 'Invalid JSON message');
        }
    ));

    socket.on('close', function() {
        if (!socket.name || users[socket.name] !== socket) {
            return;
        }
        for (const g in groups) {
            const wasMember = !!groups[g].members[socket.name];
            delete groups[g].invited[socket.name];
            removeGroupMember(socket.name, g);
            if (wasMember) {
                addState(g, 'leave', socket.name);
            }
            if (groups[g]) {
                groupBroadcast(serverMembersGroup(g, membersList(groups[g].admins, groups[g].members)), groups[g].members);
            }
        }
        delete users[socket.name];
        broadcast(serverUserDisconnected(socket.name), socket);
        broadcast(serverListClients(Object.keys(users)));
        broadcast(serverListClients(Object.keys(users)));
        console.log('DISCONNECTED : ', socket.name);
    });

    socket.on('error', function(error) { 
        console.error('Socket error:', error.message); 
    });
});

server.listen(port, host, function() {
    console.log('Server listening on ' + host + ':' + port );
});

server.on('error', function(error) {
    console.error('Server error:', error.message); 
});
