const blessed = require('blessed');

const screen = blessed.screen({
    smartCSR: true,
    mouse: true,
    title: 'Chat Terminal TWeb', 
    ignoreLocked: ['C-c']
});

screen.key(['escape', 'C-c'], function(ch, key) {
    return process.exit(0);
});

const msg_box = blessed.log({
    top: 'top',
    left: 'left',
    width: '75%',
    height: '85%',
    content: 'Messages :\n',
    tags: true,
    scrollable: true,
    alwaysScroll: true,
    wrap: true,
    mouse: true,
    scrollbar: {ch: ' ', style: {bg: 'white'}},
    vi: true,
    style: {fg: 'white', bg: 'black', border: {fg: '#f0f0f0'}},
    border: {type: 'line'}
});

const global_users_box = blessed.box({
    top: 'top',
    right: 0,
    width: '25%',
    height: '42.5%',
    content: '{bold}Global Users :{/bold}\n',
    tags: true,
    border: {type: 'line'},
    style: {fg: 'white', bg: '#2d051a', border: {fg: '#751047'}}
});

const group_users_box = blessed.box({
    top: '42.5%',
    right: 0,
    width: '25%',
    height: '42.5%',
    content: '{bold}Group Members :{/bold}\n(No active group)',
    tags: true,
    border: {type: 'line'},
    style: {fg: 'white', bg: '#1a052d', border: {fg: '#471075'}}
});

const type_box = blessed.textbox({
    bottom: 0,
    left: 'left',
    width: '100%',
    height: '15%',
    inputOnSubmit: true,
    keys: true,
    mouse: true,
    input: true,
    inputOnFocus: true,
    tags: true,
    border: {type: 'line',},
    style: {fg: 'white', bg: '#8D1656', border: {fg: '#ED8EC1'}}
});

screen.append(msg_box);
screen.append(global_users_box);
screen.append(group_users_box);
screen.append(type_box);

type_box.focus();
screen.render();

module.exports = {screen, msg_box, global_users_box, group_users_box, type_box};