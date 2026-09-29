// Fragment pédagogique : ne pas exposer sur Internet.
var net = require('net');
var users = {};
const { serverCall, errMsg} = require("../messages");

var server = net.createServer((socket) => {
    console.log('CONNECTED from ' + socket.remoteAddress + ':' + socket.remotePort);
    socket.on('data', function(data) {
        const msg = JSON.parse(data);
        console.log('DATA received from ' + socket.remoteAddress + ':' + data);

        switch (msg.action) {
            case 'client-hello':
                if(!msg.sender) {
                    socket.end(errMsg("Name is required"));
                    return;
                }
                else if(users[msg.sender]) {
                    if(socket !== users[msg.sender]) {
                        socket.end(errMsg("Name already used"));
                        return;
                    }
                }
                else {
                    users[msg.sender] = socket;
                    socket.name = msg.sender;
                    const [msg_send, msg_broad] = serverCall(msg).split('\n');
                    socket.write(msg_send);
                    for(const name in users) {
                        if (name !== msg.sender) {
                            users[name].write(msg_broad);
                        }
                    }
                }
                break;

            case 'client-send':
                if(users[msg.sender]) {
                    users[msg.dest].write(serverCall(msg));
                }
                else {
                    socket.write(errMsg("User not initialized"));
                }
                break;

            case 'client-broadcast':
                if(users[msg.sender]) {
                    for(const name in users){
                        if(name !== msg.sender) {
                            users[name].write(serverCall(msg));
                        }
                    }
                }
                break;

            case 'client-list-clients':
                if(users[msg.sender]) {
                    socket.write(serverCall(msg, Object.keys(users).join('\n')));
                }
                break;

            case 'client-quit':
                if(users[msg.sender]) {
                    const [msg_send, msg_broad] = serverCall(msg).split('\n');
                    socket.write(msg_send);
                    socket.end();
                }
                break;

            default:
                if(!users[msg.sender]) {
                    socket.end(errMsg("User not initialized"));
                    return;
                }
                
        }
    });
    socket.on('close', function() {
        const msg = {sender: socket.name, action: 'client-quit'};
        const [msg_send, msg_broad] = serverCall(msg).split('\n');
        socket.write(msg_send);
        delete users[socket.name];
        for(const name in users){
            users[name].write(msg_broad);
        }

    });
}).listen(process.env.PORT, process.env.IP);
