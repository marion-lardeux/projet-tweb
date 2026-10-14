const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, ACTIONS} = require('../constants');
const {encode, createParser} = require('../protocol');
const {serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverError, serverUserConnected, serverUserDisconnected,
       serverCreateGroup, serverJoinGroup, serverLeaveGroup, serverBroadcastGroup, serverListGroups,
    serverMembersGroup
} = require('../messages');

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
                    users[msg.dest].write(encode(serverSend(socket.name, msg.msg)))
                    break;

                case ACTIONS.CLIENT_BROADCAST:
                    if (!msg.msg) {
                        return sendError(socket, 'Syntax : b;message');
                    }
                    broadcast(serverBroadcast(socket.name, msg.msg), socket);
                    break;

                case ACTIONS.CLIENT_LIST_CLIENTS:
                    socket.write(encode(serverListClients(Object.keys(users))));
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
                    groups[msg.group] = {admin: {}, members: {}, banned: {}};
                    groups[msg.group].admin[socket.name] = users[socket.name];
                    groups[msg.group].members[socket.name] = users[socket.name];
                    socket.write(encode(serverCreateGroup(msg.group)));
                    break;

                case ACTIONS.CLIENT_GJOIN:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : j;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist');
                    }
                    if (Object.keys(groups[msg.group].members).includes(socket.name)) {
                        return sendError(socket, 'User is already in the group');
                    }
                    if (Object.keys(groups[msg.group].banned).includes(socket.name)) {
                        return sendError(socket, 'User is banned from the group');
                    }
                    groups[msg.group].members[socket.name] = users[socket.name];
                    groupBroadcast(serverJoinGroup(socket.name, msg.group), groups[msg.group].members);
                    break;

                case ACTIONS.CLIENT_GLEAVE:
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : leave;group');
                    }
                    if (!groups[msg.group]) {
                        return sendError(socket, 'Group does not exist');
                    }
                    if (!Object.keys(groups[msg.group].members).includes(socket.name)) {
                        return sendError(socket, 'User is not in the group');
                    }
                    if (Object.keys(groups[msg.group].admin).length === 1 && Object.keys(groups[msg.group].admin).includes(socket.name)) {
                        return sendError(socket, 'Give admin rights to at least one other member before leaving');
                    }
                    delete groups[msg.group].members[socket.name];
                    groupBroadcast(serverLeaveGroup(socket.name, msg.group), groups[msg.group].members);
                    break;

                // case ACTIONS.CLIENT_GMEMBERS:
                //     if (!msg.group) {
                //         return sendError(socket, 'Syntax : members;group');
                //     }
                //     if (!groups[msg.group]) {
                //         return sendError(socket, 'Group does not exist.');
                //     }
                //     if (!groups[msg.group].members.includes(socket.name)) {
                //         return sendError(socket, 'You are not a member of this group.');
                //     }
                //     // socket.write(encode(serverMembersGroup(Object.keys(groups[msg.group].members))));
                //     break;

                case ACTIONS.CLIENT_GLIST:
                    socket.write(encode(serverListGroups(Object.keys(groups))));
                    break;

                // case ACTIONS.CLIENT_GBROADCAST:
                //     if (!msg.group || !msg.msg) {
                //         return sendError(socket, 'Syntax : bg;group;msg');
                //     }
                //     if (!groups[msg.group]) {
                //         return sendError(socket, 'Group does not exist.');
                //     }
                //     if (!groups[msg.group].members.includes(socket.name)) {
                //         return sendError(socket, 'You are not a member of this group.');
                //     }
                //     // groupBroadcast(broadcastGroup(socket.name, msg.group, msg.msg), groups[msg.group].members);
                //     break;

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
        const name = socket.name;
        delete users[name];
        broadcast(serverUserDisconnected(name), socket);
        broadcast(serverListClients(Object.keys(users)));
        console.log('DISCONNECTED : ', name);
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
