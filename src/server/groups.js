const {encode} = require("../common/protocol");
const {serverError} = require("./messages");

function sendError(socket, message) {
    const error = serverError(socket.name, message);
    socket.write(encode(socket.channel ? socket.channel.seal(error) : error));
}

function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function membersList(admins, members) {
    var res = [[],[]];
    for (const m in members) {
        if (admins[m]) {
            res[0].push(m);
        }
        res[1].push(m);
    }
    return res;
}

function removeGroupMember(users, groups, name, group, cmd = false) {
    if (Object.keys(groups[group].admins).length === 1 && groups[group].admins[name]) {
        if (Object.keys(groups[group].members).length === 1) {
            delete groups[group];
        }
        else {
            if (cmd) {
                sendError(users[name], 'Give admin rights to another member before leaving.');
                return false;
            }
            else {
                delete groups[group].members[name];
                delete groups[group].admins[name];
                const usr = Object.keys(groups[group].members)[0]
                groups[group].admins[usr] = users[usr];
            }
        }
    }
    else {
        delete groups[group].members[name];
        delete groups[group].admins[name];
    }
    return true;
}

const MAX_HISTORY = 100;

function pushLimited(list, item) {
    list.push(item);
    if (list.length > MAX_HISTORY) {
        list.shift();
    }
}

function addState(groups, group, type, sender, dest = null, reason = null) {
    if (!groups[group]) {
        return;
    }
    pushLimited(groups[group].states, {type: type, sender: sender, dest: dest, reason: reason, date: new Date().toISOString()});
}

function isFilled(value) {
    return typeof value === 'string' && value.trim() !== '';
}

function resolveGroup(users, groups, socket, msg, syntax, {dest = false, reason = false, admin = false} = {}) {
    if (msg.sender !== socket.name) {
        sendError(socket, 'Sender identity does not match user identity.');
        return null;
    }
    if (!isFilled(msg.group) || (dest && !isFilled(msg.dest)) || (reason && typeof msg.reason !== 'string')) {
        sendError(socket, syntax);
        return null;
    }
    if (!has(groups, msg.group)) {
            sendError(socket, 'Group does not exist.');
            return null;
    }
    if (dest && !has(users, msg.dest)) {
        sendError(socket, 'User not found');
        return null;
    }
    const group = groups[msg.group];
    if (!has(group.members, socket.name)) {
        sendError(socket, 'Not a member of this group.');
        return null;
    }
    if (admin && !has(group.admins, socket.name)) {
        sendError(socket, 'Not an admin member of this group.');
        return null;
    }
    return group;
}

module.exports = {
    membersList,
    removeGroupMember,
    addState,
    resolveGroup,
    pushLimited
}