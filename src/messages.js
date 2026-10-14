const { ACTIONS } = require('./constants');

function serverHello(name) {
    return {sender: name, action: ACTIONS.SERVER_HELLO, msg: `Welcome ${name}`};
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
    return {sender: name, action: ACTIONS.SERVER_QUIT, msg: `Farewell ${name}`};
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

function serverCreateGroup(group) {
    return {group: group, action: ACTIONS.SERVER_GCREATE, msg: `Group ${group} was created.`};
}

function serverJoinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GJOIN, msg: `Joined group ${group}.`};
}

function serverLeaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GLEAVE, msg: `Left group ${group}.`};
}

function serverBroadcastGroup(name, group, message) {
    return {group: group, msg: message, action: ACTIONS.SERVER_GBROADCAST};
}

function serverMembersGroup(group, members) {
    return {action: ACTIONS.SERVER_GMEMBERS, members: members};
}

function serverMessagesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GMSGS};
}

function serverListGroups(groups) {
    return {action: ACTIONS.SERVER_GLIST, groups: groups};
}

function serverInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.SERVER_GINVITE};
}

function serverKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: ACTIONS.SERVER_GKICK};
}

function serverBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: ACTIONS.SERVER_GBAN};
}

function serverUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.SERVER_GUNBAN};
}

function serverStatesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GSTATES};
}

module.exports = {
    serverHello,
    serverSend,
    serverBroadcast,
    serverListClients,
    serverQuit,
    serverError,
    serverUserConnected,
    serverUserDisconnected,
    serverCreateGroup,
    serverJoinGroup,
    serverLeaveGroup,
    serverBroadcastGroup,
    serverMembersGroup,
    serverMessagesGroup,
    serverListGroups,
    serverInviteGroup,
    serverKickGroup,
    serverBanGroup,
    serverUnbanGroup,
    serverStatesGroup
};