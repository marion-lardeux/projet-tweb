const net = require('node:net');
const {spawn} = require('node:child_process');
const {encode, createParser} = require('../../src/common/protocol');
const {createHandshake, clientKeyMessage, readKeyMessage, deriveKeys, createChannel} = require('../../src/common/crypto');

function startServer(port, dbFile) {
    const proc = spawn('node', ['src/server/server.js'], {
        env: {...process.env, PORT: String(port), DB_PATH: dbFile, BCRYPT_COST: '4', DEBUG: 'action'}
    });
    let output = '';
    proc.stdout.on('data', (d) => (output += d));
    proc.stderr.on('data', (d) => (output += d));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('le serveur ne démarre pas')), 5000);
        proc.stdout.on('data', (d) => {
            if (String(d).includes('Server listening')) {
                clearTimeout(timer);
                resolve({
                    getOutput: () => output,
                    stop: () => new Promise((res) => { proc.once('exit', res); proc.kill(); })
                });
            }
        });
    });
}

function connect(port, {secure = true} = {}) {
    return new Promise((resolve, reject) => {
        const socket = net.connect(port, '127.0.0.1');
        const received = [];
        const wire = [];
        const waiters = [];
        const handshake = createHandshake();
        let channel = null;

        const client = {
            socket,
            received,
            wire,
            get channel() { return channel; },
            send: (msg) => {
                const line = encode(channel ? channel.seal(msg) : msg);
                wire.push(line);
                socket.write(line);
            },
            sendRaw: (line) => {
                wire.push(line);
                socket.write(line);
            },
            closed: new Promise((res) => socket.once('close', res)),
            waitFor(predicate) {
                return new Promise((res, rej) => {
                    const timer = setTimeout(() => rej(new Error('timeout, reçu : ' + JSON.stringify(received))), 3000);
                    const check = () => {
                        const found = received.find(predicate);
                        if (found) {
                            clearTimeout(timer);
                            waiters.splice(waiters.indexOf(check), 1);
                            res(found);
                        }
                    };
                    waiters.push(check);
                    check();
                });
            },
            close: () => new Promise((res) => { socket.once('close', res); socket.end(); })
        };

        socket.on('data', (data) => wire.push(data.toString()));
        socket.on('data', createParser((msg) => {
            if (secure && !channel) {
                try {
                    const peer = readKeyMessage(msg, 'server-key', 'serverNonce');
                    channel = createChannel(deriveKeys(handshake, peer.publicKey, handshake.nonce, peer.nonce));
                    resolve(client);
                } catch (err) {
                    reject(err);
                }
                return;
            }
            received.push(secure ? channel.open(msg) : msg);
            waiters.slice().forEach((w) => w());
        }, () => {}));

        socket.on('connect', () => {
            if (secure) {
                client.sendRaw(encode(clientKeyMessage(handshake)));
            } else {
                resolve(client);
            }
        });
        socket.on('error', () => {});
    });
}

async function createAccount(port, name, password) {
    const c = await connect(port);
    c.send({action: 'register', name, password});
    await c.waitFor((m) => m.action === 'auth-result' && m.ok);
    await c.close();
}

async function login(port, name, password) {
    const c = await connect(port);
    c.send({action: 'auth', name, password});
    await c.waitFor((m) => m.action === 'auth-result' && m.ok);
    c.send({action: 'client-hello', sender: name});
    await c.waitFor((m) => m.action === 'server-hello');
    return c;
}

async function getHistory(client) {
    const before = client.received.filter((m) => m.action === 'server-history').length;
    client.send({action: 'client-history'});
    const answer = await client.waitFor((m) => m.action === 'server-history' && client.received.filter((x) => x.action === 'server-history').indexOf(m) === before);
    return answer.history.map((h) => h.body);
}

module.exports = {startServer, connect, createAccount, login, getHistory};