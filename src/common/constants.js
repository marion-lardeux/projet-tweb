const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const LIMITS = {
    NAME: 30,
    PASSWORD: 30,
    MESSAGE: 100,
    HISTORY: 100
};
const BUFFER_MAX_SIZE = 8192;

const CLIENT_ACTIONS = {
    HELLO: 'client-hello',
    SEND: 'client-send',
    BROADCAST: 'client-broadcast',
    LIST: 'client-list-clients',
    QUIT: 'client-quit',
    CREATE_GROUP: 'client-cgroupe',
    LIST_GROUPS: 'client-groups',
    JOIN_GROUP: 'client-join',
    MEMBERS_GROUP: 'client-members',
    LEAVE_GROUP: 'client-leave',
    BROADCAST_GROUP: 'client-gbroadcast',
    MESSAGES_GROUP: 'client-msgs',
    KICK_GROUP: 'client-kick',
    BAN_GROUP: 'client-ban',
    UNBAN_GROUP: 'client-unban',
    INVITE_GROUP: 'client-invite',
    STATES_GROUP: 'client-states',
    REGISTER: 'register',
    AUTH: 'auth',
    HISTORY: 'client-history'
};

const SERVER_ACTIONS = {    
    HELLO: 'server-hello',
    SEND: 'server-send',
    BROADCAST: 'server-broadcast',
    LIST: 'server-list-clients',
    QUIT: 'server-quit',
    CREATE_GROUP: 'server-cgroupe',
    LIST_GROUPS: 'server-groups',
    JOIN_GROUP: 'server-join',
    MEMBERS_GROUP: 'server-members',
    LEAVE_GROUP: 'server-leave',
    BROADCAST_GROUP: 'server-gbroadcast',
    MESSAGES_GROUP: 'server-msgs',
    STATES_GROUP: 'server-states',
    KICK_GROUP: 'server-kick',
    BAN_GROUP: 'server-ban',
    UNBAN_GROUP: 'server-unban',
    INVITE_GROUP: 'server-invite',
    USER_CONNECTED: 'server-user-connected',
    USER_DISCONNECTED: 'server-user-disconnected',
    NEW_ADMIN: 'server-new-admin',
    DELETE_GROUP: 'server-delete-group',
    NONVALID: 'non-valid',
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
    LIMITS, 
    BUFFER_MAX_SIZE,
    CLIENT_ACTIONS,
    SERVER_ACTIONS,
    SESSION_STATES
};