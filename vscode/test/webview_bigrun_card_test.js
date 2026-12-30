'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { JSDOM } = require('jsdom');
const layout = require('../media/chat_layout');
const markdown = require('../media/markdown');
const time = require('../media/chat_time');
const scroll = require('../media/chat_scroll');

const original_load = Module._load;
Module._load = function (request, parent, is_main) {
    if (request === 'vscode') {
        return {
            Uri: {
                joinPath(base, ...parts) {
                    return { path: path.posix.join(base.path, ...parts.map(part => part.path || part)) };
                },
            },
        };
    }
    return original_load.call(this, request, parent, is_main);
};
const { chat_html } = require('../src/chat_html');
Module._load = original_load;

const webview = { cspSource: 'vscode-resource:', asWebviewUri: uri => uri.path };
const html = chat_html({ webview, extension_uri: { path: '/extension' } });
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
window.monarch_layout = layout;
window.monarch_markdown = markdown;
window.monarch_time = time;
window.monarch_scroll = scroll;
window.eval(fs.readFileSync(path.join(__dirname, '../media/chat.js'), 'utf8'));

const root = window.document.querySelector('#area_template').content.firstElementChild.cloneNode(true);
window.document.body.appendChild(root);
const posted = [];
const chat = window.monarch_chat.create({ root, chat_id: 'chat-a', post: message => posted.push(message), input_height: 84 });
const proposal = () => chat.on_message({
    type: 'message',
    item: { role: 'bigrun', count: 9, first: '0.29.0', last: '0.38.0' },
});

chat.on_message({
    type: 'message',
    item: {
        role: 'question',
        interrupt_id: 'interrupt-open',
        questions: [{ text: 'Open question', options: ['Answer'], multi: false, custom: false }],
    },
});
proposal();

const cards = [...root.querySelectorAll('.question')];
assert.equal(cards.length, 2, 'the big-run proposal is rendered as a separate question-style card');
const question_card = cards[0];
const bigrun_card = cards[1];
assert.equal(bigrun_card.querySelector('.question-text').textContent, 'Großer Lauf: 9 Releases nacheinander umsetzen (0.29.0 – 0.38.0)?');
assert.equal(bigrun_card.querySelector('.question-hint').textContent, 'Jeder Release bekommt einen eigenen Chat. Anhalten: monarch: Stop big run');
const start = [...bigrun_card.querySelectorAll('button')];
assert.deepEqual(start.map(button => button.textContent), ['Starten', 'Später']);
assert.equal(question_card.querySelector('button').disabled, false, 'the proposal does not lock an open question card');
question_card.querySelector('button').click();
assert.deepEqual({ ...posted.filter(message => message.type === 'send').at(-1) }, { type: 'send', text: 'Answer', interrupt_id: 'interrupt-open' });

start[0].click();
start[0].click();
assert.deepEqual(posted.filter(message => message.type.startsWith('bigrun_')).map(message => ({ ...message })), [{ type: 'bigrun_start' }]);
assert.equal(start[0].classList.contains('chosen'), true, 'Starten is selected after clicking');
assert.equal(start.every(button => button.disabled), true, 'both proposal buttons are disabled after a choice');

proposal();
const later = [...root.querySelectorAll('.question')].at(-1).querySelectorAll('button')[1];
later.click();
assert.deepEqual(posted.filter(message => message.type.startsWith('bigrun_')).map(message => ({ ...message })), [
    { type: 'bigrun_start' },
    { type: 'bigrun_later' },
]);

chat.dispose();
dom.window.close();
