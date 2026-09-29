const action = require('debug')('action');
const {commands } = require("./messages");

var arr = [];
if(process.env.DEBUG) {
    arr = process.env.DEBUG.split(',');
}

var logger = function(flag) {
    return function(...args) {
        log(flag, ...args);
    }
}

var log = function(flag, ...arg) {
    if(arr.includes(flag)) {
        if(flag === 'action') {
            action(`Action : ${arg[0]}`);
        }
    }
}

const logaction = logger('action');

module.exports = { logaction };