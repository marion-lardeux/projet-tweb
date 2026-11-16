const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, CLIENT_ACTIONS, SESSION_STATES} = require('../common/constants');
const {logaction} = require('../common/debug');
const {createDatabase} = require('./database');
const {register, authenticate} = require('./auth');
const {encode, createParser} = require('../common/protocol');
const {createHandshake, serverKeyMessage, readKeyMessage, deriveKeys, createChannel} = require('../common/crypto');
const {serverAuthResult, serverHistory, serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverError, serverUserConnected, serverUserDisconnected,
       serverCreateGroup, serverListGroups, serverJoinGroup, serverLeaveGroup, serverMembersGroup, serverBroadcastGroup, serverAdminGroup,
       serverMessagesGroup, serverInviteGroup, serverKickGroup, serverBanGroup, serverUnbanGroup, serverStatesGroup} = require('./messages');
const {membersList, removeGroupMember, addState, resolveGroup, pushLimited} = require("./groups");

const users = {};
const groups = {};
let db;
const HISTORY_LIMIT = 50;
const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;

function send(socket, message) {
    if (socket.destroyed) {
        return;
    }
    socket.write(encode(socket.channel ? socket.channel.seal(message) : message));
}

function sendError(socket, message) {
    send(socket, serverError(socket.name, message));
}

function broadcast(message, except = null) {
    for (const name in users) {
        if (except !== users[name]) {
            send(users[name], message);
        }
    }
}

function groupBroadcast(message, members, except = null) {
    for (const name in users) {
        if (members[name] && except !== users[name]) {
            send(users[name], message);
        }
    }
}

function remember(userId, kind, body) {
    db.addHistory(userId, kind, body).catch((err) => console.error('History error:', err.message));
}

function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function isAuthenticated(socket) {
    return socket.state === SESSION_STATES.AUTHENTICATED && users[socket.name] === socket;
}

function markSecure(socket) {
    socket.state = SESSION_STATES.SECURE;
}

function clearSession(socket) {
    socket.name = undefined;
    socket.userId = null;
    socket.channel = null;
    socket.state = SESSION_STATES.CONNECTED;
}

function handleKeyExchange(socket, message) {
    try {
        const peer = readKeyMessage(message, 'client-key', 'clientNonce');
        const handshake = createHandshake();
        const keys = deriveKeys(handshake, peer.publicKey, peer.nonce, handshake.nonce);
        socket.write(encode(serverKeyMessage(handshake)));
        socket.channel = createChannel(keys);
        markSecure(socket);
    } catch (err) {
        socket.end(encode(serverError(undefined, 'Secure channel required')));
    }
}

async function handleAuth(socket, msg) {
    if (socket.state === SESSION_STATES.AUTHENTICATED) {
        return sendError(socket, 'Already authenticated');
    }
    if (socket.authInProgress) {
        return sendError(socket, 'Authentication already in progress');
    }
    socket.authInProgress = true;
    try {
        if (msg.action === CLIENT_ACTIONS.REGISTER) {
            const result = await register(db, msg.name, msg.password);
            return send(socket, serverAuthResult(result.ok, result.code));
        }

        const result = await authenticate(db, msg.name, msg.password);
        if (!result.ok) {
            return send(socket, serverAuthResult(false, result.code));
        }
        if (socket.destroyed) {
            return;
        }
        if (users[result.name]) {
            return send(socket, serverAuthResult(false, 'already-connected'));
        }
        socket.name = result.name;
        socket.userId = result.userId;
        socket.state = SESSION_STATES.AUTHENTICATED;
        users[socket.name] = socket;
        send(socket, serverAuthResult(true, 'ok'));
        broadcast(serverUserConnected(socket.name), socket);
        broadcast(serverListClients(socket.name, Object.keys(users)));
    } catch (err) {
        console.error('Auth error:', err.message);
        sendError(socket, 'Internal error');
    } finally {
        socket.authInProgress = false;
    }
}

const server = net.createServer((socket) => {
    console.log('CONNECTED from ' + socket.remoteAddress + ':' + socket.remotePort);
    clearSession(socket);
    socket.on('data', createParser(
        function(received) {
            if (socket.state === SESSION_STATES.CONNECTED) {
                return handleKeyExchange(socket, received);
            }
            let msg;
            try {
                msg = socket.channel.open(received);
            } catch (err) {
                return socket.destroy();
            }
            logaction(msg.action + ' from ' + (socket.name || 'anonymous'));

            if (msg.action === CLIENT_ACTIONS.REGISTER || msg.action === CLIENT_ACTIONS.AUTH) {
                handleAuth(socket, msg);
                return;
            }
            if (!isAuthenticated(socket)) {
                return sendError(socket, 'Authentication required');
            }
            switch(msg.action) {
                case CLIENT_ACTIONS.HELLO:
                    send(socket, serverHello(socket.name));
                    break;

                case CLIENT_ACTIONS.HISTORY:
                    db.getHistory(socket.userId, HISTORY_LIMIT)
                        .then((rows) => send(socket, serverHistory(socket.name, rows)))
                        .catch((err) => {
                            console.error('History error:', err.message);
                            sendError(socket, 'Internal error');
                        });
                    break;

                case CLIENT_ACTIONS.SEND:
                    if (!msg.dest || !msg.msg) {
                        return sendError(socket, 'Syntax : s;dest;message');
                    }
                    if (!users[msg.dest]) {
                        return sendError(socket, 'User not found');
                    }
                    send(users[msg.dest], serverSend(socket.name, msg.dest, msg.msg));
                    if (msg.dest !== socket.name) {
                        send(socket, serverSend(socket.name, msg.dest, msg.msg));
                    }
                    remember(socket.userId, 'private', socket.name + ' -> ' + msg.dest + ' : ' + msg.msg);
                    if (msg.dest !== socket.name) {
                        remember(users[msg.dest].userId, 'private', socket.name + ' -> ' + msg.dest + ' : ' + msg.msg);
                    }
                    break;

                case CLIENT_ACTIONS.BROADCAST:
                    if (!msg.msg) {
                        return sendError(socket, 'Syntax : b;message');
                    }
                    broadcast(serverBroadcast(socket.name, msg.msg));
                    for (const name in users) {
                        remember(users[name].userId, 'broadcast', socket.name + ' : ' + msg.msg);
                    }
                    break;

                case CLIENT_ACTIONS.LIST_CLIENTS:
                    send(socket, serverListClients(socket.name, Object.keys(users), msg.cmd));
                    break;

                case CLIENT_ACTIONS.QUIT:
                    send(socket, serverQuit(socket.name));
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
                    send(socket, serverCreateGroup(socket.name, msg.group));
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                case CLIENT_ACTIONS.GLIST:
                    send(socket, serverListGroups(socket.name, Object.keys(groups)));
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
                        send(socket, serverLeaveGroup(socket.name, msg.group));
                        send(socket, serverMembersGroup(socket.name));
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
                    send(socket, serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members), msg.cmd));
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
                    for (const name in groups[msg.group].members) {
                        remember(users[name].userId, 'group', '[' + msg.group + '] ' + socket.name + ' : ' + msg.msg);
                    }
                    break;

                case CLIENT_ACTIONS.GMSGS: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : messages;group');
                    if (!group) {
                        return;
                    }
                    send(socket, serverMessagesGroup(socket.name, msg.group, group.messages));
                    break;
                }

                case CLIENT_ACTIONS.GSTATES: {
                    const group = resolveGroup(users, groups, socket, msg, 'Syntax : states;group');
                    if (!group) {
                        return;
                    }
                    send(socket, serverStatesGroup(socket.name, msg.group, group.states));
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
                    send(socket, serverInviteGroup(socket.name, msg.group, msg.dest));
                    send(users[msg.dest], serverInviteGroup(socket.name, msg.group, msg.dest));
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
                    send(users[msg.dest], serverKickGroup(socket.name, msg.group, msg.dest, msg.reason));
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
                    send(users[msg.dest], serverBanGroup(socket.name, msg.group, msg.dest, msg.reason));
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
                        send(users[msg.dest], serverUnbanGroup(socket.name, msg.group, msg.dest));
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
                    send(socket, serverAdminGroup(socket.name, msg.group, msg.dest));
                    send(users[msg.dest], serverAdminGroup(socket.name, msg.group, msg.dest));
                    groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(groups[msg.group].admins, groups[msg.group].members)), groups[msg.group].members);
                    break;

                default:
                    sendError(socket, 'Unknown command');
            }
        },
        function() {
            socket.destroy();
        }
    ));

    socket.on('close', function() {
        if (!socket.name || users[socket.name] !== socket) {
            clearSession(socket);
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
        console.log('DISCONNECTED : ', socket.name);
        clearSession(socket);
    });

    socket.on('error', function(error) { 
        console.error('Socket error:', error.message);
        socket.destroy();
    });
});

createDatabase().then((database) => {
    db = database;
    server.listen(port, host, function() {
        console.log('Server listening on ' + host + ':' + port );
    });
}).catch((error) => {
    console.error('Cannot open database:', error.message);
    process.exit(1);
});

server.on('error', function(error) {
    console.error('Server error:', error.message); 
});

module.exports = {
    sendError,
    has
};