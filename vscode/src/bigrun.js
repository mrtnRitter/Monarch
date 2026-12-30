'use strict';

const { parse_mission, bigrun_scope } = require('./mission');

const pause_labels = {
    blocked: 'wartet auf Antwort',
    manual: 'Stop',
    prerequisite: 'Voraussetzung fehlt',
    staged: 'Dateien bereitgehalten',
    error: 'Fehler',
    restart: 'Neustart'
};
const active_states = new Set(['running', 'paused', 'interrupted']);
const valid_states = new Set([...active_states, 'stopped', 'done']);
const valid_release_states = new Set(['open', 'running', 'done']);
const valid_pause_reasons = new Set(['blocked', 'manual', 'prerequisite', 'staged', 'error', 'restart']);

function _valid_saved_state(state) {
    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    const nonempty_string = value => typeof value === 'string' && value.trim().length > 0;
    const nullable_number = value => value === null || typeof value === 'number' && Number.isFinite(value);
    const valid_agent = agent => record(agent) && typeof agent.id === 'string'
        && ['Worker', 'Review', 'Contract'].includes(agent.role)
        && ['open', 'run', 'done', 'cancelled'].includes(agent.status)
        && nullable_number(agent.started_at) && nullable_number(agent.ended_at);
    const valid_package = item => record(item) && typeof item.id === 'string' && typeof item.name === 'string'
        && ['open', 'run', 'review', 'done', 'parked'].includes(item.status)
        && (item.who === null || typeof item.who === 'string') && nullable_number(item.since) && nullable_number(item.duration_ms)
        && Array.isArray(item.agents) && item.agents.every(valid_agent);
    const valid_pause = pause => pause === null || record(pause) && valid_pause_reasons.has(pause.reason)
        && typeof pause.release === 'string' && typeof pause.since === 'number' && Number.isFinite(pause.since)
        && (pause.detail === null || typeof pause.detail === 'string') && typeof pause.notified === 'boolean';
    return Boolean(record(state) && state.version === 1 && valid_states.has(state.state)
        && typeof state.stop_after_current === 'boolean'
        && nonempty_string(state.repo) && nonempty_string(state.repo_path) && nonempty_string(state.agent_id)
        && typeof state.started_at === 'number' && Number.isFinite(state.started_at) && nullable_number(state.ended_at)
        && Array.isArray(state.releases) && state.releases.length > 0
        && state.releases.every(release => record(release) && typeof release.id === 'string' && typeof release.name === 'string'
            && valid_release_states.has(release.status) && Array.isArray(release.requires) && release.requires.every(nonempty_string)
            && (release.thread_id === null || typeof release.thread_id === 'string')
            && nullable_number(release.started_at) && nullable_number(release.ended_at)
            && (release.packages === null || Array.isArray(release.packages) && release.packages.length > 0 && release.packages.every(valid_package)))
        && Number.isInteger(state.current) && state.current >= 0 && state.current < state.releases.length
        && valid_pause(state.pause));
}

/** Build the fixed first message for a release chat. @param {string} release @returns {string} */
function start_text(release) {
    return `Großer Lauf: Setze Release ${release} laut \`docs/mission.md\` um. Frag nur bei einer Blockade.`;
}

/** Build the fixed continuation message after a restart. @param {string} release @returns {string} */
function resume_text(release) {
    return `Großer Lauf: Setze Release ${release} laut \`docs/mission.md\` fort. Der vorige Chat wurde unterbrochen; nicht übernommene Lieferungen fehlen. Gleiche \`.agent/tasks.md\` mit dem Repo ab.`;
}

function copy(value) {
    return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
}

function error_reason(detail) {
    if (['Zeitlimit überschritten', 'Der Agent arbeitet noch'].includes(detail)) return detail;
    if (['abgebrochen', 'aborted'].includes(detail)) return 'Abgebrochen';
    return 'Fehler';
}

class BigRun {
    constructor({ load, save, read_mission, notify, on_action, step, on_change, log, now = Date.now, timeout_ms = 10_000, save_throttle_ms = 5_000 }) {
        this.load = load;
        this.save = save;
        this.read_mission = read_mission;
        this.notify = notify;
        this.on_action = on_action;
        this.step = step;
        this.on_change = on_change;
        this.log = log;
        this.now = now;
        this.timeout_ms = timeout_ms;
        this.save_throttle_ms = save_throttle_ms;
        this._state = null;
        this._queue = Promise.resolve();
        this._save_timer = null;
        this._last_save_at = 0;
        this._binding = null;
        this._seen_busy = false;
        this._manual_stop_pending = false;
        this._wait_controller = null;
        this._disposed = false;
    }

    /** Return a detached snapshot of the persisted run state. */
    get state() {
        return copy(this._state);
    }

    /** Return the bound chat port, if any. */
    get chat() {
        return this._binding;
    }

    /** Report whether a run can still make progress. */
    active() {
        return Boolean(this._state && active_states.has(this._state.state));
    }

    /** Check whether a port is the exact chat area bound to this run. */
    bound(chat) {
        return Boolean(this._state && chat && chat === this._binding);
    }

    _enqueue(action) {
        if (this._disposed) return Promise.resolve(undefined);
        const result = this._queue.then(() => this._disposed ? undefined : action());
        this._queue = result.catch((error) => { if (!this._disposed) this._log(error); });
        return result.catch(() => undefined);
    }

    async _wait(label, action) {
        if (this._disposed) throw new Error('abgebrochen');
        const controller = new AbortController();
        this._wait_controller = controller;
        let timer;
        let timed_out = false;
        let abort_handler;
        const pending = Promise.resolve().then(() => {
            if (this._disposed) throw new Error(`${label} aborted`);
            return action({ signal: controller.signal });
        });
        const aborted = new Promise((_, reject) => {
            abort_handler = () => { if (!timed_out) reject(new Error('abgebrochen')); };
            controller.signal.addEventListener('abort', abort_handler, { once: true });
        });
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => {
                timed_out = true;
                reject(new Error('Zeitlimit überschritten'));
                controller.abort();
            }, this.timeout_ms);
        });
        try {
            return await Promise.race([pending, aborted, timeout]);
        } catch (error) {
            const was_aborted = controller.signal.aborted;
            controller.abort();
            if (timed_out) {
                this._log(label + ': Zeitlimit überschritten');
                throw new Error('Zeitlimit überschritten');
            }
            if (was_aborted) {
                this._log(label + ': abgebrochen');
                throw new Error('abgebrochen');
            }
            throw error;
        } finally {
            clearTimeout(timer);
            controller.signal.removeEventListener('abort', abort_handler);
            if (this._wait_controller === controller) this._wait_controller = null;
        }
    }

    _log(error) {
        if (this._disposed) return;
        try { this.log(error instanceof Error ? error.message : String(error)); } catch (_) { /* logging must not interrupt the run */ }
    }

    _observe(result) {
        if (this._disposed) return;
        if (result && typeof result.then === 'function') Promise.resolve(result).catch((error) => this._log(error));
    }

    _change() {
        if (this._disposed) return;
        try { this._observe(this.on_change(this.state)); } catch (error) { this._log(error); }
    }

    _step(chat, text) {
        if (this._disposed) return;
        try { this._observe(this.step(chat, text)); } catch (error) { this._log(error); }
    }

    _notify(kind, text, actions = []) {
        if (this._disposed) return;
        let result;
        try { result = this.notify(kind, text, actions); } catch (error) { this._log(error); return; }
        Promise.resolve(result).then((action) => {
            if (this._disposed || !action || typeof this.on_action !== 'function') return;
            try {
                const callback = this.on_action(action, this);
                if (callback && typeof callback.then === 'function') callback.catch((error) => this._log(error));
            } catch (error) { this._log(error); }
        }).catch((error) => this._log(error));
    }

    _current() {
        return this._state && this._state.releases[this._state.current] || null;
    }

    _clear_save_timer() {
        if (this._save_timer) clearTimeout(this._save_timer);
        this._save_timer = null;
    }

    async _persist() {
        this._clear_save_timer();
        if (this._disposed || !this._state) return;
        try {
            await this._wait('save', ({ signal }) => this.save(this.state, { signal }));
        } catch (error) {
            this._log(error);
        }
        if (!this._disposed) this._last_save_at = Date.now();
    }

    async _changed({ persist = true } = {}) {
        if (this._disposed) return;
        this._change();
        if (persist) await this._persist();
    }

    _schedule_save() {
        if (this._disposed || this._save_timer) return;
        const delay = Math.max(0, this.save_throttle_ms - (Date.now() - this._last_save_at));
        this._save_timer = setTimeout(() => {
            this._save_timer = null;
            this._enqueue(() => this._persist());
        }, delay);
        if (typeof this._save_timer.unref === 'function') this._save_timer.unref();
    }

    _pause_text(reason, release, detail) {
        if (reason === 'blocked') return `Großer Lauf angehalten: ${release} wartet auf Deine Antwort.`;
        if (reason === 'prerequisite') return `Großer Lauf angehalten: ${release} braucht ${detail}.`;
        if (reason === 'staged') return `Großer Lauf angehalten: Im Chat von ${release} sind noch Dateien bereitgehalten.`;
        return `Großer Lauf angehalten: ${release} konnte nicht starten (${error_reason(detail)}).`;
    }

    async _pause(chat, reason, detail = null) {
        if (this._disposed) return;
        if (this._wait_controller) this._wait_controller.abort();
        const release = this._current();
        if (!release) return;
        this._state.state = 'paused';
        this._state.pause = { reason, release: release.id, since: this.now(), detail, notified: reason !== 'manual' };
        this._seen_busy = false;
        this._manual_stop_pending = false;
        await this._changed();
        if (this._disposed) return;
        this._step(chat, `Großer Lauf: angehalten (${pause_labels[reason] || 'Fehler'})`);
        if (reason !== 'manual') this._notify('warning', this._pause_text(reason, release.id, detail), ['Zum Chat']);
    }

    async _read_rows(chat) {
        const repo = this.active()
            ? { name: this._state.repo, path: this._state.repo_path }
            : chat && chat.repo ? { name: chat.repo.name, path: chat.repo.path } : undefined;
        const text = await this._wait('read_mission', ({ signal }) => this.read_mission({ signal, repo }));
        return parse_mission(text);
    }

    _scope_rejection(scope) {
        if (scope.reason === 'none') return {
            line: 'bigrun: no release is bereit',
            text: 'Großer Lauf startet nicht: Kein Release steht auf bereit.'
        };
        const first = scope.blocking[0];
        const line_status = first.status || 'unknown';
        const display_status = first.status || 'unbekannt';
        return {
            line: `bigrun: ${first.release} is ${line_status}`,
            text: `Großer Lauf startet nicht: ${first.release} steht auf ${display_status}.`
        };
    }

    /** Evaluate the current mission for the big-run proposal. */
    async propose(chat) {
        return this._enqueue(async () => {
            if (this.active()) return { ok: false, line: 'bigrun: a big run is already active', text: 'Ein Großer Lauf läuft bereits.' };
            let scope;
            try { scope = bigrun_scope(await this._read_rows(chat)); } catch (error) {
                if (this._disposed) return;
                this._log(error);
                return { ok: false, line: 'bigrun: mission could not be read', text: 'Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.' };
            }
            if (this._disposed) return;
            if (scope.ok) {
                return { ok: true, line: `bigrun: proposed ${scope.count} releases (${scope.first} – ${scope.last})`, card: { count: scope.count, first: scope.first, last: scope.last } };
            }
            return { ok: false, ...this._scope_rejection(scope) };
        });
    }

    /** Create the run and start its first release. */
    async start(chat) {
        return this._enqueue(async () => {
            if (this.active()) { this._notify('warning', 'Ein Großer Lauf läuft bereits.', []); return; }
            let scope;
            try { scope = bigrun_scope(await this._read_rows(chat)); } catch (error) {
                if (this._disposed) return;
                this._log(error);
                this._notify('warning', 'Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.', []);
                return;
            }
            if (this._disposed) return;
            if (!scope.ok) { this._notify('warning', this._scope_rejection(scope).text, []); return; }
            this._binding = chat;
            this._state = {
                version: 1, state: 'running', pause: null, stop_after_current: false,
                repo: chat.repo.name, repo_path: chat.repo.path, agent_id: chat.agent_id,
                started_at: this.now(), ended_at: null, current: 0,
                releases: scope.releases.map((row) => ({
                    id: row.release, name: row.topic, requires: [...row.requires], status: 'open',
                    thread_id: null, started_at: null, ended_at: null, packages: null
                }))
            };
            this._seen_busy = false;
            this._manual_stop_pending = false;
            await this._changed();
            if (this._disposed) return;
            await this._start_release(chat, { first: true });
        });
    }

    _release_start_block(chat, rows) {
        const release = this._current();
        const done_in_run = new Set(this._state.releases.filter((item) => item.status === 'done').map((item) => item.id));
        for (const required of release.requires || []) {
            const row = rows.find((item) => item.release === required);
            if (done_in_run.has(required) || row && ['umgesetzt', 'abgenommen'].includes(row.status)) continue;
            const status = row && row.status || 'unbekannt';
            return { reason: 'prerequisite', detail: `${required} (Status: ${status})` };
        }
        if (chat.staged_count() > 0) return { reason: 'staged', detail: null };
        return null;
    }

    async _start_release(chat, { rows = null, checked = false, first = false } = {}) {
        if (this._disposed) return;
        const release = this._current();
        if (!release || !this._state) return;
        if (!rows) {
            try { rows = await this._read_rows(chat); } catch (error) {
                if (!this._disposed) await this._pause(chat, 'error', error.message);
                return;
            }
        }
        if (this._disposed) return;
        if (!checked) {
            let block;
            try { block = this._release_start_block(chat, rows); } catch (error) {
                await this._pause(chat, 'error', error.message);
                return;
            }
            if (block) { await this._pause(chat, block.reason, block.detail); return; }
        }
        this._state.state = 'running';
        this._state.pause = null;
        release.status = 'running';
        release.thread_id = null;
        release.started_at = this.now();
        this._seen_busy = false;
        this._manual_stop_pending = false;
        await this._changed();
        if (this._disposed) return;
        try {
            await this._wait('begin', ({ signal }) => chat.begin(start_text(release.id), { signal }));
        } catch (error) {
            if (!this._disposed) {
                release.status = 'open';
                release.started_at = null;
                release.thread_id = null;
                await this._pause(chat, 'error', error.message);
            }
            return;
        }
        if (this._disposed) return;
        if (first) this._step(chat, `Großer Lauf: gestartet (${this._state.releases.length} Releases)`);
        this._step(chat, `Großer Lauf: ${release.id} gestartet`);
    }

    /** Resume a blocked chat when it becomes busy again. */
    async on_busy(chat) {
        return this._enqueue(async () => {
            if (!this.bound(chat) || !this.active()) return;
            const release = this._current();
            if (!release) return;
            const reason = this._state.pause && this._state.pause.reason;
            if (this._state.state === 'paused' && ['prerequisite', 'staged', 'error'].includes(reason)) {
                if (reason !== 'error') this._seen_busy = true;
                return;
            }
            this._seen_busy = true;
            let thread_changed = false;
            try {
                const thread_id = chat.thread_id();
                if (thread_id && thread_id !== release.thread_id) { release.thread_id = thread_id; thread_changed = true; }
            } catch (error) { this._log(error); }
            if (this._state.state === 'paused' && ['blocked', 'manual'].includes(reason)) {
                this._state.state = 'running';
                this._state.pause = null;
                this._manual_stop_pending = false;
                await this._changed();
                if (!this._disposed) this._step(chat, 'Großer Lauf: fortgesetzt');
                return;
            }
            if (thread_changed) await this._changed();
        });
    }

    /** Record a manual stop until the matching idle event arrives. */
    async on_manual_stop(chat) {
        return this._enqueue(async () => {
            if (!this.bound(chat) || !this.active()) return;
            this._manual_stop_pending = true;
        });
    }

    /** Complete, continue, or pause after a chat becomes idle. */
    async on_idle(chat) {
        return this._enqueue(async () => {
            if (!this.bound(chat) || !this._state) return;
            const pause_reason = this._state.pause && this._state.pause.reason;
            if (this._state.state === 'paused' && ['prerequisite', 'staged'].includes(pause_reason)) {
                this._seen_busy = false;
                let rows;
                try { rows = await this._read_rows(chat); } catch (error) { if (!this._disposed) this._log(error); return; }
                if (this._disposed) return;
                let block;
                try { block = this._release_start_block(chat, rows); } catch (error) { this._log(error); return; }
                if (this._disposed || block) return;
                await this._start_release(chat, { rows, checked: true });
                return;
            }
            if (this._state.state !== 'running' || !this._seen_busy) return;
            if (this._manual_stop_pending) { await this._pause(chat, 'manual'); return; }
            const release = this._current();
            if (!release) return;
            let rows;
            try { rows = await this._read_rows(chat); } catch (error) { await this._pause(chat, 'error', error.message); return; }
            if (this._disposed) return;
            let active_agents;
            try { active_agents = chat.co_agents_active(); } catch (error) { await this._pause(chat, 'error', error.message); return; }
            const row = rows.find((item) => item.release === release.id);
            if (!row || !['umgesetzt', 'abgenommen'].includes(row.status) || active_agents !== 0) { await this._pause(chat, 'blocked'); return; }
            release.status = 'done';
            release.ended_at = this.now();
            if (Array.isArray(release.packages)) release.packages = release.packages.map((item) => item.status === 'parked' ? item : { ...item, status: 'done' });
            this._seen_busy = false;
            this._manual_stop_pending = false;
            this._step(chat, `Großer Lauf: ${release.id} fertig`);
            await this._changed();
            if (this._disposed) return;
            if (this._state.stop_after_current) {
                this._state.state = 'stopped';
                this._state.ended_at = this.now();
                this._state.pause = null;
                await this._changed();
                if (this._disposed) return;
                this._step(chat, 'Großer Lauf: beendet');
                this._notify('info', `Großer Lauf angehalten nach ${release.id}.`, []);
                return;
            }
            if (this._state.current + 1 < this._state.releases.length) {
                this._state.current++;
                await this._changed();
                if (this._disposed) return;
                await this._start_release(chat);
                return;
            }
            this._state.state = 'done';
            this._state.ended_at = this.now();
            this._state.pause = null;
            await this._changed();
            if (this._disposed) return;
            this._step(chat, 'Großer Lauf: fertig');
            this._notify('info', `Großer Lauf fertig: ${this._state.releases.length} Releases umgesetzt.`, []);
        });
    }

    /** Stop now when paused, or after the running release. */
    async request_stop() {
        return this._enqueue(async () => {
            if (!this.active()) { this._notify('info', 'Kein Großer Lauf aktiv.', []); return; }
            const release = this._current();
            if (this._state.state === 'running') {
                this._state.stop_after_current = true;
                await this._changed();
                if (this._disposed) return;
                this._notify('info', `Großer Lauf hält nach ${release ? release.id : 'dem aktuellen Release'} an.`, []);
                return;
            }
            this._state.state = 'stopped';
            this._state.pause = null;
            this._state.ended_at = this.now();
            this._step(this._binding, 'Großer Lauf: beendet');
            await this._changed();
            if (this._disposed) return;
            this._notify('info', `Großer Lauf angehalten nach ${release ? release.id : 'dem aktuellen Release'}.`, []);
        });
    }

    /** Load and mark an in-flight run interrupted after startup. */
    async activate() {
        return this._enqueue(async () => {
            let loaded;
            try { loaded = await this._wait('load', ({ signal }) => this.load({ signal })); } catch (error) {
                if (!this._disposed) this._log(error);
                return;
            }
            if (this._disposed) return;
            if (loaded === null || loaded === undefined) {
                const had_state = this._state !== null;
                this._state = null;
                this._binding = null;
                if (had_state) this._change();
                return;
            }
            let valid = false;
            try { valid = _valid_saved_state(loaded); } catch (error) { this._log(error); }
            if (!valid) {
                const had_state = this._state !== null;
                this._state = null;
                this._binding = null;
                if (had_state) this._change();
                this._log('Unknown or damaged big-run state; ignored');
                return;
            }
            this._state = copy(loaded);
            this._binding = null;
            this._seen_busy = false;
            this._manual_stop_pending = false;
            await this._changed({ persist: false });
            if (this._disposed || !['running', 'paused'].includes(this._state.state)) return;
            const release = this._current();
            this._state.state = 'interrupted';
            this._state.pause = { reason: 'restart', release: release.id, since: this.now(), detail: null, notified: true };
            await this._changed();
            if (this._disposed) return;
            this._step(null, 'Großer Lauf: angehalten (Neustart)');
            this._notify('warning', `Großer Lauf unterbrochen bei ${release.id}.`, ['Fortsetzen']);
        });
    }

    /** Resume the current run in the supplied chat. @returns {Promise<boolean>} */
    async resume(chat) {
        return this._enqueue(async () => {
            if (!this.active()) return false;
            this._binding = chat;
            if (this._state.state === 'interrupted' || this._state.state === 'paused' && this._state.pause?.reason === 'error' && this._current()?.status === 'running') {
                const release = this._current();
                try {
                    if (release.thread_id) await this._wait('stop_thread', ({ signal }) => chat.stop_thread(release.thread_id, { signal }));
                } catch (error) {
                    if (!this._disposed) await this._pause(chat, 'error', error.message);
                    return !this._disposed;
                }
                if (this._disposed) return false;
                release.thread_id = null;
                this._state.state = 'running';
                this._state.pause = null;
                this._seen_busy = false;
                this._manual_stop_pending = false;
                await this._changed();
                if (this._disposed) return false;
                try { await this._wait('begin', ({ signal }) => chat.begin(resume_text(release.id), { signal })); } catch (error) {
                    if (!this._disposed) await this._pause(chat, 'error', error.message);
                    return !this._disposed;
                }
                if (this._disposed) return false;
                this._step(chat, 'Großer Lauf: fortgesetzt');
                return true;
            }
            const reason = this._state.pause && this._state.pause.reason;
            if (['prerequisite', 'staged', 'error'].includes(reason)) {
                await this._start_release(chat);
                return !this._disposed;
            }
            if (['blocked', 'manual'].includes(reason)) {
                try { this._observe(chat.reveal()); } catch (error) { this._log(error); }
                return true;
            }
            return true;
        });
    }

    /** Store a package snapshot and immediately persist newly observed chat threads. */
    async record_packages(chat, packages) {
        return this._enqueue(async () => {
            if (!this.bound(chat) || !this.active()) return;
            const release = this._current();
            if (!release) return;
            const reason = this._state.pause && this._state.pause.reason;
            let thread_changed = false;
            if (release.status === 'running' && !['prerequisite', 'staged', 'error'].includes(reason)) {
                try {
                    const thread_id = chat.thread_id();
                    if (thread_id && thread_id !== release.thread_id) { release.thread_id = thread_id; thread_changed = true; }
                } catch (error) { this._log(error); }
            }
            const packages_changed = Array.isArray(packages) && packages.length > 0;
            if (packages_changed) release.packages = copy(packages);
            if (thread_changed) await this._persist();
            else if (packages_changed) this._schedule_save();
        });
    }

    /** Cancel pending saves and abort the active bounded wait. */
    dispose() {
        if (this._disposed) return this._queue.then(() => undefined);
        this._disposed = true;
        this._clear_save_timer();
        if (this._wait_controller) this._wait_controller.abort();
        this._binding = null;
        return this._queue.then(() => undefined, () => undefined);
    }

}

module.exports = { BigRun, start_text, resume_text };
