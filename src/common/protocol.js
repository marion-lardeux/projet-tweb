const {StringDecoder} = require('node:string_decoder');
const MAX_LINE_LENGTH = 128 * 1024;

function encode(message) {
    return JSON.stringify(message) + '\n';
}

function createParser(onMessage, onError, maxLength = MAX_LINE_LENGTH) {
    const decoder = new StringDecoder('utf8');
    let buffer = '';
    let discarding = false;
    return function(data) {
        buffer += decoder.write(data);
        let separatorIndex;
        while ((separatorIndex = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, separatorIndex);
            buffer = buffer.slice(separatorIndex + 1);
            if (discarding) {
                discarding = false;
                continue;
            }
            if (line.length > maxLength) {
                onError(new Error('message-too-large'));
                continue;
            }
            if (line.trim() === '') {
                continue;
            }
            try {
                const message = JSON.parse(line);
                onMessage(message);
            } catch (error) {
                onError(error);
            }
        }
        if (discarding) {
            buffer = '';
        } else if (buffer.length > maxLength) {
            buffer = '';
            discarding = true;
            onError(new Error('message-too-large'));
        }
    };
}


module.exports = {
    encode,
    createParser
};