const {serverSend, serverBroadcast, serverListClients, serverQuit} = require('./messages');
const {LIMITS} = require('../common/constants');

const TOO_LONG = 'Message too long (max ' + LIMITS.MESSAGE + ' characters)';

function tooLong(text) {
    return typeof text !== 'string' || text.length > LIMITS.MESSAGE;
}

function createMessageService(users, {send, remember}) {
    function privateMessage(socket, msg) {
        if (!msg.dest || !msg.msg) {
            return 'Syntax : s;dest;message';
        }
        if (tooLong(msg.msg)) {
            return TOO_LONG;
        }
        if (!users[msg.dest]) {
            return 'User not found';
        }
        const line = socket.name + ' -> ' + msg.dest + ' : ' + msg.msg;
        send(users[msg.dest], serverSend(socket.name, msg.dest, msg.msg));
        if (msg.dest !== socket.name) {
            send(socket, serverSend(socket.name, msg.dest, msg.msg));
        }
        remember(socket.userId, 'private', line);
        if (msg.dest !== socket.name) {
            remember(users[msg.dest].userId, 'private', line);
        }
        return null;
    }

    function broadcastAll(socket, msg) {
        if (!msg.msg) {
            return 'Syntax : b;message';
        }
        if (tooLong(msg.msg)) {
            return TOO_LONG;
        }
        const line = socket.name + ' : ' + msg.msg;
        for (const name in users) {
            send(users[name], serverBroadcast(socket.name, msg.msg));
            remember(users[name].userId, 'broadcast', line);
        }
        return null;
    }

    function listClients(socket, cmd) {
        send(socket, serverListClients(socket.name, Object.keys(users), cmd));
    }

    function quit(socket) {
        send(socket, serverQuit(socket.name));
        socket.end();
    }

    return {privateMessage, broadcastAll, listClients, quit};
}

module.exports = {createMessageService};