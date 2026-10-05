const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const ACTIONS = {
    CLIENT_HELLO: 'client-hello',
    CLIENT_SEND: 'client-send',
    CLIENT_BROADCAST: 'client-broadcast',
    CLIENT_LIST_CLIENTS: 'client-list-clients',
    CLIENT_QUIT: 'client-quit',
    CLIENT_CGROUP: 'client-cgroup',
    CLIENT_JOIN: 'client-join',
    CLIENT_GBROADCAST: 'client-gbroadcast',
    CLIENT_MEMBERS: 'client-members',
    CLIENT_MSGS: 'client-msgs',
    CLIENT_GROUPS: 'client-groups',
    CLIENT_LEAVE: 'client-leave',
    CLIENT_INVITE: 'client-invite',
    CLIENT_KICK: 'client-kick',
    CLIENT_BAN: 'client-ban',
    CLIENT_UNBAN: 'client-unban',
    CLIENT_STATES: 'client-states',

    SERVER_HELLO: 'server-hello',
    SERVER_SEND: 'server-send',
    SERVER_BROADCAST: 'server-broadcast',
    SERVER_LIST_CLIENTS: 'server-list-clients',
    SERVER_QUIT: 'server-quit',
    SERVER_ERROR: 'server-error',
    SERVER_CGROUP: 'server-cgroup',
    SERVER_JOIN: 'server-join',
    SERVER_GBROADCAST: 'server-gbroadcast',
    SERVER_MEMBERS: 'server-members',
    SERVER_MSGS: 'server-msgs',
    SERVER_GROUPS: 'server-groups',
    SERVER_LEAVE: 'server-leave',
    SERVER_INVITE: 'server-invite',
    SERVER_KICK: 'server-kick',
    SERVER_BAN: 'server-ban',
    SERVER_UNBAN: 'server-unban',
    SERVER_STATES: 'server-states',

    SERVER_USER_CONNECTED: 'server-user-connected',
    SERVER_USER_DISCONNECTED: 'server-user-disconnected'
};

module.exports = {
    DEFAULT_HOST,
    DEFAULT_PORT,
    ACTIONS
};