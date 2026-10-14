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

function createGroup(group) {
    return {group: group, action: ACTIONS.CLIENT_GCREATE};
}

function joinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GJOIN};
}

function leaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GLEAVE};
}

function broadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: ACTIONS.CLIENT_GBROADCAST};
}

function membersGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GMEMBERS};
}

function messagesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GMSGS};
}

function listGroups(name) {
    return {sender: name, action: ACTIONS.CLIENT_GLIST};
}

function inviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.CLIENT_GINVITE};
}

function kickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: ACTIONS.CLIENT_GKICK};
}

function banGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: ACTIONS.CLIENT_GBAN};
}

function unbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.CLIENT_GUNBAN};
}

function statesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GSTATES};
}

module.exports = {
    hello,
    send,
    broadcast,
    listClients,
    quit,
    createGroup,
    joinGroup,
    broadcastGroup,
    membersGroup,
    messagesGroup,
    listGroups,
    leaveGroup,
    inviteGroup,
    kickGroup,
    banGroup,
    unbanGroup,
    statesGroup
};