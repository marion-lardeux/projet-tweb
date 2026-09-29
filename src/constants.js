const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 8080;

const ACTIONS = {
    CLIENT_HELLO: 'client-hello',
    CLIENT_SEND: 'client-send',
    CLIENT_BROADCAST: 'client-broadcast',
    CLIENT_LIST_CLIENTS: 'client-list-clients',
    CLIENT_QUIT: 'client-quit',

    SERVER_HELLO: 'server-hello',
    SERVER_SEND: 'server-send',
    SERVER_BROADCAST: 'server-broadcast',
    SERVER_LIST_CLIENTS: 'server-list-clients',
    SERVER_QUIT: 'server-quit',
    SERVER_ERROR: 'server-error',

    SERVER_USER_CONNECTED: 'server-user-connected',
    SERVER_USER_DISCONNECTED: 'server-user-disconnected'
};

module.exports = {
    DEFAULT_HOST,
    DEFAULT_PORT,
    ACTIONS
};