'use strict';

const assert = require('node:assert/strict');
const { ChatSession } = require('../src/session');

function make_session({ ui = {}, bigrun_timeout_ms } = {}) {
    const saved = [];
    const messages = [];
    const client = {
        create_thread: async () => ({ id: `thread-${saved.length}`, acceptedMessageId: `message-${saved.length}` }),
        send_message: async () => ({ acceptedMessageId: 'message-next' }),
        cancel: async () => {},
        messages: async () => [{ id: 'message-answer', content: 'STATUS: done' }],
    };
    const session = new ChatSession({
        client,
        agent: { name: 'A', agentId: 'a', coAgentId: 'c', coAgentName: 'minizilla' },
        limits: { pollInterval: 0.01, relayTimeout: 0 },
        store: { load: () => ({}), save: state => saved.push(state) },
        workspace: null,
        ui: { message: item => messages.push(item), status() {}, ...ui },
        ...(bigrun_timeout_ms === undefined ? {} : { bigrun_timeout_ms }),
    });
    session._brief = async body => ({ content: body, attachments: [], title: 'brief', snapshot: null });
    return { session, messages, saved };
}

function number(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function setup_answer_command(session) {
    let posted = false;
    session._post = async () => {
        if (posted) return { answer: [{ id: 'answer-2', content: 'finished' }], run: [], state: 'completed', duration_ms: 0, thread_id: 'main', baseline: null };
        posted = true;
        return {
            answer: [{ id: 'answer', content: '### ORCA: bigrun' }], run: [], state: 'completed',
            duration_ms: 0, thread_id: 'main', baseline: null,
        };
    };
    session._write_repo_files = async () => ({ files: [], warnings: [] });
    session._pending_questions = async () => [];
    session._answer_credits = () => {};
    session.refresh_credits = async () => {};
    session._build_relay = async () => ({ content: '', attachments: [] });
}

async function answer_bigrun(session, messages) {
    setup_answer_command(session);
    await session.send('run bigrun');
    return messages.find(item => item.role === 'step')?.text;
}

async function main() {
    const immediate = make_session();
    assert.equal(immediate.session.progress_source().job_open, false);
    const spawn = await immediate.session._execute({ action: 'spawn', body: 'TASK: T4 – x\nDo the work' });
    assert.equal(spawn.ok, true);
    const agent = immediate.session.progress_source().co_agents[0];
    assert.equal(agent.task, 'T4');
    assert.ok(number(agent.first_started_at));
    assert.ok(number(agent.started_at));
    assert.equal(immediate.session.progress_source().job_open, true);
    const copy = immediate.session.progress_source();
    copy.co_agents[0].task = 'changed';
    assert.equal(immediate.session.progress_source().co_agents[0].task, 'T4');

    const deferred = make_session();
    deferred.session.state.next_index = 2;
    deferred.session.state.co_agents.minizilla_1 = { state: 'working', thread_id: 'parent', message_id: 'parent-message' };
    const waiting = await deferred.session._execute({ action: 'spawn', body: 'AFTER: minizilla_1\nTASK: t7\nDo later' });
    assert.equal(waiting.ok, true);
    assert.equal(deferred.session.progress_source().co_agents[1].task, 'T7');
    assert.equal(deferred.session.progress_source().co_agents[1].state, 'waiting');
    assert.equal(deferred.session.progress_source().job_open, true);
    deferred.session.state.co_agents.minizilla_1.state = 'answered';
    deferred.session.answers.set('minizilla_1', { answer: [{ content: 'STATUS: done' }], run: [] });
    assert.deepEqual(await deferred.session._advance_waiting_spawns(), []);
    const launched = deferred.session.progress_source().co_agents[1];
    assert.equal(launched.state, 'working');
    assert.ok(number(launched.first_started_at));
    assert.ok(number(launched.started_at));

    const cancelling = make_session();
    await cancelling.session._execute({ action: 'spawn', body: 'TASK: T2\nDo work' });
    await cancelling.session._execute({ action: 'cancel', target: 'minizilla_1', body: '' });
    const cancelled_working = cancelling.session.progress_source().co_agents[0];
    assert.equal(cancelled_working.state, 'cancelled');
    assert.ok(number(cancelled_working.ended_at));
    assert.equal(cancelled_working.answered, false);

    const replied = make_session();
    await replied.session._execute({ action: 'spawn', body: 'TASK: T4\nDo work' });
    const record = replied.session.state.co_agents.minizilla_1;
    replied.session._run_state = async () => ({ state: 'completed', response_id: 'answer' });
    await replied.session._refresh_co_agents();
    const answered = replied.session.progress_source().co_agents[0];
    assert.equal(answered.state, 'answered');
    assert.equal(answered.answered, true);
    assert.ok(number(answered.ended_at));
    const ended_at = answered.ended_at;
    const stopped = await replied.session._execute({ action: 'stopzilla', body: '' });
    assert.equal(stopped.ok, true);
    const cancelled = replied.session.progress_source().co_agents[0];
    assert.equal(cancelled.state, 'cancelled');
    assert.equal(cancelled.answered, true);
    assert.equal(cancelled.ended_at, ended_at);
    assert.equal(record.relayed, record.message_id);
    assert.equal(replied.session.progress_source().job_open, false);

    const sendable = make_session();
    await sendable.session._execute({ action: 'spawn', body: 'TASK: T4\nDo work' });
    const send_record = sendable.session.state.co_agents.minizilla_1;
    sendable.session._run_state = async () => ({ state: 'completed', response_id: 'answer' });
    await sendable.session._refresh_co_agents();
    const first_started_at = send_record.first_started_at;
    const prior_started_at = send_record.started_at;
    await sendable.session._execute({ action: 'send', target: 'minizilla_1', body: 'Continue' });
    const restarted = sendable.session.progress_source().co_agents[0];
    assert.equal(restarted.first_started_at, first_started_at);
    assert.ok(number(restarted.started_at));
    assert.ok(restarted.started_at >= prior_started_at);
    assert.equal(restarted.ended_at, null);
    assert.equal(restarted.answered, false);

    const successful_bigrun = make_session({ ui: { bigrun: async () => ({ ok: true, line: 'bigrun: proposed 2 releases (0.29.0 – 0.30.0)' }) } });
    assert.equal(await answer_bigrun(successful_bigrun.session, successful_bigrun.messages), 'Relay: bigrun: proposed 2 releases (0.29.0 – 0.30.0)');
    assert.deepEqual(await successful_bigrun.session._execute({ action: 'bigrun' }), { ok: true, action: 'bigrun', line: 'bigrun: proposed 2 releases (0.29.0 – 0.30.0)' });
    const unavailable = make_session();
    assert.equal(await unavailable.session._execute({ action: 'bigrun' }).then(result => result.line), 'bigrun: not available');
    assert.equal(await answer_bigrun(unavailable.session, unavailable.messages), 'Relay: refused – bigrun: not available');

    const rejected = make_session({ ui: { bigrun: async () => { throw new Error('callback failed'); } } });
    assert.deepEqual(await rejected.session._execute({ action: 'bigrun' }), { ok: false, action: 'bigrun', line: 'bigrun: callback failed' });

    const timeout = make_session({ ui: { bigrun: () => new Promise(() => {}) }, bigrun_timeout_ms: 50 });
    const timeout_start = Date.now();
    const timeout_result = await timeout.session._execute({ action: 'bigrun' });
    assert.equal(timeout_result.line, 'bigrun: no answer within 5 s');
    assert.equal(timeout_result.ok, false);
    assert.ok(Date.now() - timeout_start < 1000);
    assert.equal(await answer_bigrun(timeout.session, timeout.messages), 'Relay: refused – bigrun: no answer within 5 s');

    let bigrun_signal;
    let entered;
    const entered_bigrun = new Promise(resolve => { entered = resolve; });
    const stopping = make_session({ ui: { bigrun: ({ signal }) => {
        bigrun_signal = signal;
        entered();
        return new Promise(() => {});
    } } });
    setup_answer_command(stopping.session);
    stopping.session.state.job_open = true;
    stopping.session.state.co_agents.running = { state: 'working', thread_id: 'worker', message_id: 'worker-message' };
    stopping.session.state.co_agents.answered = { state: 'answered', ended_at: 123, answered: true };
    const sending = stopping.session.send('run bigrun');
    await entered_bigrun;
    await stopping.session.stop();
    await sending;
    assert.equal(bigrun_signal.aborted, true);
    assert.equal(stopping.session.busy, false);
    assert.equal(stopping.session.stopping, true);
    assert.equal(stopping.session.state.job_open, true);
    const stopped_worker = stopping.session.progress_source().co_agents.find(item => item.id === 'running');
    assert.ok(number(stopped_worker.ended_at));
    assert.equal(stopped_worker.answered, false);
    const prior_answer = stopping.session.progress_source().co_agents.find(item => item.id === 'answered');
    assert.equal(prior_answer.ended_at, 123);
    assert.equal(prior_answer.answered, true);

    const state_defaults = make_session();
    state_defaults.session.load_state({ co_agents: {} });
    assert.equal(state_defaults.session.progress_source().job_open, false);
    state_defaults.session.new_chat();
    assert.equal(state_defaults.session.progress_source().job_open, false);
    assert.ok(Array.isArray(state_defaults.session.progress_source().co_agents));

    console.log('ok');
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
