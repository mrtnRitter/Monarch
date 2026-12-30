'use strict';

const assert = require('node:assert/strict');
const { build_progress, median, round_eta, worker_parallelism } = require('../src/progress');

const minute = 60_000;
const now = Date.UTC(2026, 0, 1, 12, 0, 0);

function task(id, status = 'offen') {
    return { id, name: `Paket ${id}`, status };
}

function agent(id, task_id, fields = {}) {
    return {
        id, task: task_id, role: 'worker', state: 'working', started_at: now - 10 * minute,
        first_started_at: now - 10 * minute, ended_at: null, answered: false, ...fields
    };
}

function source(co_agents, job_open = true) {
    return { job_open, co_agents };
}

function build(tasks, co_agents, options = {}) {
    return build_progress({ tasks, source: source(co_agents, options.job_open ?? true), now, bigrun: options.bigrun ?? null });
}

assert.equal(build([task('T1'), task('T2')], [agent('a', 'T1')]), null);
assert.equal(build([task('T1'), task('T2'), task('T3')], [agent('a', 'T1')], { job_open: false }), null);
assert.ok(build([task('T1'), task('T2'), task('T3')], []), 'an open release job shows progress before a co-agent starts');

const precedence = build([task('T1', 'fertig'), task('T2', 'geparkt'), task('T3', 'Prüfung')], [
    agent('reviewer', 'T1', { role: 'reviewer' }),
    agent('worker', 'T2'),
    agent('reviewer-2', 'T3', { role: 'review', started_at: now - 2 * minute }),
    agent('worker-2', 'T3', { started_at: now - minute })
]);
assert.equal(precedence.packages[0].status, 'done');
assert.equal(precedence.packages[1].status, 'parked');
assert.equal(precedence.packages[2].status, 'review');
assert.equal(precedence.packages[2].who, 'reviewer-2');
assert.equal(precedence.packages[2].since, now - 2 * minute);

const answered_only = build([task('T1', 'offen'), task('T2'), task('T3')], [
    agent('answered', 'T1', { state: 'idle', answered: true, started_at: now - 8 * minute })
]);
assert.equal(answered_only.packages[0].status, 'run');
assert.equal(answered_only.packages[0].since, null);
assert.equal(answered_only.packages[1].status, 'open');
const no_agent = build([task('T1'), task('T2'), task('T3')], [agent('elsewhere', 'T99')]);
assert.equal(no_agent.packages[0].status, 'open');
assert.deepEqual(answered_only.packages[0].agents.map(item => item.status), ['done']);

const agent_states = build([task('T1'), task('T2'), task('T3')], [
    agent('cancelled-answer', 'T1', { state: 'cancelled', answered: true }),
    agent('waiting', 'T2', { state: 'waiting' })
]);
assert.equal(agent_states.packages[0].agents[0].status, 'done');
assert.equal(agent_states.packages[1].agents[0].status, 'open');
const stale_answer_state = build([task('T1'), task('T2'), task('T3')], [
    agent('answered-working', 'T1', { state: 'working', answered: true }),
    agent('answered-waiting', 'T2', { state: 'waiting', answered: true })
]);
assert.deepEqual(stale_answer_state.packages.slice(0, 2).map(item => item.agents[0].status), ['done', 'done']);

const timed = build([task('T1', 'fertig'), task('T2'), task('T3')], [
    agent('early', 'T1', { state: 'idle', answered: true, first_started_at: now - 30 * minute, ended_at: now - 10 * minute }),
    agent('late', 'T1', { state: 'idle', answered: true, first_started_at: now - 20 * minute, ended_at: now - 5 * minute }),
    agent('no-first-start', 'T1', { state: 'idle', answered: true, first_started_at: null, ended_at: now - minute })
]);
assert.equal(timed.packages[0].duration_ms, 29 * minute);
assert.deepEqual(timed.packages[0].agents.map(item => item.id), ['early', 'late', 'no-first-start']);

assert.equal(median([10, 20]), 15);
assert.equal(round_eta(0), 0);
assert.equal(round_eta(1), 5);
assert.equal(round_eta(22.5), 25);
const eta_source = [
    agent('done-1', 'T1', { role: 'review', state: 'idle', answered: true, first_started_at: now - 30 * minute, ended_at: now - 20 * minute }),
    agent('done-2', 'T2', { role: 'contract', state: 'idle', answered: true, first_started_at: now - 20 * minute, ended_at: now }),
    agent('worker-a', 'T3', { started_at: now - 20 * minute, first_started_at: now - 20 * minute }),
    agent('worker-b', 'T3', { started_at: now - 20 * minute, first_started_at: now - 20 * minute })
];
const eta_tasks = [task('T1', 'fertig'), task('T2', 'fertig'), task('T3'), task('T4'), task('T5')];
const eta_model = build(eta_tasks, eta_source);
assert.equal(eta_model.eta_min, 25);
assert.equal(worker_parallelism(eta_source, now), 2);
assert.equal(build([task('T1'), task('T2'), task('T3')], eta_source.slice(0, 2)).eta_min, null);
assert.equal(build([task('T1', 'fertig'), task('T2'), task('T3')], eta_source.slice(0, 1)).eta_min, null);
assert.equal(build([task('T1', 'fertig'), task('T2', 'fertig'), task('T3', 'fertig')], eta_source.slice(0, 2)).eta_min, 0);
assert.equal(worker_parallelism([
    agent('review', 'T1', { role: 'reviewer' }),
    agent('worker', 'T2', { started_at: now - minute, first_started_at: now - minute })
], now), 1);
assert.equal(worker_parallelism([agent('worker', 'T1', { started_at: now - 3 * minute, first_started_at: now - 3 * minute })], now), 1);
assert.equal(worker_parallelism([
    agent('partial-done', 'T1', { started_at: now - 20 * minute, ended_at: now - 5 * minute }),
    agent('partial-live', 'T2', { started_at: now - 10 * minute })
], now), 1.25, 'overlapping intervals use total worker time divided by their union');

const bigrun = {
    started_at: now - 80 * minute,
    current: 1,
    pause: null,
    releases: [
        { id: '0.28.0', name: 'Erster', status: 'done', started_at: now - 80 * minute, ended_at: now - 20 * minute, packages: [{ id: 'x' }] },
        { id: '0.29.0', name: 'Aktuell', status: 'running', started_at: now - 10 * minute, ended_at: null, packages: null },
        { id: '0.30.0', name: 'Nächster', status: 'open', started_at: null, ended_at: null, packages: null },
        { id: '0.31.0', name: 'Letzter', status: 'open', started_at: null, ended_at: null, packages: null }
    ]
};
const live_tasks = [task('T1', 'fertig'), task('T2', 'fertig'), task('T3'), task('T4')];
const live_agents = [
    agent('release-done-1', 'T1', { role: 'review', state: 'idle', answered: true, first_started_at: now - 30 * minute, ended_at: now - 20 * minute }),
    agent('release-done-2', 'T2', { role: 'contract', state: 'idle', answered: true, first_started_at: now - 20 * minute, ended_at: now - 10 * minute }),
    agent('release-worker-a', 'T3', { started_at: now - 10 * minute, first_started_at: now - 10 * minute }),
    agent('release-worker-b', 'T4', { started_at: now - 10 * minute, first_started_at: now - 10 * minute })
];
const bigrun_model = build(live_tasks, live_agents, { bigrun });
assert.equal(bigrun_model.mode, 'bigrun');
const empty_live = build([], [], { bigrun });
assert.deepEqual(empty_live.packages, []);
assert.equal(empty_live.total, 0);
assert.equal(empty_live.run.total, 4);
assert.equal(bigrun_model.run.total, 4);
assert.equal(bigrun_model.run.eta_min, 130);
assert.equal(bigrun_model.run.releases[0].status, 'done');
assert.deepEqual(bigrun_model.run.releases[0].packages, [{ id: 'x' }]);
assert.equal(bigrun_model.run.releases[1].status, 'run');
assert.equal(bigrun_model.run.releases[2].status, 'open');
assert.equal(bigrun_model.run.releases[0].package_count, 1);
assert.equal(bigrun_model.run.releases[0].duration_ms, 60 * minute);
assert.equal(bigrun_model.run.releases[1].package_count, 4);
assert.equal(bigrun_model.run.releases[1].packages.length, 4);
assert.equal(empty_live.run.releases[1].package_count, null);
assert.equal(empty_live.run.releases[1].packages, null);
assert.equal(bigrun_model.fill, (1 + 2 / 4) / 4);

const paused = build(live_tasks, live_agents, {
    bigrun: { ...bigrun, pause: { reason: 'manual' } }
});
assert.equal(paused.release.blocked, true);
assert.equal(paused.run.releases[1].status, 'blocked');
assert.equal(paused.eta_min, 10);

console.log('progress tests passed');
