const {ACTIONS} = require('../constants');

function hello(name) {
    return {sender: name, action: ACTIONS.CLIENT_HELLO};
}

function send(name, dest, message) {
    return {sender: name, dest: dest, msg: message, action: ACTIONS.CLIENT_SEND};
}

function broadcast(name, message) {
    return {sender: name, msg: message, action: ACTIONS.CLIENT_BROADCAST};
}

function listClients(name, cmd) {
    return {sender: name, cmd: cmd, action: ACTIONS.CLIENT_LIST_CLIENTS};
}

function quit(name) {
    return {sender: name, action: ACTIONS.CLIENT_QUIT};
}

function createGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GCREATE};
}

function listGroups(name) {
    return {name: name, action: ACTIONS.CLIENT_GLIST};
}

function joinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GJOIN};
}

function leaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GLEAVE};
}

function membersGroup(name, group, cmd) {
    return {sender: name, group: group, cmd: cmd, action: ACTIONS.CLIENT_GMEMBERS};
}

function broadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: ACTIONS.CLIENT_GBROADCAST};
}

function messagesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_GMSGS};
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

function admin(name, group, member) {
    return {sender: name, group: group, member: member, action: ACTIONS.CLIENT_ADMIN};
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
    statesGroup,
    admin
};