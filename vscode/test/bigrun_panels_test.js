'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const files = new Map();
const notifications = [];
const command_calls = [];
const mission_rows = rows => [
    '| Release | Thema | Voraussetzung | Review | Status |',
    '|---|---|---|---|---|',
    ...rows.map(([id, status, requires = '–']) => `| ${id} | ${id} topic | ${requires} | B | ${status} |`),
].join('\n');
const vscode = {
    Uri: {
        file: fsPath => ({ fsPath, path: fsPath, toString: () => fsPath }),
        joinPath: (uri, ...parts) => vscode.Uri.file(path.join(uri.fsPath || uri.path, ...parts)),
    },
    commands: { executeCommand: async (...args) => { command_calls.push(args); } },
    window: {
        showInformationMessage: (text, ...actions) => { notifications.push({ kind: 'info', text, actions }); return Promise.resolve(vscode.clicked_action); },
        showWarningMessage: (text, ...actions) => { notifications.push({ kind: 'warning', text, actions }); return Promise.resolve(vscode.clicked_action); },
    },
    workspace: {
        workspaceFolders: [{ uri: null }],
        getConfiguration: () => ({ get: () => undefined }),
        fs: {
            async readFile(uri) {
                const data = files.get(uri.fsPath);
                if (!data) { const error = new Error('not found'); error.code = 'ENOENT'; throw error; }
                return Buffer.from(data);
            },
            async createDirectory() {},
            async writeFile(uri, data) { files.set(uri.fsPath, Buffer.from(data).toString('utf8')); },
        },
    },
};
vscode.workspace.workspaceFolders[0].uri = vscode.Uri.file('/repo');

const repo_colors = { color: () => ({ hex: '#000' }), slot: () => 0, peek: () => null };
class FakeChatView {
    static next = 1;
    constructor(context, client, oauth, options = {}) {
        this.options = options;
        this.id = `chat-${FakeChatView.next++}`;
        this.agent_id = options.agent_id || 'agent-A';
        this.repo = options.repo || { name: 'Repo', uri: vscode.Uri.file('/repo') };
        this.busy_flag = false;
        this.staged = 0;
        this.thread = null;
        this.begin_calls = [];
        this.stop_thread_calls = [];
        this.operations = [];
        this.steps = [];
        this.cards = [];
        this.refresh_calls = 0;
        this.disposed = false;
        this.view = {
            show_step: text => this.steps.push(text),
            show_bigrun_card: card => this.cards.push(card),
            refresh_progress: () => { this.refresh_calls += 1; },
        };
        const view = this;
        this.port = {
            view: this.view,
            get repo() { return { name: view.repo.name, path: view.repo.uri.fsPath }; },
            get agent_id() { return view.agent_id; },
            thread_id: () => view.thread,
            staged_count: () => view.staged,
            co_agents_active: () => 0,
            busy: () => view.busy_flag,
            begin: async text => { view.operations.push('begin'); view.begin_calls.push(text); view.thread = `thread-${view.id}-${view.begin_calls.length}`; },
            stop_thread: async id => { view.operations.push('stop_thread'); view.stop_thread_calls.push(id); },
            reveal: () => {},
        };
    }
    bigrun_port() { return this.port; }
    show_bigrun_card(card) { this.cards.push(card); }
    attach(port) { this.attached_port = port; }
    current_repo() { return this.repo; }
    summary() { return {}; }
    notes_entry() { return null; }
    _repo_info() { return { can_change: true }; }
    refresh_progress() { this.refresh_calls += 1; }
    dispose() { this.disposed = true; }
}
const workspace_helpers = {
    make_repo_colors() { return repo_colors; },
};
const integration_workspace = {
    folders: () => [],
    list_repos: async () => [],
    find_repo: async () => null,
    make_repo_colors: () => repo_colors,
    make_workspace_adapter: () => ({}),
};
let session_number = 0;
class ControlledSession {
    constructor({ ui, agent }) {
        this.ui = ui;
        this.agent = agent;
        this.busy = false;
        this.state = { thread_id: null, title: null, staged: {}, co_agents: {}, job_open: true };
        this.messages = [];
        this.stop_reasons = [];
        this.new_chat_count = 0;
    }
    status() { return { busy: this.busy }; }
    progress_source() { return { job_open: true, co_agents: [] }; }
    new_chat() { this.new_chat_count += 1; this.state.thread_id = null; this.state.title = null; }
    async send(text) {
        this.messages.push(text);
        this.state.thread_id = `thread-${++session_number}`;
        this.busy = true;
        this.ui.status(this.status());
        return new Promise(resolve => { this.finish_send = resolve; });
    }
    finish() {
        this.busy = false;
        this.ui.status(this.status());
        this.finish_send?.();
        this.finish_send = null;
    }
    async stop(reason) {
        this.stop_reasons.push(reason);
        if (this.busy) this.finish();
    }
}
const original_load = Module._load;
Module._load = function (request, parent, is_main) {
    if (request === 'vscode') return vscode;
    if (request === './workspace' && parent?.filename.endsWith('/chat_panels.js')) return workspace_helpers;
    if (request === './workspace' && parent?.filename.endsWith('/chat_view.js')) return integration_workspace;
    if (request === './session' && parent?.filename.endsWith('/chat_view.js')) return { ChatSession: ControlledSession, Notice: class Notice extends Error {} };
    if (request === './chat_view' && parent?.filename.endsWith('/chat_panels.js')) return { ChatView: FakeChatView };
    if (request === './chat_html' && parent?.filename.endsWith('/chat_panels.js')) return { chat_html: () => '<html></html>' };
    if (request === './log' && parent?.filename.endsWith('/chat_panels.js')) return { log() {} };
    return original_load.call(this, request, parent, is_main);
};
let ChatPanels;
let RealChatView;
try {
    ({ ChatPanels } = require('../src/chat_panels'));
    ({ ChatView: RealChatView } = require('../src/chat_view'));
} finally {
    Module._load = original_load;
}

function reset(rows = [['1.0.0', 'bereit'], ['1.1.0', 'bereit']]) {
    files.clear();
    notifications.length = 0;
    command_calls.length = 0;
    vscode.clicked_action = undefined;
    files.set('/repo/docs/mission.md', mission_rows(rows));
    FakeChatView.next = 1;
    const context = {
        extensionUri: vscode.Uri.file('/extension'),
        globalState: { get: () => undefined, update: async () => undefined },
    };
    const panels = new ChatPanels(context, {}, {}, { ChatViewClass: FakeChatView });
    return { panels, entry: panels.entries[0] };
}

async function flush_until(predicate) {
    for (let index = 0; index < 80; index += 1) {
        if (predicate()) return;
        await new Promise(resolve => setImmediate(resolve));
    }
    assert.ok(predicate(), 'expected asynchronous BigRun work to finish');
}


function reset_real(rows = [['1.0.0', 'bereit'], ['1.1.0', 'bereit']]) {
    files.clear();
    notifications.length = 0;
    command_calls.length = 0;
    vscode.clicked_action = undefined;
    files.set('/repo/docs/mission.md', mission_rows(rows));
    const context = {
        extensionUri: vscode.Uri.file('/extension'),
        globalState: { get: () => undefined, update: async () => undefined },
        workspaceState: { get: () => undefined, update: async () => undefined },
        subscriptions: [],
    };
    const cancelled_threads = [];
    const client = { cancel: async thread_id => { cancelled_threads.push(thread_id); } };
    const panels = new ChatPanels(context, client, {}, { ChatViewClass: RealChatView });
    const chat = panels.entries[0].chat;
    chat.repo = { name: 'Repo', uri: vscode.Uri.file('/repo') };
    chat.agent_id = 'agent-A';
    chat.agent_list = [{ agentId: 'agent-A', name: 'Agent', labels: {} }];
    chat._uploads = async () => ({ uploads: [], note: '' });
    chat._context = async () => '';
    const session = chat._session();
    return { panels, entry: panels.entries[0], chat, session, cancelled_threads };
}

function saved_path() { return '/repo/.monarch/bigrun.json'; }
function saved_state(state = 'running') {
    return {
        version: 1, state, pause: null, stop_after_current: false,
        repo: 'Repo', repo_path: '/repo', agent_id: 'agent-A', started_at: 1, ended_at: null, current: 0,
        releases: [{ id: '1.0.0', name: 'topic', requires: [], status: 'running', thread_id: 'thread-old', started_at: 1, ended_at: null, packages: null }],
    };
}

async function main() {
    {
        const { panels, entry } = reset();
        await panels.start_big_run();
        assert.deepEqual(entry.chat.cards, [{ count: 2, first: '1.0.0', last: '1.1.0' }]);
        await panels.dispose();
    }
    {
        const { panels } = reset([['1.0.0', 'bereit'], ['1.1.0', 'geplant']]);
        await panels.start_big_run();
        assert.match(notifications.at(-1).text, /1\.1\.0 steht auf geplant/);
        await panels.dispose();
    }
    {
        const { panels, entry } = reset();
        entry.chat.busy_flag = true;
        entry.chat.options.on_bigrun_start(entry.chat.port);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry.chat.begin_calls.length, 0);
        entry.chat.busy_flag = false;
        entry.chat.options.on_idle(entry.chat.port);
        await flush_until(() => entry.chat.begin_calls.length === 1);
        await panels.dispose();
    }
    {
        const { panels, entry } = reset();
        entry.chat.busy_flag = true;
        entry.chat.options.on_bigrun_start(entry.chat.port);
        entry.chat.options.on_manual_stop(entry.chat.port);
        entry.chat.busy_flag = false;
        entry.chat.options.on_idle(entry.chat.port);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry.chat.begin_calls.length, 0);
        await panels.dispose();
    }
    {
        const { panels, entry } = reset();
        entry.chat.options.on_bigrun_start(entry.chat.port);
        await flush_until(() => entry.chat.begin_calls.length === 1);
        const other = panels._make_chat({ name: 'Repo', uri: vscode.Uri.file('/repo') }, 'agent-A');
        entry.chat.busy_flag = true;
        entry.chat.options.on_busy(entry.chat.port);
        files.set('/repo/docs/mission.md', mission_rows([['1.0.0', 'umgesetzt'], ['1.1.0', 'bereit']]));
        other.chat.options.on_idle(other.chat.port);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry.chat.begin_calls.length, 1);
        entry.chat.busy_flag = false;
        entry.chat.options.on_idle(entry.chat.port);
        await flush_until(() => entry.chat.begin_calls.length === 2);
        assert.equal(JSON.parse(files.get(saved_path())).current, 1);
        assert.equal(JSON.parse(files.get(saved_path())).releases[0].status, 'done');
        await panels.dispose();
    }
    {
        files.clear();
        files.set(saved_path(), JSON.stringify(saved_state()));
        vscode.clicked_action = 'Fortsetzen';
        const { panels, entry } = reset();
        files.set(saved_path(), JSON.stringify(saved_state()));
        vscode.clicked_action = 'Fortsetzen';
        await panels.activate_bigrun();
        await flush_until(() => entry.chat.begin_calls.length === 1);
        assert.match(notifications.at(-1).text, /Großer Lauf unterbrochen/);
        assert.ok(notifications.at(-1).actions.includes('Fortsetzen'));
        assert.deepEqual(entry.chat.stop_thread_calls, ['thread-old']);
        assert.deepEqual(entry.chat.operations, ['stop_thread', 'begin']);
        assert.match(entry.chat.begin_calls[0], /fort/);
        assert.deepEqual(command_calls.at(-1), ['monarch.chat.focus']);
        await panels.dispose();
        vscode.clicked_action = undefined;
    }
    {
        const { panels, entry } = reset();
        entry.chat.options.on_bigrun_start(entry.chat.port);
        await flush_until(() => entry.chat.begin_calls.length === 1);
        panels.add_chat();
        const sent = [];
        panels.view = { webview: { postMessage: message => { sent.push(message); return Promise.resolve(true); } } };
        const persisted = files.get(saved_path());
        assert.equal(panels.close_area(entry.chat.id), false);
        assert.match(sent.at(-1).text, /In diesem Chat läuft ein Großer Lauf/);
        const before = files.get(saved_path());
        const notice_count = notifications.length;
        assert.equal(JSON.parse(before).state, 'running');
        await panels.dispose();
        assert.equal(files.get(saved_path()), before);
        assert.equal(notifications.length, notice_count);
        assert.notEqual(persisted, undefined);
    }
    {
        const { panels, entry } = reset();
        entry.chat.options.on_bigrun_start(entry.chat.port);
        await flush_until(() => entry.chat.begin_calls.length === 1);
        await panels.stop_big_run();
        assert.equal(panels.bigrun.state.stop_after_current, true);
        const refreshes = entry.chat.refresh_calls;
        entry.chat.options.on_progress(entry.chat.port, { mode: 'bigrun', packages: [{ name: 'p', status: 'open' }] });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry.chat.refresh_calls, refreshes);
        await panels.dispose();
    }

    {
        const { panels, chat, session } = reset_real();
        let progress_calls = 0;
        const on_progress = panels._on_bigrun_progress.bind(panels);
        panels._on_bigrun_progress = (port, model) => { progress_calls += 1; on_progress(port, model); };
        panels._on_bigrun_start(chat.bigrun_port());
        await flush_until(() => session.messages.length === 1 && session.busy);
        await flush_until(() => panels.bigrun.state.releases[0].thread_id === session.state.thread_id);
        await new Promise(resolve => setTimeout(resolve, 380));
        const progress_count = progress_calls;
        assert.ok(progress_count > 0, 'real ChatView progress reaches ChatPanels');
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.equal(progress_calls, progress_count, 'on_progress does not trigger another refresh loop');
        files.set('/repo/docs/mission.md', mission_rows([['1.0.0', 'umgesetzt'], ['1.1.0', 'bereit']]));
        session.finish();
        await flush_until(() => session.messages.length === 2 && session.busy);
        assert.equal(panels.bigrun.state.current, 1);
        assert.deepEqual(session.messages.map(text => text.match(/Release ([^ ]+)/)?.[1]), ['1.0.0', '1.1.0']);
        files.set('/repo/docs/mission.md', mission_rows([['1.0.0', 'umgesetzt'], ['1.1.0', 'umgesetzt']]));
        session.finish();
        await flush_until(() => panels.bigrun.state.state === 'done');
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        chat._uploads = async () => { throw new Error('upload failed'); };
        panels._on_bigrun_start(chat.bigrun_port());
        await flush_until(() => panels.bigrun.state?.pause?.reason === 'error');
        assert.equal(session.messages.length, 0);
        assert.equal(panels.bigrun.state.pause.detail, 'upload failed');
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        let release_uploads;
        let upload_started;
        const started = new Promise(resolve => { upload_started = resolve; });
        chat._uploads = () => {
            upload_started();
            return new Promise(resolve => { release_uploads = resolve; });
        };
        let manual_stops = 0;
        chat.options.on_manual_stop = () => { manual_stops += 1; };
        const already_aborted = new AbortController();
        already_aborted.abort();
        await assert.rejects(chat.bigrun_port().begin('already aborted', { signal: already_aborted.signal }), /aborted/);
        await assert.rejects(chat.bigrun_port().stop_thread('old-thread', { signal: already_aborted.signal }), /aborted/);
        assert.equal(session.new_chat_count, 0);
        assert.deepEqual(session.stop_reasons, []);
        const controller = new AbortController();
        await chat.bigrun_port().begin('do not send after abort', { signal: controller.signal });
        await started;
        controller.abort();
        release_uploads({ uploads: [], note: '' });
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(session.messages, []);
        assert.equal(manual_stops, 0);
        await panels.dispose();
    }
    {
        const { panels, chat, session, cancelled_threads } = reset_real();
        files.set(saved_path(), JSON.stringify(saved_state()));
        await panels.activate_bigrun();
        assert.equal(panels.bigrun.state.state, 'interrupted');
        await panels.start_big_run();
        await flush_until(() => session.messages.length === 1 && session.busy);
        assert.deepEqual(cancelled_threads, ['thread-old']);
        assert.match(session.messages[0], /fort/);
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        panels._on_bigrun_start(chat.bigrun_port());
        await flush_until(() => session.messages.length === 1 && session.busy);
        const other = panels._make_chat({ name: 'Repo', uri: vscode.Uri.file('/repo') }, 'agent-A').chat;
        other.agent_list = [{ agentId: 'agent-A', name: 'Agent', labels: {} }];
        other._uploads = async () => ({ uploads: [], note: '' });
        other._context = async () => '';
        const other_session = other._session();
        other_session.busy = true;
        other_session.ui.status({ busy: true });
        other_session.finish();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(panels.bigrun.state.current, 0);
        assert.equal(panels.bigrun.state.pause, null);
        assert.equal(other_session.messages.length, 0);
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        panels._on_bigrun_start(chat.bigrun_port());
        await flush_until(() => session.messages.length === 1 && session.busy);
        await chat.stop();
        await flush_until(() => panels.bigrun.state?.pause?.reason === 'manual');
        assert.equal(notifications.some(item => item.kind === 'warning'), false);
        assert.deepEqual(session.stop_reasons, ['manual']);
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        let manual_stops = 0;
        chat.options.on_manual_stop = () => { manual_stops += 1; };
        const controller = new AbortController();
        await chat.bigrun_port().begin('stop this run', { signal: controller.signal });
        await flush_until(() => session.busy);
        controller.abort();
        await flush_until(() => !session.busy);
        assert.deepEqual(session.stop_reasons, ['big run']);
        assert.equal(manual_stops, 0);
        await panels.dispose();
    }
    {
        const { panels, chat, session } = reset_real();
        panels._on_bigrun_start(chat.bigrun_port());
        await flush_until(() => session.messages.length === 1 && session.busy);
        session.finish();
        await flush_until(() => panels.bigrun.state.pause?.reason === 'blocked');
        assert.equal(notifications.filter(item => item.text.includes('wartet auf Deine Antwort')).length, 1);
        await chat._send('Antwort', null);
        await flush_until(() => session.messages.length === 2 && session.busy);
        files.set('/repo/docs/mission.md', mission_rows([['1.0.0', 'umgesetzt'], ['1.1.0', 'bereit']]));
        session.finish();
        await flush_until(() => session.messages.length === 3 && session.busy);
        assert.equal(panels.bigrun.state.current, 1);
        files.set('/repo/docs/mission.md', mission_rows([['1.0.0', 'umgesetzt'], ['1.1.0', 'umgesetzt']]));
        session.finish();
        await flush_until(() => panels.bigrun.state.state === 'done');
        await panels.dispose();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
