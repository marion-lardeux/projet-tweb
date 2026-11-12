const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const CLIENT_ACTIONS = {
    HELLO: 'client-hello',
    SEND: 'client-send',
    BROADCAST: 'client-broadcast',
    LIST_CLIENTS: 'client-list-clients',
    QUIT: 'client-quit',
    GCREATE: 'cgroupe',
    GJOIN: 'join',
    GBROADCAST: 'gbroadcast',
    GMEMBERS: 'members',
    GMSGS: 'msgs',
    GLIST: 'groups',
    GLEAVE: 'leave',
    GINVITE: 'invite',
    GKICK: 'kick',
    GBAN: 'ban',
    GUNBAN: 'unban',
    GSTATES: 'states',
    ADMIN: 'client-admin', 
    REGISTER: 'register', 
    AUTH: 'auth', 
    HISTORY: 'client-history'
};

const SERVER_ACTIONS = {
    HELLO: 'server-hello',
    SEND: 'server-send',
    BROADCAST: 'server-broadcast',
    LIST_CLIENTS: 'server-list-clients',
    QUIT: 'server-quit',
    ERROR: 'server-error',
    GCREATE: 'server-create-group',
    GJOIN: 'server-join-group',
    GLEAVE: 'server-leave-group',
    GBROADCAST: 'server-broadcast-group',
    GMEMBERS: 'server-members-group',
    GMSGS: 'server-messages-group',
    GLIST: 'server-list-groups',
    GINVITE: 'server-invite-group',
    GKICK: 'server-kick-group',
    GBAN: 'server-ban-group',
    GUNBAN: 'server-unban-group',
    GSTATES: 'server-states-group',
    GADMIN: 'server-admin-group',
    USER_CONNECTED: 'server-user-connected',
    USER_DISCONNECTED: 'server-user-disconnected', 
    AUTH_RESULT: 'auth-result', 
    HISTORY: 'server-history'
};

const SESSION_STATES = {
    CONNECTED: 'connected', 
    SECURE: 'secure', 
    AUTHENTICATED: 'authenticated'
};

module.exports = {
    DEFAULT_HOST,
    DEFAULT_PORT,
    CLIENT_ACTIONS,
    SERVER_ACTIONS,
    SESSION_STATES
};