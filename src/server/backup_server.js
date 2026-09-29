// Fragment pédagogique : ne pas exposer sur Internet.
var net = require('net');
var users = {};

var server = net.createServer((socket) => {
    console.log('CONNECTED from ' + socket.remoteAddress + ':' + socket.remotePort);
    socket.on('data', function(data) {
        const msg = JSON.parse(data);
        console.log('DATA received from ' + socket.remoteAddress + ':' + data);

        switch (msg.action) {
            case 'client-hello':
                if(!msg.sender) {
                    socket.end(JSON.stringify({action: 'error', msg: "Name is required"}));
                    return;
                }
                else if(users[msg.sender]) {
                    if(socket !== users[msg.sender]) {
                        socket.end(JSON.stringify({action: 'error', msg: "Name already in use"}));
                    }
                    return;
                }
                else {
                    users[msg.sender] = socket;
                    socket.name = msg.sender;
                    socket.write(JSON.stringify({
                        sender: msg.sender,
                        action: 'server-hello',
                        msg: `Hello ${msg.sender} !`
                    }));
                    for(const name in users){
                        if(name !== msg.sender) {
                            users[name].write(JSON.stringify({
                                sender: msg.sender,
                                action: 'server-broadcast',
                                msg: `${msg.sender} has connected !`
                            }))
                        }
                    }
                }
                break;

            case 'client-send':
                if(users[msg.sender]) {
                    users[msg.dest].write(JSON.stringify({
                        sender: msg.sender,
                        action: 'server-send',
                        msg: `${msg.sender} sent : ${msg.msg}`
                    }))
                }
                else {
                    socket.write(JSON.stringify({action: 'error', msg: "User not initialized"}))
                }
                break;

            case 'client-broadcast':
                if(users[msg.sender]) {
                    for(const name in users){
                        if(name !== msg.sender) {
                            users[name].write(JSON.stringify({
                                sender: msg.sender,
                                action: 'server-broadcast',
                                msg: `${msg.sender} sent to everyone : ${msg.msg}`
                            }))
                        }
                    }
                }
                break;

            case 'client-list-clients':
                if(users[msg.sender]) {
                    var list = "Connected users :";
                    for(const name in users){
                        list += "\n" + name;
                        console.log(list);
                    }
                    socket.write(JSON.stringify({
                        sender: msg.sender,
                        action: 'server-list-clients',
                        msg: list
                    }))
        }
                break;

            case 'client-quit':
                if(users[msg.sender]) {
                    socket.end(JSON.stringify({action: 'server-quit', msg: "Goodbye " + socket.name + " !"}))
                    delete users[msg.sender];
                    for(const name in users){
                        users[name].write(JSON.stringify({
                            sender: msg.sender,
                            action: 'server-broadcast',
                            msg: `${msg.sender} has disconnected !`
                        }))
                    }
                }
                break;

            default:
                if(!users[msg.sender]) {
                    socket.end(JSON.stringify({action: 'error', msg: "User not initialized"}));
                    return;
                }
                
        }
    });
    socket.on('close', function() {
        delete users[socket.name];
    });
}).listen(process.env.PORT, process.env.IP);
