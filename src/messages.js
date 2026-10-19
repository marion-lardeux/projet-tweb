const {ACTIONS} = require('./constants');

function serverHello(name) {
    return {sender: name, action: ACTIONS.SERVER_HELLO, msg: `Welcome ${name}`};
}

function serverSend(sender, dest, message) {
    return {sender: sender, dest: dest, action: ACTIONS.SERVER_SEND, msg: message};
}

function serverBroadcast(sender, message) {
    return {sender: sender, action: ACTIONS.SERVER_BROADCAST, msg: message};
}

function serverListClients(clients, cmd) {
    return {clients: clients, cmd: cmd, action: ACTIONS.SERVER_LIST_CLIENTS};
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

function serverListGroups(groups) {
    return {groups: groups, action: ACTIONS.SERVER_GLIST};
}

function serverJoinGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GJOIN};
}

function serverLeaveGroup(name, group) {
    return {sender: name, group: group, action: ACTIONS.SERVER_GLEAVE};
}

function serverMembersGroup(group, members, cmd) {
    return {group: group, members: members, cmd: cmd, action: ACTIONS.SERVER_GMEMBERS};
}

function serverBroadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: ACTIONS.SERVER_GBROADCAST};
}

function serverMessagesGroup(group, messages) {
    return {group: group, messages: messages, action: ACTIONS.SERVER_GMSGS};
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

function serverStatesGroup(group, states) {
    return {group: group, states: states, action: ACTIONS.SERVER_GSTATES};
}

function serverAdmin(name, group, member) {
    return {sender: name, group: group, member: member, ACTION: ACTIONS.SERVER_ADMIN, msg: `${name} has added ${member} to the admin members.`};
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
    serverAdmin
};