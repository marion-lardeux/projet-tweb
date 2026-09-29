// Fragment pédagogique : le protocole et la gestion des erreurs sont à compléter.
var net = require('net');
var client = new net.Socket();
const readline = require('node:readline');
const argv = require('yargs')(process.argv.slice(2)).argv;
const { logaction } = require("../debug.js");
const { clientCall, commands } = require("../messages.js");

var name;
if(argv.name) {
    name = argv.name;
}

client.connect(process.env.PORT, process.env.IP, function() {
    console.log('Connected');
    process.stdout.write('>');
});

client.on('data', function(data) {
    data = JSON.parse(data);
    console.log(data.msg);
    logaction(data.action);
    if(data.action === 'error' || data.action === 'server-quit') {
        process.exit(0);
    }
    process.stdout.write('>');
});

process.stdin.resume(); 
process.stdin.setEncoding('utf8');
process.stdout.write('>');
const rl = readline.createInterface(process.stdin);
rl.on('line', (data) => {
    console.log(data);
    client.write(clientCall(name, data));
});
