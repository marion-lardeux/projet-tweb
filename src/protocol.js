function encode(message) {
    return JSON.stringify(message) + '\n';
}

function createParser(onMessage, onError) {
    let buffer = '';
    return function(data) {
        buffer += data.toString();
        let separatorIndex;
        while ((separatorIndex = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, separatorIndex);
            buffer = buffer.slice(separatorIndex + 1);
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
    };
}

module.exports = {
    encode,
    createParser
};