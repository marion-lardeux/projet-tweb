const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, CLIENT_ACTIONS} = require('../common/constants');
const {encode, createParser} = require('../common/protocol');
const {serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverError, serverUserConnected, serverUserDisconnected,
       serverCreateGroup, serverListGroups, serverJoinGroup, serverLeaveGroup, serverMembersGroup, serverBroadcastGroup, serverAdminGroup,
       serverMessagesGroup, serverInviteGroup, serverKickGroup, serverBanGroup, serverUnbanGroup, serverStatesGroup} = require('./messages');
const {membersList, removeGroupMember, addState, resolveGroup, pushLimited} = require("./groups");

const users = {};
const groups = {};
const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;

function sendError(socket, message) { 
    socket.write(encode(serverError(socket.name, message)));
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

function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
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
                case CLIENT_ACTIONS.HELLO:
                    break;
                default:
                    if (!isInitialized(socket)) {
                        return sendError(socket, 'Introductions first...');
                    }
                    break;
            }
            switch(msg.action) {
                case CLIENT_ACTIONS.HELLO:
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
                    broadcast(serverListClients(socket.name, Object.keys(users)));
                    break;

                case CLIENT_ACTIONS.SEND:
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

                case CLIENT_ACTIONS.BROADCAST:
                    if (!msg.msg) {
                        return sendError(socket, 'Syntax : b;message');
                    }
                    broadcast(serverBroadcast(socket.name, msg.msg));
                    break;

                case CLIENT_ACTIONS.LIST_CLIENTS:
                    socket.write(encode(serverListClients(socket.name, Object.keys(users), msg.cmd)));
                    break;

                case CLIENT_ACTIONS.QUIT:
                    socket.write(encode(serverQuit(socket.name)));
                    socket.end();
                    break;

                case CLIENT_ACTIONS.GCREATE:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : cg;group');
                    }
                    if (groups[msg.group]) {
                        return sendError(socket, 'Group name already used');
                    }
                    groups[msg.group] = {admins: {}, members: {}, banned: {}, invited: {}, messages: [], states: []};
                    groups[msg.group].admins[socket.name] = users[socket.name];
                    groups[msg.group].members[socket.name] = users[socket.name];
                    addState(groups, msg.group, 'create', socket.name);
                    socket.write(encode(serverCreateGroup(socket.name, msg.group)));
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                case CLIENT_ACTIONS.GLIST:
                    socket.write(encode(serverListGroups(socket.name, Object.keys(groups))));
                    break;

                case CLIENT_ACTIONS.GJOIN:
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
                    if (!groups[msg.group].invited[socket.name]) {
                        return sendError(socket, 'Not invited to this group');
                    }
                    groups[msg.group].members[socket.name] = users[socket.name];
                    delete groups[msg.group].invited[socket.name];
                    addState(groups, msg.group, 'join', socket.name);
                    groupBroadcast(serverJoinGroup(socket.name, msg.group), groups[msg.group].members);
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                case CLIENT_ACTIONS.GLEAVE:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : leave;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist');
                    }
                    if (!groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Not a member of this group');
                    }
                    if (removeGroupMember(users, groups, socket.name, msg.group, true)) {
                        addState(groups, msg.group, 'leave', socket.name);
                        socket.write(encode(serverLeaveGroup(socket.name, msg.group)));
                        socket.write(encode(serverMembersGroup(socket.name)));
                        if (groups[msg.group]) {
                            groupBroadcast(serverLeaveGroup(socket.name, msg.group), groups[msg.group].members);
                            groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                        }
                    }
                    break;

                case CLIENT_ACTIONS.GMEMBERS:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : members;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist.');
                    }
                    if (!groups[msg.group].members[socket.name]) {
                        return sendError(socket, 'Not a member of this group.');
                    }
                    socket.write(encode(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members), msg.cmd)));
                    break;

                case CLIENT_ACTIONS.GBROADCAST:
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

                case CLIENT_ACTIONS.GMSGS: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : messages;group');
                    if (!group) {
                        return;
                    }
                    socket.write(encode(serverMessagesGroup(socket.name, msg.group, group.messages)));
                    break;
                }

                case CLIENT_ACTIONS.GSTATES: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : states;group');
                    if (!group) {
                        return;
                    }
                    socket.write(encode(serverStatesGroup(socket.name, msg.group, group.states)));
                    break;
                }

                case CLIENT_ACTIONS.GINVITE: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : invite;group;dest', {dest: true});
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
                    if (!has(group.invited, msg.dest)) {
                        group.invited[msg.dest] = socket.name;
                    }
                    addState(groups, msg.group, 'invite', socket.name, msg.dest);
                    socket.write(encode(serverInviteGroup(socket.name, msg.group, msg.dest)));
                    users[msg.dest].write(encode(serverInviteGroup(socket.name, msg.group, msg.dest)));
                    break;
                }

                case CLIENT_ACTIONS.GKICK: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : kick;group;dest;reason', {dest: true, reason: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (has(group.admins, msg.dest)) {
                        return sendError(socket, 'Admins cannot be kicked.');
                    }
                    delete group.members[msg.dest];
                    addState(groups, msg.group, 'kick', socket.name, msg.dest, msg.reason);
                    users[msg.dest].write(encode(serverKickGroup(socket.name, msg.group, msg.dest, msg.reason)));
                    groupBroadcast(serverKickGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members)), group.members);
                    break;
                }

                case CLIENT_ACTIONS.GBAN: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : ban;group;dest;reason', {dest: true, reason: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (has(group.admins, msg.dest)) {
                        return sendError(socket, 'Admins cannot be banned.');
                    }
                    if (has(group.banned, msg.dest)) {
                        return sendError(socket, 'User already banned.');
                    }
                    delete group.members[msg.dest];
                    delete group.invited[msg.dest];
                    group.banned[msg.dest] = {by: socket.name, reason: msg.reason};
                    addState(groups, msg.group, 'ban', socket.name, msg.dest, msg.reason);
                    users[msg.dest].write(encode(serverBanGroup(socket.name, msg.group, msg.dest, msg.reason)));
                    groupBroadcast(serverBanGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members)), group.members);
                    break;
                }

                case CLIENT_ACTIONS.GUNBAN: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : unban;group;dest', {dest: true, admin: true});
                    if (!group) {
                        return;
                    }
                    if (!has(group.banned, msg.dest)) {
                        return sendError(socket, 'User is not banned from this group.');
                    }
                    delete group.banned[msg.dest];
                    addState(groups, msg.group, 'unban', socket.name, msg.dest);
                    groupBroadcast(serverUnbanGroup(socket.name, msg.group, msg.dest), group.members);
                    if (has(users, msg.dest)) {
                        users[msg.dest].write(encode(serverUnbanGroup(socket.name, msg.group, msg.dest)));
                    }
                    break;
                }

                case CLIENT_ACTIONS.GADMIN:
                    if (!msg.group || !msg.dest) {
                        return sendError(socket, 'Syntax : admin;group;dest');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist.');
                    }
                    if (!groups[msg.group].members[socket.name] || !groups[msg.group].admins[socket.name] ) {
                        return sendError(socket, 'Not an admin member of this group.');
                    }
                    if (!users[msg.dest] || !groups[msg.group].members[msg.dest]) {
                        return sendError(socket, 'User not found.');
                    }
                    if (groups[msg.group].admins[msg.dest]) {
                        return sendError(socket, 'User already admin in this group.');
                    }
                    groups[msg.group].admins[msg.dest] = users[msg.dest];
                    socket.write(encode(serverAdminGroup(socket.name, msg.group, msg.dest)));
                    users[msg.dest].write(encode(serverAdminGroup(socket.name, msg.group, msg.dest)));
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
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
            removeGroupMember(users, groups, socket.name, g);
            if (wasMember) {
                addState(groups, g, 'leave', socket.name);
            }
            if (groups[g]) {
                groupBroadcast(serverMembersGroup(socket.name, g, membersList(groups[g].admins, groups[g].members)), groups[g].members);
            }
        }
        delete users[socket.name];
        broadcast(serverUserDisconnected(socket.name), socket);
        broadcast(serverListClients(socket.name, Object.keys(users)));
        broadcast(serverListClients(socket.name, Object.keys(users)));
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

module.exports = {
    sendError,
    has
};