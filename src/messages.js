const { ACTIONS } = require('./constants');

function serverHello(name) {
    return {sender: name, action: ACTIONS.SERVER_HELLO, msg: `Bienvenue ${name}`};
}

function serverSend(sender, message) {
    return {sender: sender, action: ACTIONS.SERVER_SEND, msg: message};
}

function serverBroadcast(sender, message) {
    return {sender: sender, action: ACTIONS.SERVER_BROADCAST, msg: message};
}

function serverListClients(clients) {
    return {action: ACTIONS.SERVER_LIST_CLIENTS, clients: clients};
}

function serverQuit(name) {
    return {sender: name, action: ACTIONS.SERVER_QUIT, msg: `Au revoir ${name}`};
}

function serverError(message) {
    return {action: ACTIONS.SERVER_ERROR, msg: message};
}

function serverUserConnected(name) {
    return {sender: name, action: ACTIONS.SERVER_USER_CONNECTED};
}

function serverUserDisconnected(name) {
    return {sender: name, action: ACTIONS.SERVER_USER_DISCONNECTED};
}

module.exports = {
    serverHello,
    serverSend,
    serverBroadcast,
    serverListClients,
    serverQuit,
    serverError,
    serverUserConnected,
    serverUserDisconnected
};