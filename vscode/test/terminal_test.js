'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');

const repo = { name: 'repo', uri: { fsPath: '/repo' } };
let command = 'activate-test-venv';
let terminal_factory;
let terminals;
let active_terminal;
let integration_listeners;
let close_listeners;
let integration_api;
const vscode = {
    TerminalLocation: { Panel: 'panel' },
    ThemeColor: class { constructor(value) { this.value = value; } },
    ThemeIcon: class { constructor(value) { this.value = value; } },
    workspace: { getConfiguration: () => ({ get: () => null }) },
    window: {},
    env: { shell: '/bin/sh', clipboard: { writeText: async () => {} } },
    commands: { executeCommand: async () => {} },
};
const workspace_mock = {
    folders: () => [],
    make_repo_colors: () => ({ color: () => ({ hex: '#123456', theme: 'terminal.ansiBlue' }) }),
    make_workspace_adapter: () => ({}),
};
const original_load = Module._load;
Module._load = function (request, parent, is_main) {
    if (request === 'vscode') return vscode;
    if (request === './workspace' && parent?.filename.endsWith('/src/chat_view.js')) return workspace_mock;
    if (request === './venv' && parent?.filename.endsWith('/src/chat_view.js')) return { venv_command: () => command };
    return original_load.call(this, request, parent, is_main);
};
const { ChatView } = require('../src/chat_view');
Module._load = original_load;

function make_terminal(name = 'terminal') {
    return {
        name,
        exitStatus: undefined,
        sent: [],
        executed: [],
        shown: 0,
        sendText(...args) { this.sent.push(args); },
        show() { this.shown++; },
        shellIntegration: undefined,
    };
}

function reset_window() {
    terminals = [];
    active_terminal = undefined;
    integration_listeners = [];
    close_listeners = [];
    terminal_factory = options => {
        const terminal = make_terminal(options.name);
        terminal.options = options;
        terminals.push(terminal);
        return terminal;
    };
    integration_api = false;
    vscode.window = {
        get terminals() { return terminals; },
        get activeTerminal() { return active_terminal; },
        createTerminal: options => terminal_factory(options),
    };
    if (integration_api) vscode.window.onDidChangeTerminalShellIntegration = listener => {
        const record = { listener, disposed: false };
        integration_listeners.push(record);
        return { dispose() { record.disposed = true; } };
    };
}

function configure_integration_api(enabled) {
    if (!enabled) {
        delete vscode.window.onDidChangeTerminalShellIntegration;
        delete vscode.window.onDidCloseTerminal;
        return;
    }
    vscode.window.onDidChangeTerminalShellIntegration = listener => {
        const record = { listener, disposed: false };
        integration_listeners.push(record);
        return { dispose() { record.disposed = true; } };
    };
    vscode.window.onDidCloseTerminal = listener => {
        const record = { listener, disposed: false };
        close_listeners.push(record);
        return { dispose() { record.disposed = true; } };
    };
}

function make_chat(ready_ms) {
    return new ChatView({ subscriptions: [], workspaceState: { get: () => undefined }, globalState: { get: () => undefined } }, {}, {}, {
        repo,
        terminal_ready_ms: ready_ms,
        colors: { color: () => ({ theme: 'terminal.ansiBlue' }) },
    });
}

function fire(records, value) {
    for (const record of records) if (!record.disposed) record.listener(value);
}

async function main() {
    reset_window();
    configure_integration_api(false);
    let chat = make_chat();
    let terminal = await chat._terminal();
    assert.equal(terminal.options.location, vscode.TerminalLocation.Panel);
    assert.deepEqual(terminal.sent, [[command, true]]);

    reset_window();
    configure_integration_api(false);
    active_terminal = make_terminal('active');
    chat = make_chat();
    terminal = await chat._terminal();
    assert.equal(terminal.options.location.parentTerminal, active_terminal);

    reset_window();
    configure_integration_api(false);
    const ended_terminal = make_terminal('ended');
    ended_terminal.exitStatus = { code: 0 };
    const last_live_terminal = make_terminal('last live');
    terminals.push(ended_terminal, last_live_terminal);
    chat = make_chat();
    terminal = await chat._terminal();
    assert.equal(terminal.options.location.parentTerminal, last_live_terminal);

    reset_window();
    configure_integration_api(true);
    chat = make_chat(200);
    const integration_promise = chat._terminal();
    terminal = terminals[0];
    setTimeout(() => {
        terminal.shellIntegration = { executeCommand(value) { terminal.executed.push(value); } };
        fire(integration_listeners, { terminal, shellIntegration: terminal.shellIntegration });
    }, 50);
    assert.equal(await integration_promise, terminal);
    assert.deepEqual(terminal.executed, [command]);
    assert.deepEqual(terminal.sent, []);

    reset_window();
    configure_integration_api(true);
    chat = make_chat(100);
    terminal = await chat._terminal();
    assert.deepEqual(terminal.sent, [[command, true]]);
    assert.ok(integration_listeners.every(record => record.disposed));
    assert.ok(close_listeners.every(record => record.disposed));

    reset_window();
    configure_integration_api(true);
    chat = make_chat(200);
    const close_promise = chat._terminal();
    terminal = terminals[0];
    fire(close_listeners, terminal);
    assert.equal(await close_promise, terminal);
    assert.deepEqual(terminal.sent, []);
    assert.deepEqual(terminal.executed, []);
    assert.ok(integration_listeners.every(record => record.disposed));

    reset_window();
    configure_integration_api(true);
    terminal = make_terminal('monarch: repo');
    terminals.push(terminal);
    chat = make_chat();
    assert.equal(await chat._terminal(), terminal);
    assert.equal(terminals.length, 1);
    assert.deepEqual(terminal.sent, []);

    reset_window();
    configure_integration_api(true);
    command = null;
    chat = make_chat(200);
    terminal = await chat._terminal();
    assert.deepEqual(terminal.sent, []);
    assert.equal(integration_listeners.length, 0);
    command = 'activate-test-venv';
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
