const {SERVER_ACTIONS} = require('../common/constants');

function serverHello(name) {
    return {sender: name, action: SERVER_ACTIONS.HELLO};
}

function serverSend(sender, dest, message) {
    return {sender: sender, dest: dest, action: SERVER_ACTIONS.SEND, msg: message};
}

function serverBroadcast(sender, message) {
    return {sender: sender, msg: message, action: SERVER_ACTIONS.BROADCAST};
}

function serverListClients(name, clients, cmd) {
    return {sender: name, clients: clients, cmd: cmd, action: SERVER_ACTIONS.LIST_CLIENTS};
}

function serverQuit(name) {
    return {sender: name, action: SERVER_ACTIONS.QUIT};
}

function serverError(name, message) {
    return {sender: name, msg: message, action: SERVER_ACTIONS.ERROR};
}

function serverUserConnected(name) {
    return {sender: name, action: SERVER_ACTIONS.USER_CONNECTED};
}

function serverUserDisconnected(name) {
    return {sender: name, action: SERVER_ACTIONS.USER_DISCONNECTED};
}

function serverCreateGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.GCREATE};
}

function serverListGroups(name, groups) {
    return {sender: name, groups: groups, action: SERVER_ACTIONS.GLIST};
}

function serverJoinGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.GJOIN};
}

function serverLeaveGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.GLEAVE};
}

function serverMembersGroup(name, group, members, cmd) {
    return {sender: name, group: group, members: members, cmd: cmd, action: SERVER_ACTIONS.GMEMBERS};
}

function serverBroadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: SERVER_ACTIONS.GBROADCAST};
}

function serverMessagesGroup(name, group, messages) {
    return {sender: name, group: group, messages: messages, action: SERVER_ACTIONS.GMSGS};
}

function serverInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: SERVER_ACTIONS.GINVITE};
}

function serverKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: SERVER_ACTIONS.GKICK};
}

function serverBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: SERVER_ACTIONS.GBAN};
}

function serverUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: SERVER_ACTIONS.GUNBAN};
}

function serverStatesGroup(name, group, states) {
    return {sender: name, group: group, states: states, action: SERVER_ACTIONS.GSTATES};
}

function serverAdminGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, ACTION: SERVER_ACTIONS.GADMIN};
}

function serverAuthResult(ok, code) {
    return {action: SERVER_ACTIONS.AUTH_RESULT, ok: ok, code: code};
}

function serverHistory(name, history) {
   return {sender: name, history: history, action: SERVER_ACTIONS.HISTORY};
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
    serverStatesGroup,
    serverAdminGroup,
    serverAuthResult, 
    serverHistory
};