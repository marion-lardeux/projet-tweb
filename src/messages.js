const commands = {'hello': 'client-hello', 's': 'client-send', 'b': 'client-broadcast', 'ls': 'client-list-clients', 'q': 'client-quit'};

var clientCall = function(name, cmd) {
    if(cmd === 'ls' || cmd === 'q') {
        errMsg("Command must end with a semicolon ';'");
        return;
    }
    const cmd_arr = cmd.split(';');
    var msg = {sender: name, action: commands[cmd_arr[0]]};
    if(cmd_arr[0] === 's') {
        if(cmd_arr.length !== 3) {
            errMsg("Incorrect number of arguments, 3 required");
            return;
        }
        msg.dest = cmd_arr[1];
        msg.msg = cmd_arr[2];
    }
    if(cmd_arr[0] === 'b') {
        if(cmd_arr.length !== 2) {
            errMsg("Incorrect number of arguments, 2 required");
            return;
        }
        msg.msg = cmd_arr[1];
    }
    return JSON.stringify(msg);
}

var serverCall = function(cmd, ...users) {
    var msg1 = {action: cmd.action.replace('client', 'server')};
    var msg2 = {action: cmd.action.replace('client', 'server')};
    var l = false;
    switch(msg1.action) {
        case 'server-hello':
            l = true;
            msg1.msg = `Hello ${cmd.sender} !`;
            msg2.action = 'server-broadcast';
            msg2.msg = `${cmd.sender} has connected !`;
            break;
        case 'server-send':
            msg1.msg = `${cmd.sender} sent : ${cmd.msg}`;
            break;
        case 'server-broadcast':
            msg1.msg = `${cmd.sender} sent to everyone : ${cmd.msg}`;
            break;
        case 'server-list-clients':
            msg1.msg = "Connected users :\n" + users;
            break;
        case 'server-quit':
            l = true;
            msg1.msg = `Goodbye ${cmd.sender} !`;
            msg2.action = 'server-broadcast';
            msg2.msg = `${cmd.sender} has disconnected !`;
            break;
    }
    console.log(JSON.stringify(msg1) + '\n'+ JSON.stringify(msg2));
    return l ? JSON.stringify(msg1) + '\n'+ JSON.stringify(msg2) : JSON.stringify(msg1);
}

var errMsg = function(msg) {
    return JSON.stringify({action: 'error', msg: msg});
}

module.exports = {commands, clientCall, serverCall, errMsg};