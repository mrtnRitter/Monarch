'use strict';

const assert = require('node:assert/strict');
const { ChatSession } = require('../src/session');

function make_session({ limits = {}, downloads = {}, staged = {}, commit, push } = {}) {
    const messages = [];
    const writes = [];
    const commits = [];
    const pushes = [];
    const client = { download: async url => Buffer.from(downloads[url] ?? url) };
    const workspace = {
        write: async (path, data) => { writes.push({ path, data: Buffer.from(data) }); },
        commit: async (paths, message, options) => {
            commits.push({ paths, message, options });
            return commit ? commit(paths, message, options) : { status: 'committed', sha: 'abcdef0', paths };
        },
        push: options => {
            pushes.push(options);
            return push ? push(options) : Promise.resolve({ status: 'pushed', upstream: 'origin/main' });
        },
    };
    const session = new ChatSession({
        client,
        agent: { name: 'Agent', agentId: 'agent', coAgentId: 'worker', coAgentName: 'worker' },
        limits,
        store: { load: () => ({ staged }), save() {} },
        workspace,
        ui: { message: message => messages.push(message), status() {} },
    });
    session._answer_credits = () => {};
    return { session, messages, writes, commits, pushes };
}

function own_file(path = 'own.txt', url = 'own') {
    return [{ temporaryFiles: [{ sandboxPath: `/workspace/output/${path}`, downloadUrl: url }] }];
}

async function answer(session, content, run = []) {
    return session._handle_answer({ answer: [{ content }], run, state: 'completed', duration_ms: 1, thread_id: null, baseline: null });
}

function info(messages) {
    return messages.filter(message => message.role === 'step').map(message => message.text).join('\n');
}

async function test_commit_message_uses_first_ten_words() {
    const { session, commits, messages } = make_session({ limits: { autoCommit: 'commit' }, downloads: { own: 'file' } });
    await answer(session, 'Done\n### ORCA: commit\none two three four five six seven eight nine ten eleven twelve', own_file());
    assert.equal(commits.length, 1);
    assert.equal(commits[0].message, 'one two three four five six seven eight nine ten');
    assert.deepEqual(commits[0].paths, ['own.txt']);
    assert.equal(commits[0].options.signal, session.controller?.signal);
    assert.ok(info(messages).includes('git: committed abcdef0 \"one two three four five six seven eight nine ten\" (1 files)'));
}

async function test_fallback_commit_message() {
    const { session, commits } = make_session({ limits: { autoCommit: 'commit' }, downloads: { own: 'file' } });
    await answer(session, 'Done', own_file());
    assert.equal(commits[0].message, 'Agent: 1 files updated');
}

async function test_off_and_missing_setting_do_not_commit() {
    for (const limits of [{ autoCommit: 'off' }, {}]) {
        const { session, commits } = make_session({ limits, downloads: { own: 'file' } });
        await answer(session, 'Done', own_file());
        assert.equal(commits.length, 0);
    }
}

async function test_command_staged_and_own_paths_commit_once() {
    const { session, commits, writes } = make_session({
        limits: { autoCommit: 'commit' }, downloads: { own: 'own data', held: 'held data' },
        staged: { 'held.txt': { from: 'worker_1', url: 'held' } },
    });
    session.staged_data.set('held.txt', Buffer.from('held data'));
    await answer(session, 'Done\n### ORCA: commit\nship the staged work', own_file());
    assert.equal(commits.length, 1);
    assert.deepEqual(commits[0].paths, ['own.txt', 'held.txt']);
    assert.equal(commits[0].message, 'ship the staged work');
    assert.deepEqual(writes.map(file => file.path), ['own.txt', 'held.txt']);
}

async function test_no_staged_files_command_allows_own_files() {
    const { session, commits, messages } = make_session({ limits: { autoCommit: 'commit' }, downloads: { own: 'file' } });
    await answer(session, 'Done\n### ORCA: commit\n', own_file());
    assert.equal(commits.length, 1);
    assert.ok(info(messages).includes('commit: no staged files, message used for own files'));
}

async function test_chat_download_is_saved_but_not_committed() {
    const { session, commits, writes, messages } = make_session({ limits: { autoCommit: 'commit' }, downloads: { chat: 'chat data' } });
    await answer(session, 'Done', own_file('_chat/a.txt', 'chat'));
    assert.deepEqual(writes.map(file => file.path), ['.monarch/downloads/a.txt']);
    const agent_message = messages.find(message => message.role === 'agent');
    assert.deepEqual(agent_message.files.map(file => file.path), ['.monarch/downloads/a.txt']);
    assert.equal(commits.length, 0);
}

async function test_co_agent_chat_path_remains_staged_unchanged() {
    const { session } = make_session({ limits: { relayDiff: 'off' }, downloads: { chat: 'chat data' } });
    const output = await session._stage_outputs('worker_1', own_file('_chat/x.txt', 'chat'));
    assert.deepEqual(output.files.map(file => file.path), ['_chat/x.txt']);
    assert.ok(Object.hasOwn(session.state.staged, '_chat/x.txt'));
    assert.equal(Object.hasOwn(session.state.staged, '.monarch/downloads/x.txt'), false);
}

async function test_push_is_started_without_waiting() {
    let resolve_push;
    const { session, pushes } = make_session({
        limits: { autoCommit: 'push' }, downloads: { own: 'file' },
        push: () => new Promise(resolve => { resolve_push = resolve; }),
    });
    let done = false;
    const pending = answer(session, 'Done', own_file()).then(() => { done = true; });
    await pending;
    assert.equal(done, true, 'pending push must not block answer handling');
    assert.equal(pushes.length, 1);
    assert.equal(pushes[0].signal, session.chat_controller.signal);
    resolve_push({ status: 'pushed', upstream: 'origin/main' });
    await new Promise(resolve => setImmediate(resolve));
}

async function test_rejected_push_warns_without_unhandled_rejection() {
    const { session, messages } = make_session({
        limits: { autoCommit: 'push' }, downloads: { own: 'file' },
        push: () => Promise.reject(new Error('remote unavailable')),
    });
    await answer(session, 'Done', own_file());
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(messages.some(message => message.role === 'warning' && message.text === 'git push failed: remote unavailable – push or sync manually'));
}

async function test_commit_failure_warns_and_keeps_answer_visible() {
    const { session, messages } = make_session({
        limits: { autoCommit: 'commit' }, downloads: { own: 'file' },
        commit: async () => { throw new Error('git unavailable'); },
    });
    await answer(session, 'The answer is visible', own_file());
    assert.ok(messages.some(message => message.role === 'agent' && message.text === 'The answer is visible'));
    assert.ok(messages.some(message => message.role === 'warning' && message.text === 'git commit failed: git unavailable'));
}

async function test_skipped_commit_is_reported_as_info() {
    const { session, messages } = make_session({
        limits: { autoCommit: 'commit' }, downloads: { own: 'file' },
        commit: async () => ({ status: 'skipped', reason: 'nothing to commit', paths: [] }),
    });
    await answer(session, 'Done', own_file());
    assert.ok(info(messages).includes('git: not committed (nothing to commit)'));
}


async function test_skipped_commit_with_command_is_info_not_refusal() {
    const { session, messages } = make_session({
        limits: { autoCommit: 'commit' }, downloads: { own: 'file' },
        commit: async () => ({ status: 'skipped', reason: 'nothing to commit', paths: [] }),
    });
    await answer(session, 'Done\n### ORCA: commit\nuse this message', own_file());
    const output = info(messages);
    assert.ok(output.includes('git: not committed (nothing to commit)'));
    assert.equal(output.includes('refused – git: not committed'), false);
}

async function main() {
    await test_commit_message_uses_first_ten_words();
    await test_fallback_commit_message();
    await test_off_and_missing_setting_do_not_commit();
    await test_command_staged_and_own_paths_commit_once();
    await test_no_staged_files_command_allows_own_files();
    await test_chat_download_is_saved_but_not_committed();
    await test_co_agent_chat_path_remains_staged_unchanged();
    await test_push_is_started_without_waiting();
    await test_rejected_push_warns_without_unhandled_rejection();
    await test_commit_failure_warns_and_keeps_answer_visible();
    await test_skipped_commit_is_reported_as_info();
    await test_skipped_commit_with_command_is_info_not_refusal();
    console.log('ok');
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
