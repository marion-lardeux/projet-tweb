const net = require('net');

const {DEFAULT_HOST, DEFAULT_PORT, SERVER_ACTIONS} = require('../common/constants');
const {screen, msg_box, global_users_box, group_users_box, type_box} = require('./ui');
const {clientHistory, clientHello, clientRegister, clientAuth, clientSend, clientBroadcast, clientListClients, clientQuit, clientCreateGroup, clientListGroups,
       clientJoinGroup, clientLeaveGroup, clientMembersGroup, clientBroadcastGroup, clientMessagesGroup,
       clientInviteGroup, clientKickGroup, clientBanGroup, clientUnbanGroup, clientStatesGroup, clientAdminGroup} = require('./commands');
const {encode, createParser} = require('../common/protocol');
const {createHandshake, clientKeyMessage, readKeyMessage, deriveKeys, createChannel} = require('../common/crypto');
const {logaction} = require('../common/debug');

const argv = require('yargs')(process.argv.slice(2)).argv;
var client = new net.Socket();
let currentGroup = null;
let channel = null;
const handshake = createHandshake();

const host = process.env.HOST || DEFAULT_HOST;
const port = process.env.PORT || DEFAULT_PORT;
const name = argv.name;
const password = argv.password !== undefined ? String(argv.password) : process.env.CHAT_PASSWORD;
const wantsRegister = argv.register === true;

if(!name || !password) {
    console.log('Usage : node src/client/client.js --name <name> --password <password> [--register]');
    process.exit(1);
    return;
}

function describeState(s) {
    const why = s.reason ? ` (${s.reason})` : '';
    switch (s.type) {
        case 'create': return `${s.sender} created the group`;
        case 'join':   return `${s.sender} joined the group`;
        case 'leave':  return `${s.sender} left the group`;
        case 'invite': return `${s.sender} invited ${s.dest}`;
        case 'kick':   return `${s.sender} kicked ${s.dest}${why}`;
        case 'ban':    return `${s.sender} banned ${s.dest}${why}`;
        case 'unban':  return `${s.sender} unbanned ${s.dest}`;
        default:       return `${s.type} ${s.sender}`;
    }
}

function showHelp() {
    msg_box.pushLine('');
    msg_box.pushLine('Available commands :');
    msg_box.pushLine('  s;dest;msg              Send a private message to a user');
    msg_box.pushLine('  history;                Display your saved message history');
    msg_box.pushLine('  b;msg                   Broadcast a message to all users');
    msg_box.pushLine('  ls;                     Display a list of connected users');
    msg_box.pushLine('  cg;group                Create a new group');
    msg_box.pushLine('  groups;                 Display a list of active groups');
    msg_box.pushLine('  j;group                 Join a group');
    msg_box.pushLine('  leave;group             Leave a group');
    msg_box.pushLine('  members;group           Display a list of group members');
    msg_box.pushLine('  messages;group          Display the messages history of a group');
    msg_box.pushLine('  states;group            Display the events history of a group');
    msg_box.pushLine('  invite;group;dest       Invite a user to a group');
    msg_box.pushLine('  admin;group;dest        [Admin] Give admin rights to a group member');
    msg_box.pushLine('  kick;group;dest;reason  [Admin] Kick a member from a group');
    msg_box.pushLine('  ban;group;dest;reason   [Admin] Ban a user from a group');
    msg_box.pushLine('  unban;group;dest        [Admin] Lift the ban of a user');
    msg_box.pushLine('  q;                      Quit');
    msg_box.pushLine('  help                    Display help');
    msg_box.pushLine('');
    screen.render();
}

function send(message) {
    client.write(encode(channel ? channel.seal(message) : message));
}

client.connect(port, host, function() {
    msg_box.pushLine('{green-fg}Connected{/green-fg}');
    screen.render();
    client.write(encode(clientKeyMessage(handshake)));
});

client.on('data', createParser(
    function(received) {
        let message = received;
        if (!channel) {
            try {
                const peer = readKeyMessage(received, 'server-key', 'serverNonce');
                channel = createChannel(deriveKeys(handshake, peer.publicKey, handshake.nonce, peer.nonce));
            } catch (err) {
                msg_box.pushLine('{red-fg}Secure channel could not be established{/red-fg}');
                screen.render();
                setTimeout(() => process.exit(1), 1500);
                return;
            }
            send(wantsRegister ? clientRegister(name, password) : clientAuth(name, password));
            return;
        }
        try {
            message = channel.open(received);
        } catch (err) {
            msg_box.pushLine('{red-fg}Invalid secure message, closing connection{/red-fg}');
            screen.render();
            client.destroy();
            return;
        }
        if (message.msg) {
            const cleanMsg = message.msg.replace(/\r?\n/g, '\n');
            const lines = cleanMsg.split('\n');
            if (message.action === SERVER_ACTIONS.SEND) {
                lines.forEach(line => {msg_box.pushLine(`{cyan-fg}[Private]\n${message.sender} -> ${message.dest} : ${line}{/cyan-fg}`);});
            }
            else if (message.action === SERVER_ACTIONS.BROADCAST) {
                lines.forEach(line => {msg_box.pushLine(`{yellow-fg}[Broadcast]\n${message.sender} : ${line}{/yellow-fg}`);});
            }
            else if (message.action === SERVER_ACTIONS.GBROADCAST) {
                lines.forEach(line => {msg_box.pushLine(`{blue-fg}[${message.group}]\n${message.sender} : ${line}{/blue-fg}`);});
            }
            else {
                lines.forEach(line => {msg_box.pushLine(line);});
            }
            msg_box.setScrollPerc(100);
        }
        if (message.action === SERVER_ACTIONS.AUTH_RESULT) {
            if (wantsRegister && message.ok) {
                msg_box.pushLine('{green-fg}Account created. Restart without --register to log in.{/green-fg}');
                screen.render();
                setTimeout(() => process.exit(0), 1500);
            }
            else if (message.ok) {
                send(clientHello(name));
            }
            else if (!message.ok) {
                msg_box.pushLine(`{red-fg}Authentication failed (${message.code}){/red-fg}`);
                screen.render();
                setTimeout(() => process.exit(1), 1500);
            }
        }
        if (message.action === SERVER_ACTIONS.HELLO) {
            msg_box.pushLine(`Welcome ${message.sender}`);
        }
        if (message.action === SERVER_ACTIONS.USER_CONNECTED) {
            msg_box.pushLine(`{green-fg}>>> ${message.sender} has joined the chat.{/green-fg}`);
        }
        if (message.action === SERVER_ACTIONS.QUIT) {
            msg_box.pushLine(`Farewell ${message.sender}`);
            process.exit(0);
        }
        if (message.action === SERVER_ACTIONS.USER_DISCONNECTED) {
            msg_box.pushLine(`{red-fg}<<< ${message.sender} has left the chat.{/red-fg}`);
        }
        if (message.action === SERVER_ACTIONS.LIST_CLIENTS) {
            if (message.cmd) {
                msg_box.pushLine('Connected users : ' + message.clients.join(', '));
            }
            global_users_box.setContent('{bold}Global Users :{/bold}\n' + message.clients.join('\n'));
        }
        if (message.action === SERVER_ACTIONS.HISTORY) {
            msg_box.pushLine('{magenta-fg}--- Your history ---{/magenta-fg}');
            if (message.history.length === 0) {
                msg_box.pushLine('(empty)');
            }
            message.history.forEach(h => {
                msg_box.pushLine(`{magenta-fg}${h.created_at} [${h.kind}] ${h.body}{/magenta-fg}`);
            });
            msg_box.setScrollPerc(100);
        }
        if (message.action === SERVER_ACTIONS.GCREATE) {
            msg_box.pushLine(`Group ${message.group} was created.`);
        }
        if (message.action === SERVER_ACTIONS.GLIST) {
            msg_box.pushLine('Active groups : ' + message.groups.join(', '));
        }
        if (message.action === SERVER_ACTIONS.GJOIN) {
            msg_box.pushLine(`{green-fg}>>> ${message.sender} has joined group ${message.group}.{/green-fg}`);
        }
        if (message.action === SERVER_ACTIONS.GLEAVE) {
            msg_box.pushLine(`{red-fg}<<< ${message.sender} has left the group ${message.group}.{/red-fg}`);
        }
        if (message.action === SERVER_ACTIONS.GMEMBERS) {
            currentGroup = message.group || null;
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
        if (message.action === SERVER_ACTIONS.GMSGS) {
            msg_box.pushLine(`{blue-fg}--- Messages of [${message.group}] ---{/blue-fg}`);
            if (message.messages.length === 0) {
                msg_box.pushLine('(no messages)');
            }
            message.messages.forEach(m => {
                msg_box.pushLine(`{blue-fg}${new Date(m.date).toLocaleTimeString()} ${m.sender} : ${m.msg}{/blue-fg}`);
            });
            msg_box.setScrollPerc(100);
        }
        if (message.action === SERVER_ACTIONS.GSTATES) {
            msg_box.pushLine(`{magenta-fg}--- Events of [${message.group}] ---{/magenta-fg}`);
            message.states.forEach(s => {
                msg_box.pushLine(`{magenta-fg}${new Date(s.date).toLocaleTimeString()} ${describeState(s)}{/magenta-fg}`);
            });
            msg_box.setScrollPerc(100);
        }
        if (message.action === SERVER_ACTIONS.GINVITE) {
            if (message.dest === name) {
                msg_box.pushLine(`{green-fg}>>> ${message.sender} invited you to group ${message.group}. Use j;${message.group} to join.{/green-fg}`);
            }
            else {
                msg_box.pushLine(`{green-fg}>>> You invited ${message.dest} to group ${message.group}.{/green-fg}`);
            }
        }
        if (message.action === SERVER_ACTIONS.GKICK) {
            const why = message.reason ? ` (${message.reason})` : '';
            if (message.dest === name) {
                msg_box.pushLine(`{red-fg}<<< You were kicked from group ${message.group} by ${message.sender}${why}.{/red-fg}`);
                if (currentGroup === message.group) {
                    currentGroup = null;
                    group_users_box.setContent('{bold}Group Members :{/bold}\n(No active group)');
                }
            }
            else {
                msg_box.pushLine(`{red-fg}<<< ${message.dest} was kicked from group ${message.group} by ${message.sender}${why}.{/red-fg}`);
            }
        }
        if (message.action === SERVER_ACTIONS.GBAN) {
            const why = message.reason ? ` (${message.reason})` : '';
            if (message.dest === name) {
                msg_box.pushLine(`{red-fg}<<< You were banned from group ${message.group} by ${message.sender}${why}.{/red-fg}`);
                if (currentGroup === message.group) {
                    currentGroup = null;
                    group_users_box.setContent('{bold}Group Members :{/bold}\n(No active group)');
                }
            }
            else {
                msg_box.pushLine(`{red-fg}<<< ${message.dest} was banned from group ${message.group} by ${message.sender}${why}.{/red-fg}`);
            }
        }
        if (message.action === SERVER_ACTIONS.GUNBAN) {
            if (message.dest === name) {
                msg_box.pushLine(`{green-fg}>>> You were unbanned from group ${message.group} by ${message.sender}.{/green-fg}`);
            }
            else {
                msg_box.pushLine(`{green-fg}>>> ${message.dest} was unbanned from group ${message.group} by ${message.sender}.{/green-fg}`);
            }
        }
        if (message.action === SERVER_ACTIONS.GADMIN) {
            msg_box.pushLine(`{green-fg}>>> ${message.sender} has added ${message.dest} to the admin members.{/green-fg}`);
        }
        logaction(message.action);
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
        case 'history':
            if (content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : history;');
                break;
            }
            message = clientHistory(name);
            break;
        case 's' : 
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : s;dest;message');
                break; 
            }
            message = clientSend(name, content[1], content[2]);
            break; 
        case 'b':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : b;message');
                break;
            }
            message = clientBroadcast(name, content[1]);
            break;
        case 'ls' : 
            if (content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : ls;');
                break;
            }
            message = clientListClients(name, true);
            break;
        case 'q':
            if (content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : q;');
                break;
            }
            message = clientQuit(name);
            break;
        case 'cg':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : cg;group');
                break;
            }
            message = clientCreateGroup(name, content[1]);
            break;
        case 'groups':
            if(content.length !== 2 || content[1] !== '') {
                msg_box.pushLine('Syntax : groups;');
                break;
            }
            message = clientListGroups(name, true);
            break;
        case 'j':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : j;group');
                break;
            }
            message = clientJoinGroup(name, content[1]);
            break;
        case 'leave':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : leave;group');
                break;
            }
            message = clientLeaveGroup(name, content[1]);
            break;
        case 'members':
            if(content.length !== 2) {
                msg_box.pushLine('Syntax : members;group');
                break;
            }
            message = clientMembersGroup(name, content[1], true);
            break;
        case 'bg':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : bg;group;msg');
                break;
            }
            message = clientBroadcastGroup(name, content[1], content[2])
            break;
        case 'messages':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : messages;group');
                break;
            }
            message = clientMessagesGroup(name, content[1]);
            break;
        case 'states':
            if (content.length !== 2) {
                msg_box.pushLine('Syntax : states;group');
                break;
            }
            message = clientStatesGroup(name, content[1]);
            break;
        case 'invite':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : invite;group;dest');
                break;
            }
            message = clientInviteGroup(name, content[1], content[2]);
            break;
        case 'kick':
            if (content.length < 4) {
                msg_box.pushLine('Syntax : kick;group;dest;reason');
                break;
            }
            message = clientKickGroup(name, content[1], content[2], content.slice(3).join(';'));
            break;
        case 'ban':
            if (content.length < 4) {
                msg_box.pushLine('Syntax : ban;group;dest;reason');
                break;
            }
            message = clientBanGroup(name, content[1], content[2], content.slice(3).join(';'));
            break;
        case 'unban':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : unban;group;dest');
                break;
            }
            message = clientUnbanGroup(name, content[1], content[2]);
            break;
        case 'admin':
            if (content.length !== 3) {
                msg_box.pushLine('Syntax : admin;group;member');
                break;
            }
            message = clientAdminGroup(name, content[1], content[2]);
            break;
        default:
            msg_box.pushLine('Command does not exist');
            break; 
    }
    
    if (message && !channel) {
        msg_box.pushLine('Secure channel not ready yet');
    }
    else if (message) {
        send(message);
    }

    type_box.clearValue();
    type_box.focus();
    screen.render();
});