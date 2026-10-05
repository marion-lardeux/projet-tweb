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

function createGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_CGROUP};
}

function joinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_JOIN};
}

function broadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: ACTIONS.CLIENT_GBROADCAST};
}

function membersGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_MEMBERS};
}

function messagesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_MSGS};
}

function groups(name) {
    return {sender: name, action: ACTIONS.CLIENT_GROUPS};
}

function leaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_LEAVE};
}

function inviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.CLIENT_INVITE};
}

function kickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: ACTIONS.CLIENT_KICK};
}

function banGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: ACTIONS.CLIENT_BAN};
}

function unbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.CLIENT_UNBAN};
}

function statesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.CLIENT_STATES};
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
    groups,
    leaveGroup,
    inviteGroup,
    kickGroup,
    banGroup,
    unbanGroup,
    statesGroup
};