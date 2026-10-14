var net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, ACTIONS} = require('../constants');
const {encode, createParser} = require('../protocol');
const {serverHello, serverSend, serverBroadcast, serverListClients, serverQuit, serverError, serverUserConnected, serverUserDisconnected, serverCreateGroup} = require('../messages');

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
        if (users[name] !== except) {
            users[name].write(data); 
        }
    } 
}

function isInitialized(socket) {
    return socket.name && users[socket.name] === socket;
}

var server = net.createServer((socket) => {
    console.log('CONNECTED from ' + socket.remoteAddress + ':' + socket.remotePort);
    socket.on('data', createParser(
        function(msg) {
            console.log('DATA received from ' + socket.remoteAddress + ':', msg);
            switch(msg.action) {
                case ACTIONS.CLIENT_HELLO:
                    if (!msg.sender)
                        return sendError(socket, 'Syntax : hello');
                    if (socket.name)
                        return sendError(socket, 'Client already initialized');
                    if (users[msg.sender])
                        return sendError(socket, 'Name already used');
                    users[msg.sender] = socket;
                    socket.name = msg.sender;
                    socket.write(encode(serverHello(msg.sender)))
                    broadcast(serverUserConnected(msg.sender), socket);
                    broadcast(serverListClients(Object.keys(users)));
                    break;

                case ACTIONS.CLIENT_SEND:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    if (!msg.dest || !msg.msg)
                        return sendError(socket, 'Syntax : s;dest;message');
                    if (!users[msg.dest])
                        return sendError(socket, 'User not found');
                    users[msg.dest].write(encode(serverSend(socket.name, msg.msg)))
                    break;

                case ACTIONS.CLIENT_BROADCAST:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    if (!msg.msg)
                        return sendError(socket, 'Syntax : b;message');
                    broadcast(serverBroadcast(socket.name, msg.msg));
                    break;

                case ACTIONS.CLIENT_LIST_CLIENTS:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    socket.write(encode(serverListClients(Object.keys(users)))); 
                    break;

                case ACTIONS.CLIENT_QUIT:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    socket.write(encode(serverQuit(socket.name))); 
                    socket.end();
                    break;

                case ACTIONS.CLIENT_CGROUP:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    if (!msg.group) {
                        return sendError(socket, 'Syntax : cg;groupname');
                    }
                    groups[msg.group] = [socket.name];
                    socket.write(encode(serverCreateGroup(socket.name, msg.group)));
                    break;

                case ACTIONS.CLIENT_GROUPS:
                    if (!isInitialized(socket))
                        return sendError(socket, 'Introductions first...');
                    socket.write(encode(serverListClients(Object.keys(groups))));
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
