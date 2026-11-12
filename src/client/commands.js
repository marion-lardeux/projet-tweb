const {CLIENT_ACTIONS} = require('../common/constants');

function clientHello(sender) {
    return {sender: sender, action: CLIENT_ACTIONS.HELLO};
}

function clientSend(name, dest, message) {
    return {sender: name, dest: dest, msg: message, action: CLIENT_ACTIONS.SEND};
}

function clientBroadcast(name, message) {
    return {sender: name, msg: message, action: CLIENT_ACTIONS.BROADCAST};
}

function clientListClients(name, cmd) {
    return {sender: name, cmd: cmd, action: CLIENT_ACTIONS.LIST_CLIENTS};
}

function clientQuit(name) {
    return {sender: name, action: CLIENT_ACTIONS.QUIT};
}

function clientCreateGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.GCREATE};
}

function clientListGroups(name) {
    return {name: name, action: CLIENT_ACTIONS.GLIST};
}

function clientJoinGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.GJOIN};
}

function clientLeaveGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.GLEAVE};
}

function clientMembersGroup(name, group, cmd) {
    return {sender: name, group: group, cmd: cmd, action: CLIENT_ACTIONS.GMEMBERS};
}

function clientBroadcastGroup(name, group, message) {
    return {sender: name, group: group, msg: message, action: CLIENT_ACTIONS.GBROADCAST};
}

function clientMessagesGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.GMSGS};
}

function clientInviteGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.GINVITE};
}

function clientKickGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest: dest, reason: reason, action: CLIENT_ACTIONS.GKICK};
}

function clientBanGroup(name, group, dest, reason) {
    return {sender: name, group: group, dest:dest, reason: reason, action: CLIENT_ACTIONS.GBAN};
}

function clientUnbanGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.GUNBAN};
}

function clientStatesGroup(name, group) {
    return {sender: name, group: group, action: CLIENT_ACTIONS.GSTATES};
}

function clientAdminGroup(name, group, dest) {
    return {sender: name, group: group, dest: dest, action: CLIENT_ACTIONS.GADMIN};
}

function clientRegister(name, password) {
    return {action: CLIENT_ACTIONS.REGISTER, name: name, password: password};
}

function clientAuth(name, password) {
    return {action: CLIENT_ACTIONS.AUTH, name: name, password: password};
}

function clientHistory(name) {
    return {sender: name, action: CLIENT_ACTIONS.HISTORY};
}


module.exports = {
    clientHello,
    clientSend,
    clientBroadcast,
    clientListClients,
    clientQuit,
    clientCreateGroup,
    clientListGroups,
    clientJoinGroup,
    clientLeaveGroup,
    clientMembersGroup,
    clientBroadcastGroup,
    clientMessagesGroup,
    clientInviteGroup,
    clientKickGroup,
    clientBanGroup,
    clientUnbanGroup,
    clientStatesGroup,
    clientAdminGroup,
    clientRegister,
    clientAuth, 
    clientHistory
};