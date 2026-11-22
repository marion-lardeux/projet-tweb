const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, CLIENT_ACTIONS, SESSION_STATES} = require('../common/constants');
const {logaction} = require('../common/debug');
const {createDatabase} = require('./database');
const {createAuthService} = require('./auth');
const {encode, createParser} = require('../common/protocol');
const {createHandshake, serverKeyMessage, readKeyMessage, deriveKeys, createChannel} = require('../common/crypto');
const {serverAuthResult, serverHistory, serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverNonValid,
       serverCreateGroup, serverListGroups, serverJoinGroup, serverLeaveGroup, serverMembersGroup, serverBroadcastGroup,
       serverMessagesGroup, serverInviteGroup, serverKickGroup, serverBanGroup, serverUnbanGroup, serverStatesGroup, serverNewAdmin, serverDeleteGroup} = require('./messages');
const {createGroupService, membersList} = require("./groups");
const {createMessageService} = require("./messaging");

const users = {};
let db;
let authService;
const groupService = createGroupService(users);
const messageService = createMessageService(users, {send, remember});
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
    send(socket, serverNonValid(socket.name, message));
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
        socket.end(encode(serverNonValid(undefined, 'Secure channel required')));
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
            const result = await authService.register(msg.name, msg.password);
            return send(socket, serverAuthResult(result.ok, result.code));
        }
        const result = await authService.authenticate(msg.name, msg.password);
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
        broadcast(serverHello(socket.name), socket);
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
                    send(socket, serverHello(socket.name, 'Welcome ' + socket.name));
                    break;

                case CLIENT_ACTIONS.HISTORY:
                    db.getHistory(socket.userId, HISTORY_LIMIT)
                        .then((rows) => send(socket, serverHistory(socket.name, rows)))
                        .catch((err) => {
                            console.error('History error:', err.message);
                            sendError(socket, 'Internal error');
                        });
                    break;

                case CLIENT_ACTIONS.SEND: {
                    const error = messageService.privateMessage(socket, msg);
                    if (error) {
                        return sendError(socket, error);
                    }
                    break;
                }

                case CLIENT_ACTIONS.BROADCAST: {
                    const error = messageService.broadcastAll(socket, msg);
                    if (error) {
                        return sendError(socket, error);
                    }
                    break;
                }

                case CLIENT_ACTIONS.LIST:
                    messageService.listClients(socket, msg.cmd);
                    break;

                case CLIENT_ACTIONS.QUIT:
                    messageService.quit(socket);
                    break;

                case CLIENT_ACTIONS.CREATE_GROUP:
                    try {
                        const created = groupService.create(msg.group, socket);
                        send(socket, serverCreateGroup(socket.name, msg.group));
                        groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(created.admins, created.members)), created.members);
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;

                case CLIENT_ACTIONS.LIST_GROUPS:
                    send(socket, serverListGroups(socket.name, groupService.names()));
                    break;

                case CLIENT_ACTIONS.JOIN_GROUP:
                    try {
                        const joined = groupService.join(msg.group, socket);
                        groupBroadcast(serverJoinGroup(socket.name, msg.group), joined.members);
                        groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(joined.admins, joined.members)), joined.members);
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;

                case CLIENT_ACTIONS.LEAVE_GROUP:
                    try {
                        const left = groupService.leave(msg.group, socket);
                        send(socket, serverLeaveGroup(socket.name, msg.group));
                        send(socket, serverMembersGroup(socket.name));
                        if (left.deleted) {
                            send(socket, serverDeleteGroup(msg.group));
                        }
                        else {
                            const group = groupService.get(msg.group);
                            groupBroadcast(serverLeaveGroup(socket.name, msg.group), group.members);
                            if (left.newAdmin) {
                                groupBroadcast(serverNewAdmin(msg.group, left.newAdmin), group.members);
                            }
                            groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members)), group.members);
                        }
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;

                case CLIENT_ACTIONS.MEMBERS_GROUP:
                    try {
                        const group = groupService.get(msg.group);
                        send(socket, serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members), msg.cmd));
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;

                case CLIENT_ACTIONS.BROADCAST_GROUP:
                    if (!msg.group || !msg.msg) {
                        return sendError(socket, 'Syntax : bg;group;msg');
                    }
                    try {
                        const group = groupService.post(msg.group, socket, msg.msg);
                        groupBroadcast(serverBroadcastGroup(socket.name, msg.group, msg.msg), group.members);
                        for (const name in group.members) {
                            remember(users[name].userId, 'group', '[' + msg.group + '] ' + socket.name + ' : ' + msg.msg);
                        }
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;

                case CLIENT_ACTIONS.MESSAGES_GROUP: {
                    try {
                        const group = groupService.resolve(socket, msg, 'Syntax : messages;group');
                        send(socket, serverMessagesGroup(socket.name, msg.group, group.messages));
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

                case CLIENT_ACTIONS.STATES_GROUP: {
                    try {
                        const group = groupService.resolve(socket, msg, 'Syntax : states;group');
                        send(socket, serverStatesGroup(socket.name, msg.group, group.states));
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

                case CLIENT_ACTIONS.INVITE_GROUP: {
                    try {
                        groupService.invite(msg, socket, 'Syntax : invite;group;dest');
                        send(socket, serverInviteGroup(socket.name, msg.group, msg.dest));
                        send(users[msg.dest], serverInviteGroup(socket.name, msg.group, msg.dest));
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

                case CLIENT_ACTIONS.KICK_GROUP: {
                    try {
                        const group = groupService.kick(msg, socket, 'Syntax : kick;group;dest;reason');
                        send(users[msg.dest], serverKickGroup(socket.name, msg.group, msg.dest, msg.reason));
                        groupBroadcast(serverKickGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                        groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members)), group.members);
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

                case CLIENT_ACTIONS.BAN_GROUP: {
                    try {
                        const group = groupService.ban(msg, socket, 'Syntax : ban;group;dest;reason');
                        send(users[msg.dest], serverBanGroup(socket.name, msg.group, msg.dest, msg.reason));
                        groupBroadcast(serverBanGroup(socket.name, msg.group, msg.dest, msg.reason), group.members);
                        groupBroadcast(serverMembersGroup(socket.name, msg.group, membersList(group.admins, group.members)), group.members);
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

                case CLIENT_ACTIONS.UNBAN_GROUP: {
                    try {
                        groupService.unban(msg, socket, 'Syntax : unban;group;dest');
                        send(socket, serverUnbanGroup(socket.name, msg.group, msg.dest));
                    } catch (err) {
                        sendError(socket, err.message);
                    }
                    break;
                }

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
        for (const g of groupService.names()) {
            const left = groupService.handleDisconnect(socket.name, g);
            if (left.wasMember && !left.deleted) {
                const group = groupService.get(g);
                groupBroadcast(serverLeaveGroup(socket.name, g), group.members);
                if (left.newAdmin) {
                    groupBroadcast(serverNewAdmin(g, left.newAdmin), group.members);
                }
                groupBroadcast(serverMembersGroup(socket.name, g, membersList(group.admins, group.members)), group.members);
            }
        }
        delete users[socket.name];
        broadcast(serverQuit(socket.name), socket);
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
    authService = createAuthService(db);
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