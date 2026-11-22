const {LIMITS} = require('../common/constants');
const MAX_HISTORY = LIMITS.HISTORY;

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

function pushLimited(list, item) {
    list.push(item);
    if (list.length > MAX_HISTORY) {
        list.shift();
    }
}

function isFilled(value) {
    return typeof value === 'string' && value.trim() !== '';
}

function createGroupService(users = null, {isBanned, notifyMemberJoined} = {}) {
    if (users && (users.isBanned || users.notifyMemberJoined)) {
        ({isBanned, notifyMemberJoined} = users);
        users = null;
    }

    const groups = {};

    function fail(message) {
        throw new Error(message);
    }

    function nameOf(participant) {
        return typeof participant === 'string' ? participant : participant.name;
    }

    function isConnected(name) {
        return !users || has(users, name);
    }

    function getGroup(name, message = 'Group does not exist.') {
        if (!has(groups, name)) {
            fail(message);
        }
        return groups[name];
    }

    function requireMember(name, socket) {
        const group = getGroup(name);
        if (!has(group.members, nameOf(socket))) {
            fail('Not a member of this group.');
        }
        return group;
    }

    function resolve(socket, msg, syntax, {dest = false, reason = false, admin = false} = {}) {
        if (msg.sender !== socket.name) {
            fail('Sender identity does not match user identity.');
        }
        if (!isFilled(msg.group) || (dest && !isFilled(msg.dest)) || (reason && typeof msg.reason !== 'string')) {
            fail(syntax);
        }
        const group = getGroup(msg.group);
        if (dest && !isConnected(msg.dest)) {
            fail('User not found');
        }
        if (!has(group.members, socket.name)) {
            fail('Not a member of this group.');
        }
        if (admin && !has(group.admins, socket.name)) {
            fail('Not an admin member of this group.');
        }
        return group;
    }

    function addState(group, type, sender, dest = null, reason = null) {
        if (!groups[group]) {
            return;
        }
        pushLimited(groups[group].states, {type: type, sender: sender, dest: dest, reason: reason, date: new Date().toISOString()});
    }

    function removeMember(name, group) {
        const g = groups[group];
        if (!g.admins[name]) {
            delete g.members[name];
            return null;
        }
        if (Object.keys(g.members).length === 1) {
            delete groups[group];
            return null;
        }
        delete g.members[name];
        delete g.admins[name];
        const next = Object.keys(g.members)[0];
        g.admins[next] = users ? users[next] : next;
        return next;
    }

    const checkBanned = isBanned || ((group, name) => has(groups[group].banned, name));
    const notifyJoined = notifyMemberJoined || ((group, name) => addState(group, 'join', name));

    return {
        exists(name) {
            return has(groups, name);
        },

        names() {
            return Object.keys(groups);
        },

        get(name) {
            return getGroup(name);
        },

        members(name) {
            return [...Object.keys(getGroup(name).members)];
        },

        membersOf(name) {
            const group = getGroup(name);
            return membersList(group.admins, group.members);
        },

        requireMember,

        create(name, socket) {
            if (!name) {
                fail('Syntax : cg;group');
            }
            if (has(groups, name)) {
                fail('Group name already used');
            }
            groups[name] = {admins: {}, members: {}, banned: {}, invited: {}, messages: [], states: []};
            groups[name].admins[nameOf(socket)] = socket;
            groups[name].members[nameOf(socket)] = socket;
            addState(name, 'create', nameOf(socket));
            return groups[name];
        },

        join(name, socket) {
            const group = getGroup(name, 'Group does not exist');
            const member = nameOf(socket);
            if (has(group.members, member)) {
                fail('Already member of this group');
            }
            if (checkBanned(name, member)) {
                fail('Banned from this group');
            }
            if (!has(group.invited, member)) {
                fail('Not invited to this group');
            }
            group.members[member] = socket;
            delete group.invited[member];
            notifyJoined(name, member);
            return group;
        },

        leave(name, socket) {
            const group = getGroup(name, 'Group does not exist');
            const member = nameOf(socket);
            if (!has(group.members, member)) {
                fail('Not a member of this group');
            }
            const newAdmin = removeMember(member, name);
            addState(name, 'leave', member);
            return {deleted: !has(groups, name), newAdmin: newAdmin};
        },

        post(name, socket, text) {
            const group = requireMember(name, socket);
            if (typeof text !== 'string' || text.length > LIMITS.MESSAGE) {
                fail('Message too long (max ' + LIMITS.MESSAGE + ' characters)');
            }
            pushLimited(group.messages, {sender: nameOf(socket), msg: text, date: new Date().toISOString()});
            return group;
        },

        invite(msg, socket, syntax) {
            const group = resolve(socket, msg, syntax, {dest: true, admin: true});
            if (has(group.members, msg.dest)) {
                fail('User already member of this group.');
            }
            if (has(group.banned, msg.dest)) {
                fail('User is banned from this group.');
            }
            if (!has(group.invited, msg.dest)) {
                group.invited[msg.dest] = nameOf(socket);
            }
            addState(msg.group, 'invite', nameOf(socket), msg.dest);
            return group;
        },

        kick(msg, socket, syntax) {
            const group = resolve(socket, msg, syntax, {dest: true, reason: true, admin: true});
            if (has(group.admins, msg.dest)) {
                fail('Admins cannot be kicked.');
            }
            delete group.members[msg.dest];
            addState(msg.group, 'kick', socket.name, msg.dest, msg.reason);
            return group;
        },

        ban(msg, socket, syntax) {
            const group = resolve(socket, msg, syntax, {dest: true, reason: true, admin: true});
            if (has(group.admins, msg.dest)) {
                fail('Admins cannot be banned.');
            }
            if (has(group.banned, msg.dest)) {
                fail('User already banned.');
            }
            delete group.members[msg.dest];
            delete group.invited[msg.dest];
            group.banned[msg.dest] = {by: socket.name, reason: msg.reason};
            addState(msg.group, 'ban', socket.name, msg.dest, msg.reason);
            return group;
        },

        unban(msg, socket, syntax) {
            const group = resolve(socket, msg, syntax, {dest: true, admin: true});
            if (!has(group.banned, msg.dest)) {
                fail('User is not banned from this group.');
            }
            delete group.banned[msg.dest];
            addState(msg.group, 'unban', socket.name, msg.dest);
            return group;
        },

        resolve,

        handleDisconnect(name, group) {
            const wasMember = has(groups[group].members, name);
            delete groups[group].invited[name];
            const newAdmin = removeMember(name, group);
            if (wasMember) {
                addState(group, 'leave', name);
            }
            return {wasMember: wasMember, deleted: !has(groups, group), newAdmin: newAdmin};
        }
    };
}

module.exports = {
    createGroupService,
    membersList,
    pushLimited
};