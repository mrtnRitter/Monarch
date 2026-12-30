'use strict';
/** Sidebar chat areas and their shared webview host. */
const vscode = require('vscode');
const { ChatView } = require('./chat_view');
const { BigRun } = require('./bigrun');
const { make_repo_colors } = require('./workspace');
const { chat_html } = require('./chat_html');
const { insert_index, next_active } = require('../media/chat_layout');
const { log } = require('./log');

const global_messages = new Set(['host_ready', 'focus_area', 'add_chat', 'close_area', 'notes_visible', 'notes_width', 'set_notes', 'move_area']);
const close_notice = 'Close the chat when the agent has finished and no files are staged.';

function _config() {
    return vscode.workspace.getConfiguration('monarch');
}

class ChatPanels {
    constructor(context, client, oauth, { ChatViewClass = ChatView, BigRunClass = BigRun } = {}) {
        this.context = context;
        this.client = client;
        this.oauth = oauth;
        this.ChatViewClass = ChatViewClass;
        this._change_generation = 0;
        this.view = null;
        this._view_listener = null;
        this._view_dispose_listener = null;
        this._on_change = () => this._changed();
        this._reveal_thread = (thread_id, self) => this.reveal_thread(thread_id, self);
        this._pending_bigrun_starts = new Set();
        this.bigrun = new BigRunClass(this._bigrun_options());
        this.colors = make_repo_colors(context.globalState, () => (this.entries || [])
            .map(entry => entry.chat.current_repo?.()?.name)
            .filter(Boolean));
        this.notes_position = _config().get('notesPosition') === 'right' ? 'right' : 'left';
        this.action_bar_position = _config().get('actionBarPosition') === 'left' ? 'left' : 'right';
        this.new_chat_position = _config().get('newChatPosition') === 'left' ? 'left' : 'right';
        this.input_empty_lines = _config().get('inputEmptyLines');
        this.sidebar = new ChatViewClass(context, client, oauth, this._options(null));
        const entry = { chat: this.sidebar, port: null };
        this.entries = [entry];
        this.active_id = this.sidebar.id;
        entry.port = this._make_port(entry);
    }

    _bigrun_options() {
        return {
            load: async ({ signal } = {}) => {
                for (const folder of vscode.workspace.workspaceFolders || []) {
                    if (signal?.aborted) throw new Error('load aborted');
                    const uri = vscode.Uri.joinPath(folder.uri, '.monarch', 'bigrun.json');
                    let bytes;
                    try {
                        bytes = await vscode.workspace.fs.readFile(uri);
                    } catch (error) {
                        if (!['ENOENT', 'FileNotFound'].includes(error.code)) this._log_error(error);
                        continue;
                    }
                    try {
                        const state = JSON.parse(Buffer.from(bytes).toString('utf8'));
                        if (['running', 'paused', 'interrupted'].includes(state?.state)) return state;
                    } catch (error) {
                        this._log_error(error);
                    }
                }
                return null;
            },
            save: async (state, { signal } = {}) => {
                if (signal?.aborted) throw new Error('save aborted');
                const root = vscode.Uri.file(state.repo_path);
                const directory = vscode.Uri.joinPath(root, '.monarch');
                const uri = vscode.Uri.joinPath(directory, 'bigrun.json');
                await vscode.workspace.fs.createDirectory(directory);
                if (signal?.aborted) throw new Error('save aborted');
                await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(state, null, 2), 'utf8'));
            },
            read_mission: async ({ signal, repo } = {}) => {
                if (signal?.aborted) throw new Error('read_mission aborted');
                if (!repo?.path) throw new Error('repository path is unavailable');
                const uri = vscode.Uri.joinPath(vscode.Uri.file(repo.path), 'docs', 'mission.md');
                const bytes = await vscode.workspace.fs.readFile(uri);
                if (signal?.aborted) throw new Error('read_mission aborted');
                return Buffer.from(bytes).toString('utf8');
            },
            notify: (kind, text, actions) => {
                const method = kind === 'info' ? vscode.window.showInformationMessage : vscode.window.showWarningMessage;
                return method?.call(vscode.window, text, ...actions);
            },
            on_action: (action, bigrun) => this._bigrun_action(action, bigrun),
            step: (port, text) => port?.view?.show_step(text),
            on_change: () => {
                for (const entry of this.entries || []) {
                    try { entry.chat.refresh_progress(); } catch (error) { this._log_error(error); }
                }
            },
            log: text => this._log_error(text),
        };
    }

    _options(repo, agent_id) {
        return {
            repo,
            colors: this.colors,
            on_change: this._on_change,
            reveal_thread: this._reveal_thread,
            window_idle: () => (this.entries || []).every(entry => this._can_close(entry.chat)),
            agent_id,
            bigrun_for: port => this.bigrun_for(port),
            on_progress: (port, model) => this._on_bigrun_progress(port, model),
            on_busy: port => this._launch_bigrun('on_busy', port),
            on_idle: port => this._on_bigrun_idle(port),
            on_manual_stop: port => this._on_bigrun_manual_stop(port),
            on_bigrun_command: port => this._propose_bigrun(port),
            on_bigrun_start: port => this._on_bigrun_start(port),
            on_bigrun_later: port => this._pending_bigrun_starts.delete(port),
            reveal: port => this._reveal_port(port),
        };
    }

    _launch_bigrun(method, ...args) {
        try {
            Promise.resolve(this.bigrun[method](...args)).catch(error => this._log_error(error));
        } catch (error) {
            this._log_error(error);
        }
    }

    _on_bigrun_idle(port) {
        const pending_start = this._pending_bigrun_starts.delete(port);
        Promise.resolve().then(async () => {
            try {
                await this.bigrun.on_idle(port);
                if (pending_start) await this.bigrun.start(port);
            } catch (error) {
                this._log_error(error);
            }
        });
    }

    _on_bigrun_manual_stop(port) {
        this._pending_bigrun_starts.delete(port);
        this._launch_bigrun('on_manual_stop', port);
    }

    _on_bigrun_start(port) {
        if (!port) return;
        try {
            if (port.busy()) {
                this._pending_bigrun_starts.add(port);
                return;
            }
        } catch (error) {
            this._log_error(error);
            return;
        }
        this._launch_bigrun('start', port);
    }

    async _propose_bigrun(port) {
        try {
            return await this.bigrun.propose(port);
        } catch (error) {
            this._log_error(error);
            return { ok: false, line: 'bigrun: not available' };
        }
    }

    _on_bigrun_progress(port, model) {
        if (model?.mode === 'bigrun') this._launch_bigrun('record_packages', port, model.packages);
    }

    bigrun_for(port) {
        return this.bigrun.bound(port) && this.bigrun.active() ? this.bigrun.state : null;
    }

    _bigrun_action(action, bigrun) {
        if (action === 'Fortsetzen') return this.start_big_run();
        if (action !== 'Zum Chat') return;
        const entry = this.entries.find(item => this._chat_port(item) === bigrun.chat);
        if (entry) this._show_entry(entry);
    }

    _reveal_port(port) {
        const entry = this.entries.find(item => this._chat_port(item) === port);
        if (!entry) return false;
        this._show_entry(entry);
        return true;
    }

    _show_entry(entry) {
        try {
            const pending = vscode.commands.executeCommand('monarch.chat.focus');
            pending?.then?.(undefined, error => this._log_error(error));
        } catch (error) {
            this._log_error(error);
        }
        this.active_id = entry.chat.id;
        this._post_message({ type: 'focus_area', chat_id: entry.chat.id });
    }

    _show_bigrun_notice(text) {
        try {
            const pending = vscode.window.showWarningMessage(text);
            pending?.then?.(undefined, error => this._log_error(error));
        } catch (error) {
            this._log_error(error);
        }
    }

    async _resume_entry(state) {
        const entry = this.entries.find(item => {
            const port = this._chat_port(item);
            try {
                return port.repo?.path === state.repo_path && port.agent_id === state.agent_id
                    && !port.busy() && port.staged_count() === 0 && !port.thread_id();
            } catch (error) {
                this._log_error(error);
                return false;
            }
        });
        if (entry) return entry;
        const created = this._make_chat({ name: state.repo, uri: vscode.Uri.file(state.repo_path) }, state.agent_id);
        this._post_message({ type: 'add_area', chat_id: created.chat.id, index: this.entries.indexOf(created) });
        this._send_notes_groups();
        return created;
    }

    async activate_bigrun() {
        await this.bigrun.activate();
    }

    async start_big_run() {
        if (!this.bigrun.active()) {
            const entry = this._entry(this.active_id) || this.entries[0];
            if (!entry) return;
            const result = await this._propose_bigrun(this._chat_port(entry));
            if (!result?.ok) {
                this._show_bigrun_notice(result?.text || 'Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.');
                return;
            }
            this._show_entry(entry);
            entry.chat.show_bigrun_card(result.card);
            return;
        }
        const state = this.bigrun.state;
        if (state.state === 'interrupted') {
            const entry = await this._resume_entry(state);
            this._show_entry(entry);
            await this.bigrun.resume(this._chat_port(entry));
            return;
        }
        if (state.state === 'paused') {
            await this.bigrun.resume(this.bigrun.chat);
            return;
        }
        if (state.state === 'running') {
            const entry = this._entry(this.active_id) || this.entries[0];
            if (entry) await this.bigrun.start(this._chat_port(entry));
        }
    }

    async stop_big_run() {
        await this.bigrun.request_stop();
    }

    _log_error(error) {
        try { log(`chat panels: ${error?.message || error}`); } catch {}
    }

    _entry(chat_id) {
        return this.entries.find(entry => entry.chat.id === chat_id) || null;
    }

    _chat_port(entry) {
        try { return entry?.chat.bigrun_port?.() || null; } catch (error) {
            this._log_error(error);
            return null;
        }
    }

    _make_port(entry) {
        const listeners = new Set();
        let port;
        port = {
            webview: {
                postMessage: message => {
                    if (!this.view || !this.entries.includes(entry) || entry.port !== port) return;
                    this._post_message({ ...message, chat_id: entry.chat.id });
                },
                onDidReceiveMessage: listener => {
                    listeners.add(listener);
                    return { dispose: () => listeners.delete(listener) };
                },
            },
            get visible() { return Boolean(this_panels.view?.visible); },
            onDidChangeVisibility: listener => {
                if (!this.view) return { dispose() {} };
                return this.view.onDidChangeVisibility(listener) || { dispose() {} };
            },
        };
        const this_panels = this;
        port.dispatch = message => {
            for (const listener of [...listeners]) {
                try { listener(message); } catch (error) { this._log_error(error); }
            }
        };
        return port;
    }

    _post_message(message) {
        if (!this.view) return;
        try {
            const pending = this.view.webview.postMessage(message);
            pending?.then?.(undefined, error => this._log_error(error));
        } catch (error) {
            this._log_error(error);
        }
    }

    resolveWebviewView(view) {
        this._view_listener?.dispose();
        this._view_dispose_listener?.dispose();
        this._view_listener = null;
        this._view_dispose_listener = null;
        this.view = view;
        view.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')],
        };
        view.webview.html = chat_html({ webview: view.webview, extension_uri: this.context.extensionUri });
        this._view_listener = view.webview.onDidReceiveMessage(message => this._dispatch(message));
        this._view_dispose_listener = view.onDidDispose?.(() => {
            if (this.view !== view) return;
            this.view = null;
            this._view_listener?.dispose();
            this._view_listener = null;
            this._view_dispose_listener = null;
        }) || null;
        for (const entry of this.entries) {
            entry.port = this._make_port(entry);
            entry.chat.attach(entry.port);
        }
    }

    _dispatch(message) {
        if (!message || typeof message !== 'object') return;
        if (global_messages.has(message.type)) {
            switch (message.type) {
                case 'host_ready': return this._host_ready();
                case 'focus_area': return this.focus_area(message.chat_id);
                case 'move_area': return this.move_area(message.chat_id, message.index);
                case 'add_chat': return this.add_chat();
                case 'close_area': return this.close_area(message.chat_id);
                case 'notes_visible': return this._store('monarch.notesVisible', Boolean(message.visible));
                case 'notes_width': {
                    const width = Number.isFinite(message.width) && message.width > 0 ? Math.round(message.width) : null;
                    return this._store('monarch.notesWidth', width);
                }
                case 'set_notes': return this.set_notes(message.chat_id, message.text, message.rev);
            }
        }
        const entry = this._entry(message.chat_id);
        if (entry) entry.port.dispatch(message);
    }

    _store(key, value) {
        try {
            const pending = this.context.globalState.update(key, value);
            pending?.then?.(undefined, error => this._log_error(error));
        } catch (error) {
            this._log_error(error);
        }
    }

    _host_ready() {
        this._post_message({
            type: 'host_init',
            notes_visible: Boolean(this.context.globalState.get('monarch.notesVisible')),
            notes_width: this.context.globalState.get('monarch.notesWidth') ?? null,
            notes_position: this.notes_position,
            new_chat_position: this.new_chat_position,
            action_bar_position: this.action_bar_position,
            input_empty_lines: this.input_empty_lines,
            input_height: this.context.globalState.get('monarch.inputHeight') || null,
        });
        this.entries.forEach((entry, index) => this._post_message({ type: 'add_area', chat_id: entry.chat.id, index }));
        if (this.active_id && this._entry(this.active_id)) this._post_message({ type: 'focus_area', chat_id: this.active_id });
        this._send_notes_groups();
    }

    _make_chat(repo, agent_id) {
        const chat = new this.ChatViewClass(this.context, this.client, this.oauth, this._options(repo, agent_id));
        const entry = { chat, port: null };
        this.entries.splice(insert_index(this.entries.length, this.new_chat_position), 0, entry);
        entry.port = this._make_port(entry);
        if (this.view) chat.attach(entry.port);
        return entry;
    }

    add_chat() {
        const active = this._entry(this.active_id) || this.entries[0];
        let repo = null;
        try { repo = active?.chat.current_repo?.() || null; } catch (error) { this._log_error(error); }
        const entry = this._make_chat(repo, active?.chat.agent_id);
        this.active_id = entry.chat.id;
        this._post_message({ type: 'add_area', chat_id: entry.chat.id, index: this.entries.indexOf(entry) });
        this._post_message({ type: 'focus_area', chat_id: entry.chat.id });
        this._send_notes_groups();
        return entry.chat;
    }

    _can_close(chat) {
        let agent_id = chat.agent_id;
        try { agent_id = chat.summary()?.agent_id || agent_id; } catch (error) { this._log_error(error); }
        if (!agent_id) return true;
        const session = chat.sessions?.get(agent_id);
        if (!session) return true;
        try { return Boolean(chat._repo_info(session).can_change); } catch (error) {
            this._log_error(error);
            return false;
        }
    }

    close_area(chat_id) {
        const entry = this._entry(chat_id);
        if (!entry) return false;
        if (this.bigrun.active() && this.bigrun.bound(this._chat_port(entry))) {
            this._post_message({ type: 'error', chat_id, text: 'In diesem Chat läuft ein Großer Lauf. Zuerst beenden: monarch: Stop big run', transient: true });
            return false;
        }
        if (this.entries.length < 2 || !this._can_close(entry.chat)) {
            this._post_message({ type: 'error', chat_id, text: close_notice, transient: true });
            return false;
        }
        const ids = this.entries.map(item => item.chat.id);
        const old_active = this.active_id;
        this._pending_bigrun_starts.delete(this._chat_port(entry));
        try { entry.chat.dispose(); } catch (error) { this._log_error(error); }
        this.entries = this.entries.filter(item => item !== entry);
        this._post_message({ type: 'remove_area', chat_id });
        this.active_id = next_active(ids, chat_id, old_active);
        this._post_message({ type: 'focus_area', chat_id: this.active_id });
        this._send_notes_groups();
        return true;
    }

    focus_area(chat_id) {
        if (this._entry(chat_id)) this.active_id = chat_id;
    }

    move_area(chat_id, index) {
        const entry = this._entry(chat_id);
        if (!entry || !Number.isInteger(index)) return false;
        const current_index = this.entries.indexOf(entry);
        const target_index = Math.max(0, Math.min(index, this.entries.length - 1));
        if (target_index === current_index) return false;
        const entries = [...this.entries];
        entries.splice(current_index, 1);
        entries.splice(target_index, 0, entry);
        this.entries = entries;
        this._send_notes_groups();
        return true;
    }

    reveal_thread(thread_id, self) {
        const entry = this.entries.find(item => item.chat !== self && item.chat.summary()?.thread_id === thread_id);
        if (!entry) return false;
        this.active_id = entry.chat.id;
        this._post_message({ type: 'focus_area', chat_id: entry.chat.id });
        return true;
    }

    notes_groups() {
        const groups = [];
        for (const entry of this.entries) {
            try {
                const notes = entry.chat.notes_entry?.();
                if (notes) groups.push(notes);
            } catch (error) {
                this._log_error(error);
            }
        }
        return groups;
    }

    _send_notes_groups() {
        this._post_message({ type: 'notes_groups', groups: this.notes_groups() });
    }

    _changed() {
        const generation = ++this._change_generation;
        const groups = this.notes_groups();
        if (generation === this._change_generation) this._post_message({ type: 'notes_groups', groups });
    }

    set_notes(chat_id, text, rev) {
        const entry = this._entry(chat_id);
        if (!entry) return false;
        try { return Boolean(entry.chat.apply_notes?.(text, rev)); } catch (error) {
            this._log_error(error);
            return false;
        }
    }

    set_notes_position(position) {
        this.notes_position = position === 'right' ? 'right' : 'left';
        this._post_message({ type: 'notes_position', position: this.notes_position });
    }

    set_new_chat_position(position) {
        this.new_chat_position = position === 'left' ? 'left' : 'right';
        this._post_message({ type: 'new_chat_position', position: this.new_chat_position });
    }

    set_action_bar_position(position) {
        this.action_bar_position = position === 'left' ? 'left' : 'right';
        this._post_message({ type: 'action_bar_position', position: this.action_bar_position });
    }

    set_input_empty_lines(value) {
        this.input_empty_lines = value;
        this._post_message({ type: 'input_empty_lines', value });
    }

    active() {
        return this._entry(this.active_id)?.chat || this.entries[0]?.chat || null;
    }

    all() {
        return this.entries.map(entry => entry.chat);
    }

    dispose() {
        try { Promise.resolve(this.bigrun.dispose()).catch(error => this._log_error(error)); } catch (error) { this._log_error(error); }
        this._pending_bigrun_starts.clear();
        this._view_listener?.dispose();
        this._view_dispose_listener?.dispose();
        this._view_listener = null;
        this._view_dispose_listener = null;
        this.view = null;
        for (const { chat } of this.entries) {
            for (const session of chat.sessions?.values?.() || []) {
                if (!session.busy) continue;
                try {
                    const stopped = session.stop('manual');
                    Promise.resolve(stopped).catch(error => this._log_error(error));
                } catch (error) {
                    this._log_error(error);
                }
            }
            try { chat.dispose(); } catch (error) { this._log_error(error); }
        }
    }
}

module.exports = { ChatPanels };
