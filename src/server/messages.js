const {SERVER_ACTIONS} = require('../common/constants');

function serverHello(name, message) {
    const res = {sender: name, action: SERVER_ACTIONS.HELLO};
    if (message !== undefined) {
        res.msg = message;
    }
    return res;
}

function serverSend(sender, dest, message) {
    return {sender: sender, dest: dest, action: SERVER_ACTIONS.SEND, msg: message};
}

function serverBroadcast(sender, message) {
    return {sender: sender, msg: message, action: SERVER_ACTIONS.BROADCAST};
}

function serverListClients(name, clients, cmd) {
    return {sender: name, clients: clients, cmd: cmd, action: SERVER_ACTIONS.LIST};
}

function serverQuit(name) {
    return {sender: name, action: SERVER_ACTIONS.QUIT};
}

function serverNonValid(name, message) {
    return {sender: name, msg: message, action: SERVER_ACTIONS.NONVALID};
}

function serverUserConnected(name) {
    return {sender: name, action: SERVER_ACTIONS.USER_CONNECTED};
}

function serverUserDisconnected(name) {
    return {sender: name, action: SERVER_ACTIONS.USER_DISCONNECTED};
}

function serverCreateGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.CREATE_GROUP};
}

function serverListGroups(name, groups) {
    return {sender: name, groups: groups, action: SERVER_ACTIONS.LIST_GROUPS};
}

function serverJoinGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.JOIN_GROUP};
}

function serverLeaveGroup(name, group) {
    return {sender: name, group: group, action: SERVER_ACTIONS.LEAVE_GROUP};
}

function serverMembersGroup(name, group, members, cmd) {
    return {sender: name, group: group, members: members, cmd: cmd, action: SERVER_ACTIONS.MEMBERS_GROUP};
}

function serverBroadcastGroup(name, group, message) {
    return {sender: name, group: group, message: message, action: SERVER_ACTIONS.BROADCAST_GROUP};
}

function serverMessagesGroup(name, group, messages) {
    return {sender: name, group: group, messages: messages, action: SERVER_ACTIONS.MESSAGES_GROUP};
}

function serverInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: SERVER_ACTIONS.INVITE_GROUP};
}

function serverKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: SERVER_ACTIONS.KICK_GROUP};
}

function serverBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: SERVER_ACTIONS.BAN_GROUP};
}

function serverUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: SERVER_ACTIONS.UNBAN_GROUP};
}

function serverStatesGroup(name, group, states) {
    return {sender: name, group: group, states: states, action: SERVER_ACTIONS.STATES_GROUP};
}

function serverNewAdmin(group, newAdmin) {
    return {group: group, newAdmin: newAdmin, action: SERVER_ACTIONS.NEW_ADMIN};
}

function serverDeleteGroup(group) {
    return {group: group, action: SERVER_ACTIONS.DELETE_GROUP};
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
    serverNonValid,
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
    serverNewAdmin, 
    serverDeleteGroup,
    serverAuthResult, 
    serverHistory
};