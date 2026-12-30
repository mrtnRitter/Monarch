'use strict';

const assert = require('node:assert/strict');
const { BigRun, start_text, resume_text } = require('../src/bigrun');
const { build_progress } = require('../src/progress');

function mission(rows) {
    return [
        '| Release | Thema | Voraussetzung | Review | Status |',
        '|---|---|---|---|---|',
        ...rows.map(([id, topic, requires = '–', status = 'bereit']) => `| ${id} | ${topic} | ${requires} | B | ${status} |`)
    ].join('\n');
}

function harness(options = {}) {
    const events = {
        begins: [], stops: [], order: [], begin_signals: [], stop_signals: [], load_signals: [],
        save_signals: [], mission_signals: [], mission_repos: [], notifications: [], steps: [],
        changes: [], logs: [], reveals: 0, actions: [], saves: 0
    };
    let text = options.mission || mission([['0.29.0', 'Erster'], ['0.30.0', 'Zweiter']]);
    let thread = Object.hasOwn(options, 'thread_id') ? options.thread_id : 'thread-old';
    let staged = options.staged || 0;
    const mission_queue = [...(options.missions || [])];
    const chat = {
        repo: { name: 'repo', path: '/repo' }, agent_id: 'agent',
        thread_id: () => thread,
        staged_count: () => staged,
        co_agents_active: () => options.co_agents || 0,
        begin: async (message, { signal } = {}) => {
            events.order.push('begin');
            events.begins.push(message);
            events.begin_signals.push(signal);
            if (options.never_begin) return new Promise(() => {});
            if (options.late_begin) return new Promise((resolve) => setTimeout(() => { events.late_begin_aborted = signal.aborted; resolve(); }, options.late_begin_ms || 80));
        },
        stop_thread: async (id, { signal } = {}) => {
            events.order.push('stop');
            events.stops.push(id);
            events.stop_signals.push(signal);
            if (options.late_stop) return new Promise((resolve) => setTimeout(() => { events.late_stop_aborted = signal.aborted; resolve(); }, options.late_stop_ms || 80));
        },
        reveal: () => { events.reveals++; }
    };
    const run = new BigRun({
        load: async ({ signal } = {}) => {
            events.load_signals.push(signal);
            return options.load ? options.load({ signal }) : options.saved ?? null;
        },
        save: async (state, { signal } = {}) => {
            events.save_signals.push(signal);
            events.saves++;
            if (options.fail_save) throw new Error('save failed');
            return options.save ? options.save(state, { signal }) : (events.saved = state);
        },
        read_mission: async ({ signal, repo } = {}) => {
            events.mission_signals.push(signal);
            events.mission_repos.push(repo);
            if (options.read_mission) return options.read_mission({ signal, repo });
            return mission_queue.length ? mission_queue.shift() : text;
        },
        notify: options.notify || (async (kind, message, actions) => { events.notifications.push({ kind, message, actions }); return undefined; }),
        on_action: (action, instance) => events.actions.push([action, instance]),
        step: (_chat, message) => events.steps.push(message),
        on_change: options.on_change || ((state) => events.changes.push(state)),
        log: (message) => events.logs.push(message),
        now: (() => { let time = 100; return () => ++time; })(),
        timeout_ms: options.timeout_ms ?? 100, save_throttle_ms: options.save_throttle_ms ?? 10_000
    });
    return {
        run, chat, events,
        setMission: (value) => { text = value; },
        setThread: (value) => { thread = value; },
        setStaged: (value) => { staged = value; }
    };
}

function valid_saved_state() {
    return {
        version: 1, state: 'running', pause: null, stop_after_current: false,
        repo: 'repo', repo_path: '/repo', agent_id: 'agent', started_at: 1, ended_at: null,
        current: 0,
        releases: [{
            id: '0.29.0', name: 'A', requires: [], status: 'running', thread_id: null,
            started_at: 1, ended_at: null, packages: null
        }]
    };
}

async function main() {
    const ready = harness({ mission: mission([['0.29.0', 'A'], ['0.30.0', 'B']]) });
    assert.deepEqual(await ready.run.propose(ready.chat), {
        ok: true, line: 'bigrun: proposed 2 releases (0.29.0 – 0.30.0)',
        card: { count: 2, first: '0.29.0', last: '0.30.0' }
    });
    assert.deepEqual(ready.events.mission_repos[0], { name: 'repo', path: '/repo' });
    assert.ok(ready.events.mission_signals[0] instanceof AbortSignal);

    const planned = harness({ mission: mission([['0.32.0', 'C', '–', 'geplant']]) });
    assert.deepEqual(await planned.run.propose(planned.chat), {
        ok: false, line: 'bigrun: 0.32.0 is geplant', text: 'Großer Lauf startet nicht: 0.32.0 steht auf geplant.'
    });
    const unknown = harness({ mission: mission([['0.32.0', 'C', '–', '']]) });
    assert.deepEqual(await unknown.run.propose(unknown.chat), {
        ok: false, line: 'bigrun: 0.32.0 is unknown', text: 'Großer Lauf startet nicht: 0.32.0 steht auf unbekannt.'
    });
    const none = harness({ mission: mission([['0.29.0', 'A', '–', 'umgesetzt']]) });
    assert.deepEqual(await none.run.propose(none.chat), {
        ok: false, line: 'bigrun: no release is bereit', text: 'Großer Lauf startet nicht: Kein Release steht auf bereit.'
    });
    const unreadable = harness({ read_mission: async () => { throw new Error('missing'); } });
    assert.deepEqual(await unreadable.run.propose(unreadable.chat), {
        ok: false, line: 'bigrun: mission could not be read', text: 'Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.'
    });
    const unreadable_start = harness({ read_mission: async () => { throw new Error('missing'); } });
    await unreadable_start.run.start(unreadable_start.chat);
    assert.equal(unreadable_start.events.notifications[0].message, 'Großer Lauf startet nicht: docs/mission.md ist nicht lesbar.');

    const flow = harness();
    await flow.run.start(flow.chat);
    assert.equal(flow.run.chat, flow.chat);
    assert.equal(flow.run.bound(flow.chat), true);
    assert.equal(start_text('0.29.0'), 'Großer Lauf: Setze Release 0.29.0 laut `docs/mission.md` um. Frag nur bei einer Blockade.');
    assert.deepEqual(flow.events.begins, [start_text('0.29.0')]);
    assert.deepEqual(flow.events.steps.slice(0, 2), ['Großer Lauf: gestartet (2 Releases)', 'Großer Lauf: 0.29.0 gestartet']);
    assert.ok(flow.events.begin_signals[0] instanceof AbortSignal);
    assert.ok(flow.events.save_signals[0] instanceof AbortSignal);
    assert.equal(flow.run.state.releases[0].status, 'running');
    flow.chat.repo = { name: 'changed', path: '/changed' };
    await flow.run.on_idle(flow.chat);
    assert.equal(flow.run.state.current, 0, 'idle before busy is ignored');
    await flow.run.on_busy(flow.chat);
    flow.setMission(mission([['0.29.0', 'Erster', '–', 'umgesetzt'], ['0.30.0', 'Zweiter']]));
    await flow.run.on_idle(flow.chat);
    assert.equal(flow.run.state.current, 1);
    assert.deepEqual(flow.events.begins, [start_text('0.29.0'), start_text('0.30.0')]);
    assert.deepEqual(flow.events.mission_repos.at(-1), { name: 'repo', path: '/repo' });
    await flow.run.on_busy(flow.chat);
    flow.setMission(mission([['0.29.0', 'Erster', '–', 'umgesetzt'], ['0.30.0', 'Zweiter', '–', 'umgesetzt']]));
    await flow.run.on_idle(flow.chat);
    assert.equal(flow.run.state.state, 'done');
    assert.ok(flow.events.notifications.some((item) => item.message === 'Großer Lauf fertig: 2 Releases umgesetzt.'));

    const other_port_run = harness();
    await other_port_run.run.start(other_port_run.chat);
    const other_port = { ...other_port_run.chat, repo: { ...other_port_run.chat.repo } };
    const before_other = other_port_run.run.state;
    const changes_before_other = other_port_run.events.changes.length;
    const saves_before_other = other_port_run.events.saves;
    const steps_before_other = [...other_port_run.events.steps];
    assert.equal(other_port_run.run.bound(other_port), false);
    await other_port_run.run.on_busy(other_port);
    await other_port_run.run.on_idle(other_port);
    await other_port_run.run.record_packages(other_port, [{ id: 'T9', status: 'done' }]);
    assert.deepEqual(other_port_run.run.state, before_other);
    assert.equal(other_port_run.events.changes.length, changes_before_other);
    assert.equal(other_port_run.events.saves, saves_before_other);
    assert.deepEqual(other_port_run.events.steps, steps_before_other);

    const blocked = harness();
    await blocked.run.start(blocked.chat);
    await blocked.run.on_busy(blocked.chat);
    await blocked.run.on_idle(blocked.chat);
    assert.equal(blocked.run.state.pause.reason, 'blocked');
    assert.equal(blocked.events.notifications.filter((item) => item.kind === 'warning').length, 1);
    assert.equal(blocked.events.notifications[0].message, 'Großer Lauf angehalten: 0.29.0 wartet auf Deine Antwort.');
    assert.deepEqual(blocked.events.notifications[0].actions, ['Zum Chat']);
    await blocked.run.on_idle(blocked.chat);
    assert.equal(blocked.events.notifications.filter((item) => item.kind === 'warning').length, 1);
    await blocked.run.on_busy(blocked.chat);
    assert.equal(blocked.run.state.state, 'running');

    const manual = harness();
    await manual.run.start(manual.chat);
    await manual.run.on_busy(manual.chat);
    await manual.run.on_manual_stop(manual.chat);
    await manual.run.on_idle(manual.chat);
    assert.equal(manual.run.state.pause.reason, 'manual');
    assert.equal(manual.events.notifications.length, 0);

    const preq_initial = mission([['0.28.0', 'Basis', '–', 'umgesetzt'], ['0.29.0', 'A', '0.28.0']]);
    const preq_blocked = mission([['0.28.0', 'Basis', '–', 'geplant'], ['0.29.0', 'A', '0.28.0']]);
    const prerequisite = harness({ missions: [preq_initial, preq_blocked] });
    await prerequisite.run.start(prerequisite.chat);
    assert.equal(prerequisite.run.state.pause.reason, 'prerequisite');
    assert.equal(prerequisite.run.state.pause.detail, '0.28.0 (Status: geplant)');
    assert.equal(prerequisite.events.notifications[0].message, 'Großer Lauf angehalten: 0.29.0 braucht 0.28.0 (Status: geplant).');
    assert.deepEqual(prerequisite.events.steps, ['Großer Lauf: angehalten (Voraussetzung fehlt)']);
    prerequisite.setThread('t1');
    await prerequisite.run.on_busy(prerequisite.chat);
    assert.equal(prerequisite.run.state.releases[0].thread_id, null, 'busy during prerequisite pause does not bind a thread');
    const preq_pause = prerequisite.run.state.pause;
    const preq_notice_count = prerequisite.events.notifications.length;
    const preq_step_count = prerequisite.events.steps.length;
    await prerequisite.run.on_idle(prerequisite.chat);
    assert.deepEqual(prerequisite.run.state.pause, preq_pause);
    assert.equal(prerequisite.events.notifications.length, preq_notice_count);
    assert.equal(prerequisite.events.steps.length, preq_step_count);
    prerequisite.setMission(mission([['0.28.0', 'Basis', '–', 'umgesetzt'], ['0.29.0', 'A', '0.28.0']]));
    await prerequisite.run.on_busy(prerequisite.chat);
    await prerequisite.run.on_idle(prerequisite.chat);
    assert.equal(prerequisite.run.state.state, 'running');
    assert.equal(prerequisite.run.state.pause, null);
    assert.equal(prerequisite.events.begins.length, 1);
    assert.equal(prerequisite.events.notifications.length, preq_notice_count);

    const staged = harness({ staged: 1 });
    await staged.run.start(staged.chat);
    assert.equal(staged.run.state.pause.reason, 'staged');
    assert.equal(staged.events.notifications[0].message, 'Großer Lauf angehalten: Im Chat von 0.29.0 sind noch Dateien bereitgehalten.');
    staged.setThread('t1');
    await staged.run.on_busy(staged.chat);
    assert.equal(staged.run.state.releases[0].thread_id, null, 'busy during staged pause does not bind a thread');
    const staged_pause = staged.run.state.pause;
    const staged_notices = staged.events.notifications.length;
    const staged_steps = staged.events.steps.length;
    await staged.run.on_idle(staged.chat);
    assert.deepEqual(staged.run.state.pause, staged_pause);
    assert.equal(staged.events.notifications.length, staged_notices);
    assert.equal(staged.events.steps.length, staged_steps);
    staged.setStaged(0);
    await staged.run.on_busy(staged.chat);
    await staged.run.on_idle(staged.chat);
    assert.equal(staged.run.state.state, 'running');
    assert.equal(staged.run.state.pause, null);
    assert.equal(staged.events.begins.length, 1);
    assert.equal(staged.events.notifications.length, staged_notices);

    const timeout = harness({ late_begin: true, timeout_ms: 25, late_begin_ms: 60 });
    await timeout.run.start(timeout.chat);
    assert.equal(timeout.run.state.state, 'paused');
    assert.equal(timeout.run.state.pause.reason, 'error');
    assert.equal(timeout.events.begins.length, 1);
    assert.deepEqual(timeout.events.steps, ['Großer Lauf: angehalten (Fehler)']);
    assert.match(timeout.events.notifications[0].message, /Zeitlimit überschritten/);
    assert.doesNotMatch(timeout.events.notifications[0].message, /timeout/);
    await new Promise((resolve) => setTimeout(resolve, 70));
    assert.equal(timeout.events.late_begin_aborted, true);
    assert.equal(timeout.run.state.pause.reason, 'error');
    assert.equal(timeout.events.begins.length, 1);

    const error_resume = harness();
    await error_resume.run.start(error_resume.chat);
    error_resume.setThread('t1');
    await error_resume.run.on_busy(error_resume.chat);
    error_resume.run.read_mission = async () => { throw new Error('read failed'); };
    await error_resume.run.on_idle(error_resume.chat);
    assert.equal(error_resume.run.state.pause.reason, 'error');
    assert.equal(error_resume.run.state.releases[0].status, 'running');
    assert.equal(error_resume.events.notifications.at(-1).message, 'Großer Lauf angehalten: 0.29.0 konnte nicht starten (Fehler).');
    await error_resume.run.resume(error_resume.chat);
    assert.deepEqual(error_resume.events.order.slice(-2), ['stop', 'begin']);
    assert.deepEqual(error_resume.events.stops, ['t1']);
    assert.deepEqual(error_resume.events.begins.slice(-1), [resume_text('0.29.0')]);

    const failed_first_begin = harness();
    const begin_once = failed_first_begin.chat.begin.bind(failed_first_begin.chat);
    let fail_begin = true;
    failed_first_begin.chat.begin = async (...args) => {
        if (fail_begin) { fail_begin = false; throw new Error('begin failed'); }
        return begin_once(...args);
    };
    await failed_first_begin.run.start(failed_first_begin.chat);
    assert.equal(failed_first_begin.run.state.releases[0].status, 'open');
    assert.equal(failed_first_begin.run.state.releases[0].started_at, null);
    await failed_first_begin.run.resume(failed_first_begin.chat);
    assert.deepEqual(failed_first_begin.events.begins, [start_text('0.29.0')]);

    const never_notify = harness({ notify: () => new Promise(() => {}) });
    await never_notify.run.start(never_notify.chat);
    await never_notify.run.on_busy(never_notify.chat);
    never_notify.setMission(mission([['0.29.0', 'Erster', '–', 'umgesetzt'], ['0.30.0', 'Zweiter']]));
    await never_notify.run.on_idle(never_notify.chat);
    assert.equal(never_notify.run.state.current, 1);

    const stop = harness();
    await stop.run.start(stop.chat);
    await stop.run.request_stop();
    await stop.run.on_busy(stop.chat);
    stop.setMission(mission([['0.29.0', 'Erster', '–', 'umgesetzt'], ['0.30.0', 'Zweiter']]));
    await stop.run.on_idle(stop.chat);
    assert.equal(stop.run.state.state, 'stopped');
    assert.equal(stop.events.begins.length, 1);

    const saved = { ...flow.run.state, state: 'running', current: 0, pause: null, releases: flow.run.state.releases.map((release) => ({ ...release, status: 'running', thread_id: 'old-thread' })) };
    const restart = harness({ saved });
    await restart.run.activate();
    assert.equal(restart.run.state.state, 'interrupted');
    assert.ok(restart.events.notifications.some((item) => item.actions.includes('Fortsetzen')));
    await restart.run.resume(restart.chat);
    assert.equal(resume_text('0.29.0'), 'Großer Lauf: Setze Release 0.29.0 laut `docs/mission.md` fort. Der vorige Chat wurde unterbrochen; nicht übernommene Lieferungen fehlen. Gleiche `.agent/tasks.md` mit dem Repo ab.');
    assert.deepEqual(restart.events.stops, ['old-thread']);
    assert.deepEqual(restart.events.begins, [resume_text('0.29.0')]);
    assert.deepEqual(restart.events.order.slice(-2), ['stop', 'begin']);
    assert.deepEqual(restart.events.steps.slice(-1), ['Großer Lauf: fortgesetzt']);
    assert.ok(restart.events.stop_signals[0] instanceof AbortSignal);

    const valid_saved = valid_saved_state();
    const missing_top_level = ['version', 'state', 'pause', 'stop_after_current', 'repo', 'repo_path', 'agent_id', 'started_at', 'ended_at', 'current', 'releases'];
    const invalid_states = missing_top_level.map((key) => {
        const state = structuredClone(valid_saved);
        delete state[key];
        return state;
    });
    for (const key of ['id', 'name', 'requires', 'status', 'thread_id', 'started_at', 'ended_at', 'packages']) {
        const state = structuredClone(valid_saved);
        delete state.releases[0][key];
        invalid_states.push(state);
    }
    invalid_states.push(
        { ...valid_saved, releases: [] },
        { ...valid_saved, current: 1 },
        { ...valid_saved, state: 'invalid' },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], status: 'invalid' }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], requires: ['bad', 1] }] },
        ...['release', 'since', 'detail', 'notified'].map((key) => {
            const pause = { reason: 'blocked', release: '0.29.0', since: 1, detail: null, notified: true };
            delete pause[key];
            return { ...valid_saved, pause };
        }),
        { ...valid_saved, pause: { reason: 'invalid', release: '0.29.0', since: 1, detail: null, notified: true } },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ id: 'T1', name: 'A', status: 'invalid', who: null, since: null, duration_ms: null, agents: [] }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ id: 'T1', name: 'A', status: 'open', who: null, since: null, duration_ms: null }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ id: 'T1', name: 'A', status: 'open', who: null, since: null, duration_ms: null, agents: [null] }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{}] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [] }] }
    );
    const package_template = { id: 'T1', name: 'Task', status: 'open', who: null, since: null, duration_ms: null, agents: [] };
    const agent_template = { id: 'worker_1', role: 'Worker', status: 'open', started_at: null, ended_at: null };
    for (const key of Object.keys(package_template)) {
        const item = structuredClone(package_template);
        delete item[key];
        invalid_states.push({ ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [item] }] });
    }
    for (const key of Object.keys(agent_template)) {
        const agent = structuredClone(agent_template);
        delete agent[key];
        invalid_states.push({ ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, agents: [agent] }] }] });
    }
    invalid_states.push(
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, who: 1 }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, since: 'now' }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, duration_ms: '1' }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, agents: [{ ...agent_template, role: 'unknown' }] }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, agents: [{ ...agent_template, started_at: '1' }] }] }] },
        { ...valid_saved, releases: [{ ...valid_saved.releases[0], packages: [{ ...package_template, agents: [{ ...agent_template, ended_at: '1' }] }] }] }
    );
    for (const invalid of invalid_states) {
        const damaged = harness({ saved: invalid });
        await damaged.run.activate();
        assert.equal(damaged.run.state, null);
        assert.equal(damaged.events.logs.length, 1);
    }
    for (const load of [async () => null, async () => undefined]) {
        const missing = harness({ load });
        await missing.run.activate();
        assert.equal(missing.run.state, null);
        assert.equal(missing.events.logs.length, 0);
    }

    const stop_timeout = harness({
        load: async () => ({ ...valid_saved, state: 'running', releases: [{ ...valid_saved.releases[0], thread_id: 'old-thread' }] }),
        late_stop: true, timeout_ms: 25, late_stop_ms: 60
    });
    await stop_timeout.run.activate();
    await stop_timeout.run.resume(stop_timeout.chat);
    assert.ok(stop_timeout.events.stop_signals[0] instanceof AbortSignal);
    assert.equal(stop_timeout.run.state.pause.reason, 'error');
    await new Promise((resolve) => setTimeout(resolve, 70));
    assert.equal(stop_timeout.events.late_stop_aborted, true);
    assert.equal(stop_timeout.events.begins.length, 0);

    const failed_resume_stop = harness({
        load: async () => ({ ...valid_saved_state(), releases: [{ ...valid_saved_state().releases[0], thread_id: 'old-thread' }] })
    });
    await failed_resume_stop.run.activate();
    let fail_stop_once = true;
    failed_resume_stop.chat.stop_thread = async thread_id => {
        failed_resume_stop.events.order.push('stop');
        failed_resume_stop.events.stops.push(thread_id);
        if (fail_stop_once) { fail_stop_once = false; throw new Error('stop failed'); }
    };
    await failed_resume_stop.run.resume(failed_resume_stop.chat);
    assert.equal(failed_resume_stop.run.state.pause.reason, 'error');
    assert.equal(failed_resume_stop.run.state.releases[0].thread_id, 'old-thread');
    assert.deepEqual(failed_resume_stop.events.begins, []);
    await failed_resume_stop.run.resume(failed_resume_stop.chat);
    assert.deepEqual(failed_resume_stop.events.order.slice(-2), ['stop', 'begin']);
    assert.deepEqual(failed_resume_stop.events.begins, [resume_text('0.29.0')]);

    const failed_resume_begin = harness({
        load: async () => ({ ...valid_saved_state(), releases: [{ ...valid_saved_state().releases[0], thread_id: 'old-thread' }] })
    });
    await failed_resume_begin.run.activate();
    const begin_once_on_resume = failed_resume_begin.chat.begin.bind(failed_resume_begin.chat);
    let fail_resume_begin_once = true;
    failed_resume_begin.chat.begin = async (...args) => {
        if (fail_resume_begin_once) { fail_resume_begin_once = false; throw new Error('resume begin failed'); }
        return begin_once_on_resume(...args);
    };
    await failed_resume_begin.run.resume(failed_resume_begin.chat);
    assert.equal(failed_resume_begin.run.state.pause.reason, 'error');
    assert.equal(failed_resume_begin.run.state.releases[0].thread_id, null);
    assert.deepEqual(failed_resume_begin.events.begins, []);
    await failed_resume_begin.run.resume(failed_resume_begin.chat);
    assert.deepEqual(failed_resume_begin.events.begins, [resume_text('0.29.0')]);

    const progress_run = harness();
    await progress_run.run.start(progress_run.chat);
    const built = build_progress({
        tasks: [{ id: 'T1', name: 'Task', status: 'läuft' }],
        source: { co_agents: [] }, now: 100,
        bigrun: { started_at: 1, current: 0, pause: null, releases: [{
            id: '0.29.0', name: 'A', status: 'running', started_at: 1, ended_at: null, packages: null
        }] }
    });
    await progress_run.run.record_packages(progress_run.chat, built.packages);
    const round_tripped = JSON.parse(JSON.stringify(progress_run.events.saved));
    const reloaded_progress = harness({ saved: round_tripped });
    await reloaded_progress.run.activate();
    assert.equal(reloaded_progress.run.state.state, 'interrupted');

    const tracked = harness({ thread_id: null });
    await tracked.run.start(tracked.chat);
    const changes_before_packages = tracked.events.changes.length;
    await tracked.run.record_packages(tracked.chat, [{ id: 'T1', status: 'open' }]);
    tracked.setThread('t1');
    await tracked.run.record_packages(tracked.chat, []);
    assert.equal(tracked.run.state.releases[0].thread_id, 't1');
    assert.deepEqual(tracked.events.saved.releases[0].thread_id, 't1');
    assert.deepEqual(tracked.run.state.releases[0].packages, [{ id: 'T1', status: 'open' }]);
    assert.equal(tracked.events.changes.length, changes_before_packages);
    await tracked.run.dispose();
    assert.equal(tracked.run._save_timer, null);

    const dispose_wait = harness({ never_begin: true, timeout_ms: 5000 });
    const starting = dispose_wait.run.start(dispose_wait.chat);
    while (!dispose_wait.events.begin_signals.length) await new Promise((resolve) => setImmediate(resolve));
    const before_dispose = dispose_wait.run.state;
    await dispose_wait.run.dispose();
    await starting;
    assert.equal(dispose_wait.events.begin_signals[0].aborted, true);
    assert.deepEqual(dispose_wait.run.state, before_dispose);
    const output_counts = [dispose_wait.events.notifications.length, dispose_wait.events.steps.length, dispose_wait.events.changes.length, dispose_wait.events.saves];
    await dispose_wait.run.start(dispose_wait.chat);
    await dispose_wait.run.on_busy(dispose_wait.chat);
    await dispose_wait.run.on_idle(dispose_wait.chat);
    await dispose_wait.run.record_packages(dispose_wait.chat, [{ id: 'T1', status: 'done' }]);
    assert.deepEqual(dispose_wait.run.state, before_dispose);
    assert.deepEqual([dispose_wait.events.notifications.length, dispose_wait.events.steps.length, dispose_wait.events.changes.length, dispose_wait.events.saves], output_counts);
    assert.equal(dispose_wait.run.chat, null);

    const failed_save = harness({ fail_save: true });
    await failed_save.run.start(failed_save.chat);
    assert.equal(failed_save.run.state.state, 'running');
    assert.ok(failed_save.events.logs.some((message) => message === 'save failed'));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
