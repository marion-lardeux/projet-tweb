const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const ACTIONS = {
    CLIENT_HELLO: 'client-hello',
    CLIENT_SEND: 'client-send',
    CLIENT_BROADCAST: 'client-broadcast',
    CLIENT_LIST_CLIENTS: 'client-list-clients',
    CLIENT_QUIT: 'client-quit',
    CLIENT_GCREATE: 'client-create-group',
    CLIENT_GJOIN: 'client-join-group',
    CLIENT_GBROADCAST: 'client-broadcast-group',
    CLIENT_GMEMBERS: 'client-members-group',
    CLIENT_GMSGS: 'client-messages-group',
    CLIENT_GLIST: 'client-list-groups',
    CLIENT_GLEAVE: 'client-leave-group',
    CLIENT_GINVITE: 'client-invite-group',
    CLIENT_GKICK: 'client-kick-group',
    CLIENT_GBAN: 'client-ban-group',
    CLIENT_GUNBAN: 'client-unban-group',
    CLIENT_GSTATES: 'client-states-group',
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