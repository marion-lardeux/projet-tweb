const net = require('node:net');
const {spawn} = require('node:child_process');
const {encode, createParser} = require('../src/common/protocol');

function startServer(port, dbFile) {
    const proc = spawn('node', ['src/server/server.js'], {
        env: {...process.env, PORT: String(port), DB_PATH: dbFile, BCRYPT_COST: '4'}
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

function connect(port) {
    return new Promise((resolve) => {
        const socket = net.connect(port, '127.0.0.1');
        const received = [];
        const waiters = [];
        socket.on('data', createParser((msg) => {
            received.push(msg);
            waiters.slice().forEach((w) => w());
        }, () => {}));
        const client = {
            socket,
            received,
            send: (msg) => socket.write(encode(msg)),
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
        socket.on('connect', () => resolve(client));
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
    return c;
}

async function getHistory(client) {
    const before = client.received.filter((m) => m.action === 'server-history').length;
    client.send({action: 'client-history'});
    const answer = await client.waitFor((m) => m.action === 'server-history' && client.received.filter((x) => x.action === 'server-history').indexOf(m) === before);
    return answer.history.map((h) => h.body);
}

module.exports = {startServer, connect, createAccount, login, getHistory};