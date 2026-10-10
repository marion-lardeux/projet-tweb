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

function serverCreateGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_CGROUP};
}

function serverJoinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_JOIN};
}

function serverBroadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: ACTIONS.SERVER_GBROADCAST};
}

function serverMembersGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_MEMBERS};
}

function serverMessagesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_MSGS};
}

function serverGroups(name) {
    return {sender: name, action: ACTIONS.SERVER_GROUPS};
}

function serverLeaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_LEAVE};
}

function serverInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.SERVER_INVITE};
}

function serverKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: ACTIONS.SERVER_KICK};
}

function serverBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: ACTIONS.SERVER_BAN};
}

function serverUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: ACTIONS.SERVER_UNBAN};
}

function serverStatesGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_STATES};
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
    serverBroadcastGroup,
    serverMembersGroup,
    serverMessagesGroup,
    serverGroups,
    serverLeaveGroup,
    serverInviteGroup,
    serverKickGroup,
    serverBanGroup,
    serverUnbanGroup,
    serverStatesGroup
};