'use strict';

const assert = require('node:assert/strict');
const { ChatSession, StopRequested } = require('../src/session');

function make_session({ state = {}, limits = {}, client = {}, progress_timeout_ms = 25, sleep = async () => {} } = {}) {
    const creates = [];
    const uploads = [];
    const api = {
        create_thread: async (agent_id, content, title, attachments) => {
            const thread = { id: `thread-${creates.length + 1}`, acceptedMessageId: `accepted-${creates.length + 1}` };
            creates.push({ agent_id, content, title, attachments, thread });
            return thread;
        },
        send_message: async thread_id => ({ acceptedMessageId: `sent-${thread_id}` }),
        message_status: async () => ({ status: 'running', hasAgentResponse: false }),
        messages: async () => [],
        events: async () => null,
        upload_temporary_file: async (name, data) => {
            uploads.push({ name, data: Buffer.from(data) });
            return `upload-${uploads.length}`;
        },
        ...client,
    };
    const session = new ChatSession({
        client: api,
        agent: {
            name: 'parent', agentId: 'parent-agent', coAgentId: 'worker-agent', coAgentName: 'worker',
            roles: { code: { agentId: 'worker-agent', name: 'worker' } },
        },
        limits: { relayTimeout: 0, relayDiff: 'inline', pollInterval: 0, ...limits },
        store: { load: () => state, save() {} },
        workspace: {},
        ui: { message() {}, status() {} },
        sleep,
        progress_timeout_ms,
    });
    session._accepted_id = async (thread_id, accepted) => accepted.acceptedMessageId || `accepted-${thread_id}`;
    return { session, api, creates, uploads };
}

async function with_fake_clock(start, callback) {
    const original = Date.now;
    let now = start;
    Date.now = () => now;
    try {
        await callback(() => now, value => { now = value; }, amount => { now += amount; });
    } finally {
        Date.now = original;
    }
}

async function test_agent_timeout_extends_relay_timeout() {
    await with_fake_clock(10_000, async (now, set_now, advance) => {
        const { session } = make_session({
            state: { co_agents: { worker_1: { state: 'working', thread_id: 'worker-thread', message_id: 'worker-message', timeout: 1800 } } },
            limits: { relayTimeout: 600 },
        });
        let relay_at = null;
        session._refresh_co_agents = async () => {};
        session._advance_waiting_spawns = async () => [];
        session._is_urgent = async () => false;
        session._tick = async () => {
            advance(1000);
            if (now() - 10_000 === 601_000) assert.equal(relay_at, null, 'relay returned at 601 seconds');
        };
        session._build_relay = async (fresh, pending, results, timed_out) => {
            relay_at = now() - 10_000;
            assert.equal(timed_out, true);
            assert.deepEqual(pending, ['worker_1']);
            return { content: 'timeout relay', attachments: [] };
        };
        await session._relay_wait([]);
        assert.equal(relay_at, 1_800_000, 'the per-agent timeout should set the relay limit to 1800 seconds');
    });
}

async function test_zero_relay_timeout_has_no_limit() {
    await with_fake_clock(0, async (now, _set_now, advance) => {
        const { session } = make_session({
            state: { co_agents: { worker_1: { state: 'working', thread_id: 'worker-thread', message_id: 'worker-message', timeout: 1 } } },
            limits: { relayTimeout: 0 },
        });
        let timed_out = null;
        session._refresh_co_agents = async () => {
            if (now() >= 10_000) session.state.co_agents.worker_1.state = 'answered';
        };
        session._advance_waiting_spawns = async () => [];
        session._is_urgent = async () => false;
        session._tick = async () => advance(1000);
        session._build_relay = async (_fresh, _pending, _results, timeout) => {
            timed_out = timeout;
            return { content: 'completed relay', attachments: [] };
        };
        await session._relay_wait([]);
        assert.equal(now(), 10_000);
        assert.equal(timed_out, false, 'relayTimeout 0 must not use the co-agent timeout as a limit');
    });
}

async function test_review_diff_filter_and_default_limit() {
    async function relay_for(review) {
        const { session } = make_session({ state: { co_agents: { worker_1: { state: 'answered', review } } } });
        const file = { path: 'answer.txt', data: 'new\n', base: { data: 'old\n', kind: 'existing' } };
        session.staged_outputs.set('worker_1', { files: [file] });
        session._forward = async () => '## worker_1 (answered)\nSTATUS: done';
        const relay = await session._build_relay(['worker_1'], [], [], false);
        return { relay, file, session };
    }

    const review_a = await relay_for('A');
    assert.match(review_a.relay.content, /diffs: not shown \(REVIEW: A\), use inspect if needed/);
    assert.doesNotMatch(review_a.relay.content, /^--- /m);
    assert.equal(Object.hasOwn(review_a.file, 'base'), false, 'REVIEW: A must discard the staged base');

    for (const review of ['B', null]) {
        const ordinary = await relay_for(review);
        assert.match(ordinary.relay.content, /^--- answer\.txt \(staged by worker_1/m);
        assert.equal(Object.hasOwn(ordinary.file, 'base'), false);
    }

    const { session, uploads } = make_session({ state: { co_agents: { worker_1: { state: 'answered' } } } });
    session.staged_outputs.set('worker_1', { files: [{ path: 'large.txt', data: 'x'.repeat(17_000), base: { data: '', kind: 'new file' } }] });
    session._forward = async () => '## worker_1 (answered)\nSTATUS: done';
    const relay = await session._build_relay(['worker_1'], [], [], false);
    assert.equal(uploads.length, 1, 'the default inline diff budget should be 16 KB');
    assert.match(relay.content, /diff for large\.txt attached \(too large\)/);
}

function working_agent({ started_at = Date.now() - 125_000 } = {}) {
    return { state: 'working', thread_id: 'worker-thread', message_id: 'worker-message', first_message_id: 'worker-message', started_at };
}

async function test_progress_is_always_readable() {
    const disabled = make_session({ state: { co_agents: { worker_1: working_agent() } } });
    disabled.session.events_disabled = true;
    let relay = await disabled.session._build_relay([], ['worker_1'], [], true);
    assert.match(relay.content, /progress \(working co-agents\):\n- worker_1: working 2 min, steps not readable/);

    const unreadable = make_session({
        state: { co_agents: { worker_1: working_agent() } },
        client: { events: async () => { throw new Error('events unavailable'); } },
    });
    relay = await unreadable.session._build_relay([], ['worker_1'], [], true);
    assert.match(relay.content, /- worker_1: working 2 min, steps not readable/);

    const never = make_session({
        state: { co_agents: { worker_1: working_agent({ started_at: Date.now() - 61_000 }) } },
        client: { events: () => new Promise(() => {}) },
        progress_timeout_ms: 25,
    });
    const started = Date.now();
    relay = await never.session._build_relay([], ['worker_1'], [], true);
    assert.ok(Date.now() - started < 500, 'a never-resolving progress read exceeded its bounded query time');
    assert.match(relay.content, /- worker_1: working 1 min, steps not readable/);

    const no_start = make_session({ state: { co_agents: { worker_1: { ...working_agent(), started_at: undefined } } } });
    no_start.session.events_disabled = true;
    relay = await no_start.session._build_relay([], ['worker_1'], [], true);
    assert.match(relay.content, /- worker_1: working, steps not readable/);
    assert.doesNotMatch(relay.content, /working undefined min/);

    const readable = make_session({
        state: { co_agents: { worker_1: working_agent({ started_at: Date.now() }) } },
        client: { events: async () => [
            { sequence: 1, eventName: 'RUN_STARTED', dataJson: JSON.stringify({ threadRunId: 'run-1' }) },
            { sequence: 2, eventName: 'RUN_INTENT', dataJson: JSON.stringify({ threadRunId: 'run-1', tool_call_id: 'call-1', intent: 'Editing files' }) },
        ] },
    });
    relay = await readable.session._build_relay([], ['worker_1'], [], true);
    assert.match(relay.content, /- worker_1: 1 steps, last: Editing files/);

    const waiting = make_session({
        state: {
            co_agents: {
                worker_1: working_agent(),
                worker_2: { state: 'waiting', pending_spawn: { dependencies: ['worker_1', 'worker_3'] } },
            },
        },
    });
    waiting.session.events_disabled = true;
    relay = await waiting.session._build_relay([], ['worker_1', 'worker_2'], [], true);
    assert.match(relay.content, /- worker_2: waiting for worker_1, worker_3/);
    assert.match(relay.content, /progress \(working co-agents\):/);
    assert.equal(waiting.session.progress_timeout_ms, 25);
}

async function test_started_at_is_set_for_spawn_send_and_dependent_launch() {
    const { session } = make_session();
    const spawned = await session._execute({ action: 'spawn', body: 'Start work' });
    assert.equal(spawned.ok, true);
    assert.ok(Number.isFinite(session.state.co_agents.worker_1.started_at));

    session.state.co_agents.worker_1.state = 'working';
    const sent = await session._execute({ action: 'send', target: 'worker_1', body: 'Continue' });
    assert.equal(sent.ok, true);
    assert.ok(Number.isFinite(session.state.co_agents.worker_1.started_at));

    const dependent = {
        state: 'waiting',
        pending_spawn: { body: 'Dependent work', dependencies: [], attachment_ids: {} },
    };
    session.state.co_agents.worker_2 = dependent;
    await session._launch_spawn('worker_2', dependent.pending_spawn);
    assert.equal(dependent.state, 'working');
    assert.ok(Number.isFinite(dependent.started_at));
}

function answer_with_commands(commands) {
    return {
        answer: [{ role: 'assistant', content: commands }], run: [], state: 'completed',
        duration_ms: 1, thread_id: 'parent-thread', baseline: null,
    };
}

async function run_after_go(order) {
    const status_calls = new Map();
    const messages_by_thread = {
        'worker-thread': [
            { role: 'user', id: 'go-worker_1', content: 'Continue' },
            { role: 'assistant', id: 'worker-done', content: 'STATUS: done\nWorker complete.' },
        ],
    };
    const fixture = make_session({
        state: {
            next_index: 2,
            co_agents: {
                worker_1: {
                    state: 'working', thread_id: 'worker-thread', message_id: 'plan-message',
                    first_message_id: 'plan-message', relayed: 'plan-message',
                },
            },
        },
        client: {
            send_message: async thread_id => ({ acceptedMessageId: `go-${thread_id}` }),
            message_status: async thread_id => {
                const calls = (status_calls.get(thread_id) || 0) + 1;
                status_calls.set(thread_id, calls);
                if (thread_id === 'worker-thread') return calls === 1
                    ? { status: 'running', hasAgentResponse: false }
                    : { status: 'completed', hasAgentResponse: true };
                return { status: 'completed', hasAgentResponse: true };
            },
            messages: async thread_id => messages_by_thread[thread_id] || [
                { role: 'user', id: `accepted-${thread_id}`, content: 'Dependent work' },
                { role: 'assistant', id: 'dependent-done', content: 'STATUS: done\nDependent complete.' },
            ],
        },
    });
    const { session, creates } = fixture;
    session.controller = new AbortController();
    session._write_repo_files = async () => ({ files: [], warnings: [] });
    session._pending_questions = async () => [];
    session._answer_credits = () => {};
    const send = '### ORCA: send worker_1\nContinue';
    const spawn = '### ORCA: spawn\nAFTER: worker_1\nROLE: worker\nDependent work';
    const commands = order === 'send-first' ? `${send}\n${spawn}` : `${spawn}\n${send}`;
    const relay = await session._handle_answer(answer_with_commands(commands));
    assert.equal(creates.length, 1, 'AFTER spawn did not launch after the worker answered done');
    assert.equal(session.state.co_agents.worker_2.state, 'answered');
    assert.match(relay.content, /## worker_1 \(answered\)/);
    assert.match(relay.content, /Worker complete\./);
    assert.match(relay.content, /## worker_2 \(answered\)/);
    assert.match(relay.content, /Dependent complete\./);
}

async function test_after_go_and_without_send() {
    await run_after_go('send-first');
    await run_after_go('spawn-first');

    const no_send = make_session({
        state: {
            next_index: 2,
            co_agents: {
                worker_1: { state: 'answered', thread_id: 'worker-thread', message_id: 'plan-message', first_message_id: 'plan-message' },
            },
        },
        client: {
            messages: async () => [
                { role: 'user', id: 'plan-message', content: 'Work' },
                { role: 'assistant', id: 'plan-answer', content: 'STATUS: plan\nWaiting for GO.' },
            ],
            message_status: async () => ({ status: 'completed', hasAgentResponse: true }),
        },
    });
    no_send.session.controller = new AbortController();
    no_send.session.answers.set('worker_1', {
        answer: [{ role: 'assistant', content: 'STATUS: plan\nWaiting for GO.' }],
        run: [{ role: 'assistant', content: 'STATUS: plan\nWaiting for GO.' }],
    });
    no_send.session._write_repo_files = async () => ({ files: [], warnings: [] });
    no_send.session._pending_questions = async () => [];
    no_send.session._answer_credits = () => {};
    let ticks = 0;
    no_send.session._tick = async () => { ticks++; };
    const relay = await no_send.session._handle_answer(answer_with_commands('### ORCA: spawn\nAFTER: worker_1\nROLE: worker\nDependent work'));
    assert.equal(ticks, 0, 'an urgent plan without same-response send should relay immediately');
    assert.equal(no_send.creates.length, 0, 'dependent spawn launched without GO');
    assert.equal(no_send.session.state.co_agents.worker_2.state, 'cancelled');
    assert.match(relay.content, /## worker_1 \(answered\)/);
}

async function test_stop_exits_relay_wait() {
    const fixture = make_session({
        state: { co_agents: { worker_1: { state: 'working', thread_id: 'worker-thread', message_id: 'worker-message' } } },
        limits: { pollInterval: 60 },
        sleep: (ms, signal) => new Promise((resolve, reject) => {
            if (signal?.aborted) return reject(new StopRequested());
            const timer = setTimeout(resolve, ms);
            signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new StopRequested()); }, { once: true });
        }),
    });
    const { session } = fixture;
    session.controller = new AbortController();
    session.credits_at = Date.now();
    session._refresh_co_agents = async () => {};
    session._advance_waiting_spawns = async () => [];
    const waiting = session._relay_wait([]);
    await new Promise(resolve => setImmediate(resolve));
    session.stopping = true;
    session.controller.abort();
    let timer;
    await assert.rejects(Promise.race([
        waiting,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('relay did not stop promptly')), 200); }),
    ]), StopRequested);
    clearTimeout(timer);
}

async function main() {
    const tests = [
        test_agent_timeout_extends_relay_timeout,
        test_zero_relay_timeout_has_no_limit,
        test_review_diff_filter_and_default_limit,
        test_progress_is_always_readable,
        test_started_at_is_set_for_spawn_send_and_dependent_launch,
        test_after_go_and_without_send,
        test_stop_exits_relay_wait,
    ];
    const failures = [];
    for (const test of tests) {
        try { await test(); }
        catch (error) { failures.push({ name: test.name, error }); }
    }
    for (const { name, error } of failures) console.error(`${name}: ${error.stack || error}`);
    if (failures.length) process.exitCode = 1;
    else process.stdout.write('All session relay tests passed.\n');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
