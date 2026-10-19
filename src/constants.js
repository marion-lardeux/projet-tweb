const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const ACTIONS = {
    CLIENT_HELLO: 'client-hello',
    CLIENT_SEND: 'client-send',
    CLIENT_BROADCAST: 'client-broadcast',
    CLIENT_LIST_CLIENTS: 'client-list-clients',
    CLIENT_QUIT: 'client-quit',
    CLIENT_GCREATE: 'cgroupe',
    CLIENT_GJOIN: 'join',
    CLIENT_GBROADCAST: 'gbroadcast',
    CLIENT_GMEMBERS: 'members',
    CLIENT_GMSGS: 'msgs',
    CLIENT_GLIST: 'groups',
    CLIENT_GLEAVE: 'leave',
    CLIENT_GINVITE: 'invite',
    CLIENT_GKICK: 'kick',
    CLIENT_GBAN: 'ban',
    CLIENT_GUNBAN: 'unban',
    CLIENT_GSTATES: 'states',
    CLIENT_ADMIN: 'client-admin',

    SERVER_HELLO: 'server-hello',
    SERVER_SEND: 'server-send',
    SERVER_BROADCAST: 'server-broadcast',
    SERVER_LIST_CLIENTS: 'server-list-clients',
    SERVER_QUIT: 'server-quit',
    SERVER_ERROR: 'server-error',
    SERVER_GCREATE: 'server-create-group',
    SERVER_GJOIN: 'server-join-group',
    SERVER_GLEAVE: 'server-leave-group',
    SERVER_GBROADCAST: 'server-broadcast-group',
    SERVER_GMEMBERS: 'server-members-group',
    SERVER_GMSGS: 'server-messages-group',
    SERVER_GLIST: 'server-list-groups',
    SERVER_GINVITE: 'server-invite-group',
    SERVER_GKICK: 'server-kick-group',
    SERVER_GBAN: 'server-ban-group',
    SERVER_GUNBAN: 'server-unban-group',
    SERVER_GSTATES: 'server-states-group',
    SERVER_ADMIN: 'server-admin',

    SERVER_USER_CONNECTED: 'server-user-connected',
    SERVER_USER_DISCONNECTED: 'server-user-disconnected',
};

module.exports = {
    DEFAULT_HOST,
    DEFAULT_PORT,
    ACTIONS
};