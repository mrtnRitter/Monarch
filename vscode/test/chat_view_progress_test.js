'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const files = new Map();
const renames = [];
let never_read = false;
const as_uri = fsPath => ({ fsPath, toString: () => fsPath });
const fs = {
    async stat(uri) {
        if (!files.has(uri.fsPath)) throw Object.assign(new Error('not found'), { code: 'ENOENT' });
        return { type: 1 };
    },
    async createDirectory() {},
    async rename(from, to, options = {}) {
        renames.push({ from: from.fsPath, to: to.fsPath, options });
        if (files.has(to.fsPath) && !options.overwrite) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
        files.set(to.fsPath, files.get(from.fsPath));
        files.delete(from.fsPath);
    },
    async readFile(uri) {
        if (never_read) return new Promise(() => {});
        if (!files.has(uri.fsPath)) throw Object.assign(new Error('not found'), { code: 'ENOENT' });
        return new TextEncoder().encode(files.get(uri.fsPath));
    },
};
const vscode = {
    workspace: {
        fs,
        getConfiguration: () => ({ get: () => null }),
    },
    Uri: { file: as_uri, joinPath: (base, ...parts) => as_uri(path.join(base.fsPath, ...parts)) },
    window: {},
};
const workspace_mock = {
    folders: () => [],
    make_repo_colors: () => ({ color: () => ({ hex: '#123456', theme: 'terminal.ansiBlue' }) }),
    make_workspace_adapter: () => ({}),
};
const events = [];
class FakeSession {
    constructor({ ui, agent }) {
        this.ui = ui;
        this.agent = agent;
        this.busy = false;
        this.load_state_count = 0;
        this.state = { thread_id: null, staged: {}, co_agents: {}, job_open: false };
    }
    status() { return { busy: this.busy }; }
    progress_source() {
        return {
            job_open: this.state.job_open,
            co_agents: Object.entries(this.state.co_agents).map(([id, item]) => ({ id, ...item })),
        };
    }
    async stop(reason) { events.push(`session.stop:${reason}`); this.busy = false; this.ui.status(this.status()); }
    async send(...args) { this.send_args = args; this.busy = true; this.ui.status(this.status()); }
    new_chat() { this.state.thread_id = null; events.push('session.new_chat'); }
    load_state(state) { this.load_state_count++; this.state = { ...state, staged: state.staged || {}, co_agents: state.co_agents || {} }; }
}
const original_load = Module._load;
Module._load = function (request, parent, is_main) {
    if (request === 'vscode') return vscode;
    if (request === './workspace' && parent?.filename.endsWith('/src/chat_view.js')) return workspace_mock;
    if (request === './session' && parent?.filename.endsWith('/src/chat_view.js')) return { ChatSession: FakeSession, Notice: class Notice extends Error {} };
    return original_load.call(this, request, parent, is_main);
};
const { ChatView } = require('../src/chat_view');
Module._load = original_load;

const root = as_uri('/repo');
const tasks_path = '/repo/.agent/tasks.md';
const legacy_path = '/repo/.monarch/tasks.md';
const task_text = count => [
    '| ID | Paket | Dateien | Abhängig von | Modus | Review | Status |',
    '|---|---|---|---|---|---|---|',
    ...Array.from({ length: count }, (_, index) => `| T${index + 1} | Package ${index + 1} | file.js | – | direct | B | offen |`),
].join('\n');

function make_context() {
    return {
        subscriptions: [],
        globalState: {
            get: () => undefined,
            update: async () => undefined,
        },
        workspaceState: { get: key => key === 'monarch.agent' ? 'a1' : undefined, update: async () => undefined },
    };
}

function make_chat(options = {}) {
    const chat = new ChatView(make_context(), { cancel: async () => {} }, { is_logged_in: async () => false }, {
        agent_id: 'a1',
        repo: { name: 'repo', uri: root },
        ...options,
    });
    chat.agent_list = [{ agentId: 'a1', name: 'Agent', labels: {} }];
    chat.sent = [];
    chat._schedule_sync = () => {};
    chat.attach({
        webview: { postMessage: message => chat.sent.push(message), onDidReceiveMessage: () => ({ dispose() {} }) },
        visible: true,
        onDidChangeVisibility: () => ({ dispose() {} }),
    });
    return chat;
}

function prepare_progress(chat, count = 3) {
    files.clear();
    renames.length = 0;
    files.set(tasks_path, task_text(count));
    const session = chat._session();
    session.state = {
        thread_id: 'thread-1', staged: {}, job_open: true,
        co_agents: { co1: { task: 'T1', role: 'worker', state: 'working', started_at: 1, first_started_at: 1, ended_at: null, answered: false } },
    };
    return session;
}

function wait(ms = 360) { return new Promise(resolve => setTimeout(resolve, ms)); }

async function main() {
    const migration_chat = make_chat();
    const migration_session = prepare_progress(migration_chat);
    files.delete(tasks_path);
    files.set(legacy_path, task_text(3));
    const models = [];
    migration_chat.options.on_progress = (port, model) => models.push(model);
    migration_session.ui.status({ busy: false });
    migration_session.ui.status({ busy: false });
    migration_chat.refresh_progress();
    await wait();
    assert.deepEqual(renames.map(item => [item.from, item.to]), [[legacy_path, tasks_path]]);
    assert.equal(files.get(tasks_path), task_text(3));
    const progress_messages = migration_chat.sent.filter(message => message.type === 'progress');
    assert.equal(models.length, 1);
    assert.equal(models[0].mode, 'release');
    assert.equal(progress_messages.length, 1);
    assert.equal(progress_messages[0].model.mode, 'release');

    const both_chat = make_chat();
    prepare_progress(both_chat);
    files.set(legacy_path, task_text(3));
    both_chat.refresh_progress();
    await wait();
    assert.equal(renames.length, 0, 'migration must not overwrite an existing task list');

    const short_chat = make_chat();
    prepare_progress(short_chat, 2);
    const short_session = short_chat._session();
    short_session.ui.status({ busy: false });
    short_chat.refresh_progress();
    await wait();
    const short_progress = short_chat.sent.filter(message => message.type === 'progress');
    assert.equal(short_progress.length, 1);
    assert.equal(short_progress[0].model, null);

    const busy_calls = [];
    const busy_chat = make_chat({ on_busy: port => busy_calls.push(['busy', port]), on_idle: port => busy_calls.push(['idle', port]) });
    const busy_port = busy_chat.bigrun_port();
    assert.equal(busy_chat.bigrun_port(), busy_port);
    const busy_session = busy_chat._session();
    busy_session.state = {
        thread_id: 'live-thread', staged: { one: {}, two: {} }, job_open: true,
        co_agents: { working: { state: 'working' }, waiting: { state: 'waiting' }, done: { state: 'idle' } },
    };
    busy_session.ui.status({ busy: false });
    busy_session.ui.status({ busy: true });
    busy_session.ui.status({ busy: true });
    busy_session.ui.status({ busy: false });
    busy_session.ui.status({ busy: false });
    assert.deepEqual(busy_calls.map(([name]) => name), ['busy', 'idle']);
    assert.ok(busy_calls.every(([, port]) => port === busy_port));
    assert.equal(busy_port.repo.name, 'repo');
    assert.equal(busy_port.repo.path, '/repo');
    assert.equal(busy_port.agent_id, 'a1');
    assert.equal(busy_port.thread_id(), 'live-thread');
    assert.equal(busy_port.staged_count(), 2);
    assert.equal(busy_port.co_agents_active(), 2);
    assert.equal(busy_port.busy(), false);
    busy_session.busy = true;
    assert.equal(busy_port.busy(), true);
    busy_session.busy = false;
    busy_chat.repo = { name: 'changed repo', uri: as_uri('/changed') };
    assert.equal(busy_port.repo.name, 'changed repo');
    assert.equal(busy_port.repo.path, '/changed');

    events.length = 0;
    const stop_chat = make_chat({ on_manual_stop: () => events.push('manual') });
    const stop_session = stop_chat._session();
    await stop_chat.stop();
    assert.deepEqual(events.slice(0, 2), ['manual', 'session.stop:manual']);
    assert.equal(stop_session.busy, false);

    const saved_stop_chat = make_chat();
    saved_stop_chat.context.globalState.get = key => key === 'monarch.chats.a1' ? [{
        thread_id: 'saved-thread', state: { thread_id: 'saved-thread', staged: {}, co_agents: {} },
    }] : undefined;
    const saved_stop_session = saved_stop_chat._session();
    let saved_agent_loads = 0;
    saved_stop_chat.agent_list = null;
    saved_stop_chat._load_agents = async () => { saved_agent_loads++; saved_stop_chat.agent_list = [{ agentId: 'a1', name: 'Agent', labels: {} }]; };
    await saved_stop_chat.bigrun_port().stop_thread('saved-thread');
    assert.equal(saved_agent_loads, 1);
    assert.equal(saved_stop_session.state.thread_id, 'saved-thread');
    assert.ok(events.includes('session.stop:big run resume'));
    const cancel_calls = [];
    saved_stop_chat.client.cancel = async thread_id => { cancel_calls.push(thread_id); throw new Error('cancel failed'); };
    await saved_stop_chat.bigrun_port().stop_thread('unknown-thread');
    assert.deepEqual(cancel_calls, ['unknown-thread']);
    const cancel_abort = new AbortController();
    saved_stop_chat.client.cancel = async thread_id => {
        cancel_calls.push(thread_id);
        cancel_abort.abort();
        throw new Error('cancel failed');
    };
    await assert.rejects(saved_stop_chat.bigrun_port().stop_thread('another-unknown-thread', { signal: cancel_abort.signal }), /aborted/);
    assert.deepEqual(cancel_calls, ['unknown-thread', 'another-unknown-thread']);
    const pre_aborted_stop = new AbortController();
    pre_aborted_stop.abort();
    await assert.rejects(saved_stop_chat.bigrun_port().stop_thread('saved-thread', { signal: pre_aborted_stop.signal }), /aborted/);
    assert.equal(saved_agent_loads, 3, 'an already-aborted stop must not load agents');
    const stop_aborted_during_load = new AbortController();
    saved_stop_chat._load_agents = async () => { saved_agent_loads++; stop_aborted_during_load.abort(); };
    await assert.rejects(saved_stop_chat.bigrun_port().stop_thread('saved-thread', { signal: stop_aborted_during_load.signal }), /aborted/);
    assert.equal(saved_agent_loads, 4);
    assert.equal(saved_stop_session.state.thread_id, 'saved-thread', 'abort during agent loading must not load the saved thread');
    saved_stop_chat._load_agents = async () => { saved_agent_loads++; };
    saved_stop_session.busy = true;
    const load_state_count = saved_stop_session.load_state_count;
    await assert.rejects(saved_stop_chat.bigrun_port().stop_thread('saved-thread'), /Der Agent arbeitet noch/);
    assert.equal(saved_stop_session.state.thread_id, 'saved-thread', 'busy session state must not be replaced');
    assert.equal(saved_stop_session.load_state_count, load_state_count, 'busy session must not load another state');
    saved_stop_session.busy = false;

    const bigrun_chat = make_chat({ on_bigrun_command: async () => ({
        ok: true,
        line: 'bigrun: proposed 2 releases (0.29.0 – 0.30.0)',
        card: { count: 2, first: '0.29.0', last: '0.30.0' },
    }) });
    const bigrun_session = bigrun_chat._session();
    const command_result = await bigrun_session.ui.bigrun({ signal: new AbortController().signal });
    assert.deepEqual(command_result, { ok: true, line: 'bigrun: proposed 2 releases (0.29.0 – 0.30.0)' });
    assert.equal(bigrun_chat.sent.filter(message => message.type === 'message' && message.item.role === 'bigrun').length, 1);
    const delayed_abort = new AbortController();
    const delayed_card_chat = make_chat({ on_bigrun_command: async () => {
        delayed_abort.abort();
        return { ok: true, line: 'bigrun: proposed', card: { count: 1, first: '0.29.0', last: '0.29.0' } };
    } });
    await delayed_card_chat._session().ui.bigrun({ signal: delayed_abort.signal });
    assert.equal(delayed_card_chat.sent.filter(message => message.type === 'message' && message.item.role === 'bigrun').length, 0);


    const begin_chat = make_chat();
    const begin_port = begin_chat.bigrun_port();
    let new_chat_count = 0;
    let sent_text = null;
    let finish_send;
    let stop_count = 0;
    begin_chat.new_chat = async () => { new_chat_count++; begin_chat._session().state.thread_id = `thread-${new_chat_count}`; };
    begin_chat._send = text => { sent_text = text; begin_chat._session().busy = true; return new Promise(resolve => { finish_send = resolve; }); };
    const cancelled = new AbortController();
    cancelled.abort();
    await assert.rejects(begin_port.begin('ignored', { signal: cancelled.signal }), /aborted/);
    assert.equal(new_chat_count, 0);
    const aborted_after_new_chat = new AbortController();
    begin_chat.new_chat = async () => { new_chat_count++; aborted_after_new_chat.abort(); };
    await assert.rejects(begin_port.begin('not sent', { signal: aborted_after_new_chat.signal }), /aborted/);
    assert.equal(sent_text, null);
    begin_chat.new_chat = async () => { new_chat_count++; begin_chat._session().state.thread_id = `thread-${new_chat_count}`; };
    const begin_session = begin_chat._session();
    begin_session.busy = true;
    const chats_before_busy_begin = new_chat_count;
    await assert.rejects(begin_port.begin('must not create a chat'), /Der Agent arbeitet noch/);
    assert.equal(new_chat_count, chats_before_busy_begin);
    begin_session.busy = false;
    begin_session.stop = async reason => { stop_count++; events.push(`session.stop:${reason}`); begin_session.busy = false; };
    const controller = new AbortController();
    await begin_port.begin('exact text', { signal: controller.signal });
    assert.equal(new_chat_count, 2);
    assert.equal(sent_text, 'exact text');
    controller.abort();
    await Promise.resolve();
    assert.equal(stop_count, 1);
    assert.ok(events.includes('session.stop:big run'));
    finish_send();
    await wait(0);

    let start_count = 0;
    const deferred_context_chat = make_chat();
    const deferred_session = deferred_context_chat._session();
    let resolve_context;
    let context_started;
    const waiting_for_context = new Promise(resolve => { context_started = resolve; });
    deferred_context_chat._context = () => {
        context_started();
        return new Promise(resolve => { resolve_context = resolve; });
    };
    const deferred_signal = new AbortController();
    await deferred_context_chat.bigrun_port().begin('cancel before send', { signal: deferred_signal.signal });
    await waiting_for_context;
    deferred_signal.abort();
    resolve_context('late repo context');
    await wait(0);
    assert.equal(deferred_session.send_args, undefined, 'abort while loading repo context must prevent session.send');
    assert.equal(deferred_session.busy, false);

    const running_chat = make_chat({ on_manual_stop: () => events.push('manual-on-abort') });
    const running_session = running_chat._session();
    let send_started;
    const running_send = new Promise(resolve => { send_started = resolve; });
    running_chat._context = async () => '';
    running_session.send = async (...args) => {
        running_session.send_args = args;
        running_session.busy = true;
        running_session.ui.status(running_session.status());
        send_started();
        await new Promise(resolve => { running_session.finish_send = resolve; });
    };
    const running_signal = new AbortController();
    await running_chat.bigrun_port().begin('abort active send', { signal: running_signal.signal });
    await running_send;
    running_signal.abort();
    await wait(0);
    assert.ok(events.includes('session.stop:big run'));
    assert.equal(events.includes('manual-on-abort'), false);
    assert.equal(running_session.busy, false);
    running_session.finish_send();

    const lazy_begin_chat = make_chat();
    lazy_begin_chat.agent_list = null;
    let lazy_loads = 0;
    lazy_begin_chat._load_agents = async () => { lazy_loads++; lazy_begin_chat.agent_list = [{ agentId: 'a1', name: 'Agent', labels: {} }]; };
    let lazy_sent = false;
    lazy_begin_chat._send = async text => { lazy_sent = text === 'lazy begin'; };
    await lazy_begin_chat.bigrun_port().begin('lazy begin');
    assert.equal(lazy_loads, 1);
    assert.equal(lazy_sent, true);

    const load_abort_chat = make_chat();
    let load_abort_new_chat = false;
    const during_load = new AbortController();
    load_abort_chat._load_agents = async () => { during_load.abort(); };
    load_abort_chat.new_chat = async () => { load_abort_new_chat = true; };
    await assert.rejects(load_abort_chat.bigrun_port().begin('do not start', { signal: during_load.signal }), /aborted/);
    assert.equal(load_abort_new_chat, false);

    const thread_progress_chat = make_chat();
    const thread_progress_session = prepare_progress(thread_progress_chat);
    thread_progress_session.state.thread_id = 'created-before-answer';
    let progress_thread = null;
    thread_progress_chat.options.on_progress = port => { progress_thread = port.thread_id(); };
    thread_progress_chat._store(thread_progress_chat._agent()).save(thread_progress_session.state);
    await wait();
    assert.equal(progress_thread, 'created-before-answer');

    const lock_chat = make_chat({ bigrun_for: () => ({ state: 'running' }) });
    const lock_session = lock_chat._session();
    await assert.rejects(lock_chat._on_message({ type: 'new_chat' }), /In diesem Chat läuft ein Großer Lauf/);
    let lock_send = false;
    lock_chat._send = async () => { lock_send = true; };
    await lock_chat.bigrun_port().begin('begin is allowed');
    assert.equal(lock_send, true, 'internal begin must bypass the webview lock');
    for (const [type, action] of [['open_chat', '_open_chat'], ['import_chat', '_import_chat']]) {
        let called = false;
        lock_chat[action] = async () => { called = true; };
        await assert.rejects(lock_chat._on_message({ type, thread_id: 'saved-thread' }), /In diesem Chat läuft ein Großer Lauf/);
        assert.equal(called, false);
    }
    await assert.rejects(lock_chat._on_message({ type: 'select_agent', id: 'a2' }), /In diesem Chat läuft ein Großer Lauf/);
    await assert.rejects(lock_chat._on_message({ type: 'select_repo', path: '/other' }), /In diesem Chat läuft ein Großer Lauf/);
    lock_session.state.thread_id = 'current-thread';
    await assert.rejects(lock_chat._on_message({ type: 'remove_chat', thread_id: 'current-thread' }), /In diesem Chat läuft ein Großer Lauf/);

    lock_chat.show_step('Großer Lauf: gestartet');
    assert.ok(lock_chat.sent.some(message => message.type === 'message' && message.item.role === 'step' && message.item.text === 'Großer Lauf: gestartet'));

    const command_buttons_chat = make_chat({ on_bigrun_start: port => { assert.equal(port, command_buttons_chat.bigrun_port()); start_count++; } });
    await command_buttons_chat._on_message({ type: 'bigrun_start' });
    assert.equal(start_count, 1);

    never_read = true;
    const slow_file_chat = make_chat();
    slow_file_chat._session();
    slow_file_chat.refresh_progress();
    await wait(320);
    let sent_while_reading = false;
    slow_file_chat.new_chat = async () => {};
    slow_file_chat._send = async () => { sent_while_reading = true; };
    await slow_file_chat.bigrun_port().begin('send despite slow task file');
    assert.equal(sent_while_reading, true);
    await slow_file_chat.stop();
    never_read = false;

    for (const chat of [migration_chat, both_chat, short_chat, busy_chat, stop_chat, saved_stop_chat, bigrun_chat, begin_chat, deferred_context_chat, running_chat, lazy_begin_chat, load_abort_chat, thread_progress_chat, lock_chat, command_buttons_chat, slow_file_chat]) chat.dispose();
}

main().then(() => console.log('chat_view_progress tests passed')).catch(error => {
    console.error(error);
    process.exitCode = 1;
});
