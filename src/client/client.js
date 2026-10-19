// Fragment pédagogique : le protocole et la gestion des erreurs sont à compléter.
const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, ACTIONS} = require('../constants');
const {screen, msg_box, global_users_box, group_users_box, type_box} = require('./ui');
const {hello, send, broadcast, listClients, quit, createGroup, listGroups, joinGroup, leaveGroup, broadcastGroup, membersGroup, admin} = require('./commands');
const {encode, createParser} = require('../protocol');
const {logaction} = require('../debug');

const argv = require('yargs')(process.argv.slice(2)).argv;
var client = new net.Socket();

const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;
const name = argv.name;

if(!name) {
    console.log('Name is not specified in connection, aborting...');
    process.exit(1);
    return;
}

function showHelp() {
    msg_box.pushLine('');
    msg_box.pushLine('Available commands :');
    msg_box.pushLine('  hello               Introduce new user to the server');
    msg_box.pushLine('  s;dest;msg          Send a private message to a user');
    msg_box.pushLine('  b;msg               Broadcast a message to all users');
    msg_box.pushLine('  ls;                 Display a list of connected users');
    msg_box.pushLine('  cg;group            Create a new group');
    msg_box.pushLine('  groups;             Display a list of active groups');
    msg_box.pushLine('  j;group             Join a group');
    msg_box.pushLine('  leave;group         Leave a group');
    msg_box.pushLine('  members;group       Display a list of group members');
    msg_box.pushLine('  admin;group;member  [Admin] Give admin rights to a group member');
    msg_box.pushLine('  q;                  Quit');
    msg_box.pushLine('  help                Display help');
    msg_box.pushLine('');
    screen.render();
}

client.connect(port, host, function() {
    msg_box.pushLine('{green-fg}Connected{/green-fg}');
    screen.render();
});

client.on('data', createParser(
    function(message) {
        if (message.msg) {
            // Censé permettre de pouvoir tout afficher un gros message => Fonctionne pas encore !
            const cleanMsg = message.msg.replace(/\r?\n/g, '\n');
            const lines = cleanMsg.split('\n');
            if (message.action === ACTIONS.SERVER_SEND) {
                lines.forEach(line => {msg_box.pushLine(`{cyan-fg}[Private]\n${message.sender} -> ${message.dest} : ${line}{/cyan-fg}`);});
            }
            else if (message.action === ACTIONS.SERVER_BROADCAST) {
                lines.forEach(line => {msg_box.pushLine(`{yellow-fg}[Broadcast]\n${message.sender} : ${line}{/yellow-fg}`);});
            }
            else if (message.action === ACTIONS.SERVER_GBROADCAST) {
                lines.forEach(line => {msg_box.pushLine(`{blue-fg}[${message.group}]\n${message.sender} : ${line}{/blue-fg}`);});
            }
            else {
                lines.forEach(line => {msg_box.pushLine(line);});
            }
            msg_box.setScrollPerc(100);
        }
        if (message.action === ACTIONS.SERVER_LIST_CLIENTS) {
            if (message.cmd) {
                msg_box.pushLine('Connected users : ' + message.clients.join(', '));
            }
            global_users_box.setContent('{bold}Global Users :{/bold}\n' + message.clients.join('\n'));
        }
        if (message.action === ACTIONS.SERVER_GMEMBERS) {
            if (message.group) {
                if (message.cmd) {
                    msg_box.pushLine('Connected [' + message.group + '] admins : ' + message.members[0].join(', '));
                    msg_box.pushLine('Connected [' + message.group + '] members : ' + message.members[1].join(', '));
                }
                group_users_box.setContent(`{bold}Group [${message.group}]{/bold}\nAdmins :\n` + message.members[0].join('\n') + `\n\nUsers :\n` + message.members[1].join('\n'));
            }
            else {
                group_users_box.setContent('{bold}Group Members :{/bold}\n(No active group)');
            }
        }
        if (message.action === ACTIONS.SERVER_GLIST) {
            msg_box.pushLine('Active groups : ' + message.groups.join(', '));
        }
        if (message.action === ACTIONS.SERVER_USER_CONNECTED) {
            msg_box.pushLine(`{green-fg}>>> ${message.sender} has joined the chat.{/green-fg}`);
        }
        if (message.action === ACTIONS.SERVER_USER_DISCONNECTED) {
            msg_box.pushLine(`{red-fg}<<< ${message.sender} has left the chat.{/red-fg}`);
        }
        if (message.action === ACTIONS.SERVER_GJOIN) {
            msg_box.pushLine(`{green-fg}>>> ${message.sender} has joined group ${message.group}.{/green-fg}`);
        }
        if (message.action === ACTIONS.SERVER_GLEAVE) {
            msg_box.pushLine(`{red-fg}<<< ${message.sender} has left the group ${message.group}.{/red-fg}`);
        }
        logaction(message.action);
        if (message.action === ACTIONS.SERVER_QUIT) {
            process.exit(0);
        }
        screen.render();
    }, 
    function() {
        msg_box.pushLine('{red-fg}Invalid JSON server message{/red-fg}');
        screen.render();
    }
));

client.on('error', function(error) {
    msg_box.pushLine(`{red-fg}Connection error: ${error.message}{/red-fg}`);
    screen.render();
});

client.on('close', function() {
    msg_box.pushLine('{yellow-fg}Connection closed{/yellow-fg}');
    screen.render();
    process.exit(0);
});

type_box.on('submit', function(line) {
    const content = line.split(';');
    const command = content[0].trim();
    let message; 
    switch (command) {
        case 'help':
            if (content.length !== 1) {
                msg_box.pushLine('Syntax : help');
                break;
            }
            showHelp();
            break;
        case 'hello' : 
            if (content.length !== 1) {
                msg_box.pushLine('Syntax : hello');
                break; 
            }
            message = hello(name);
            break;
        case 's' : 
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : s;dest;message');
                break; 
            }
            message = send(name, content[1], content[2]);
            break; 
        case 'b':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : b;message');
                break;
            }
            message = broadcast(name, content[1]);
            break;
        case 'ls' : 
            if (content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : ls;');
                break;
            }
            message = listClients(name, true);
            break;
        case 'q':
            if (content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : q;');
                break;
            }
            message = quit(name);
            break;
        case 'cg':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : cg;group');
                break;
            }
            message = createGroup(content[1]);
            break;
        case 'groups':
            if(content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : groups;');
                break;
            }
            message = listGroups(name, true);
            break;
        case 'j':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : j;group');
                break;
            }
            message = joinGroup(name, content[1]);
            break;
        case 'leave':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : leave;group');
                break;
            }
            message = leaveGroup(name, content[1]);
            break;
        case 'members':
            if(content.length !== 2) {
                msg_box.pushLine('Syntax : members;group');
                break;
            }
            message = membersGroup(name, content[1], true);
            break;
        case 'bg':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : bg;group;msg');
                break;
            }
            message = broadcastGroup(name, content[1], content[2])
            break;
        case 'admin':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : admin;group;member');
                break;
            }
            message = admin(name, content[1], content[2]);
            break;
        default:
            msg_box.pushLine('Command does not exist');
            break; 
    }
    
    if (message) {
        client.write(encode(message));
    }

    type_box.clearValue();
    type_box.focus();
    screen.render();
});