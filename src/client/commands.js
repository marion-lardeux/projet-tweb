const { ACTIONS } = require('../constants');

function hello(name) {
    return {sender: name,action: ACTIONS.CLIENT_HELLO};
}

function send(name, dest, message) {
    return {sender: name, dest: dest, msg: message, action: ACTIONS.CLIENT_SEND};
}

function broadcast(name, message) {
    return {sender: name, msg: message, action: ACTIONS.CLIENT_BROADCAST};
}

function listClients(name) {
    return {sender: name, action: ACTIONS.CLIENT_LIST_CLIENTS};
}

function quit(name) {
    return {sender: name, action: ACTIONS.CLIENT_QUIT};
}

module.exports = {
    hello,
    send,
    broadcast,
    listClients,
    quit
};