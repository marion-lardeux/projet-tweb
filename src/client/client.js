// Fragment pédagogique : le protocole et la gestion des erreurs sont à compléter.
const net = require('net');
const readline = require('node:readline');

const {DEFAULT_HOST, DEFAULT_PORT, ACTIONS} = require('../constants');
const {hello, send, broadcast, listClients, quit} = require('./commands');
const {encode, createParser} = require('../protocol');
const {logaction} = require('../debug');

const argv = require('yargs')(process.argv.slice(2)).argv;
var client = new net.Socket();

const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;
const name = argv.name;

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> '
});

function showHelp() {
    console.log('');
    console.log('Commandes disponibles :');
    console.log('  hello          Se présenter au serveur');
    console.log('  s;dest;msg     Envoyer un message à un utilisateur');
    console.log('  b;msg          Envoyer un message à tous');
    console.log('  ls;            Afficher les utilisateurs connectés');
    console.log('  q;             Quitter');
    console.log('  help           Afficher aide');
    console.log('');
}

client.connect(port, host, function() {
    console.log('Connected');
    rl.prompt();
});

client.on('data', createParser(
    function(message) {
        if (message.msg) {
            console.log(message.msg);
        }
        if (message.clients) { 
            console.log('Connected users :', message.clients.join(', ')); 
        }
        if (message.action === ACTIONS.SERVER_USER_CONNECTED) {
            console.log(`${message.sender} a rejoint la conversation.`);
        }
        if (message.action === ACTIONS.SERVER_USER_DISCONNECTED) {
            console.log(`${message.sender} a quitté la conversation.`);
        }
        logaction(message.action);
        if (message.action === ACTIONS.SERVER_QUIT) {
            process.exit(0);
        }
        rl.prompt();
    }, 
    function() {
        console.error('Message JSON serveur invalide');
        rl.prompt(); 
    }
));

client.on('error', function(error) {
    console.error('Connection error', error.message);
});

client.on('close', function() {
    rl.close();
});

rl.on('line', function(line) {
    const content = line.split(';');
    const command = content[0]; 
    let message; 
    switch (command) {
        case 'help':
            if (content.length !== 1) {
                console.log('Commande invalide');
                break;
            }
            showHelp();
            break;
        case 'hello' : 
            if (content.length !== 1) {
                console.log('Commande invalide');
                break; 
            }
            message = hello(name);
            break;
        case 's' : 
            if (content.length !== 3) {
                console.log('Usage : s;dest;message');
                break; 
            }
            message = send(name, content[1], content[2]);
            break; 
        case 'b':
            if (content.length !== 2) {
                console.log('Usage : b;message');
                break;
            }
            message = broadcast(name, content[1]);
            break;
        case 'ls' : 
            if (content.length !== 2 || content[1] !== '') {
                console.log("La commande doit être 'ls;'");
                break;
            }
            message = listClients(name);
            break;
        case 'q':
            if (content.length !== 2 || content[1] !== '') {
                console.log("La commande doit être 'q;'");
                break;
            }
            message = quit(name);
            break;
        default:
            console.log('Commande non existante');
            break; 
    }
    
    if (message) {
        client.write(encode(message));
    }

    rl.prompt(); 
});