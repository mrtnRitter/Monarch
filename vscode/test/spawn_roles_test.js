'use strict';

const assert = require('node:assert/strict');
const { ChatSession } = require('../src/session');
const { parse_spawn_body } = require('../src/orca');

function make_session({ agent = {}, repo = {}, exists, staged = {}, limits = {} } = {}) {
    const uploads = [];
    const creates = [];
    const client = {
        upload_temporary_file: async (name, data) => {
            uploads.push({ name, data: Buffer.from(data) });
            return `upload-${uploads.length}`;
        },
        create_thread: async (agent_id, content, title, attachments) => {
            creates.push({ agent_id, content, title, attachments });
            return { id: `thread-${creates.length}` };
        },
        download: async () => Buffer.from('downloaded'),
    };
    const workspace = {
        exists: exists || (async path => Object.hasOwn(repo, path)),
        read: async path => {
            if (!Object.hasOwn(repo, path)) throw new Error(`missing ${path}`);
            return Buffer.from(repo[path]);
        },
    };
    const session = new ChatSession({
        client,
        agent: { name: 'parent', agentId: 'parent-id', coAgentId: 'default-id', coAgentName: 'coagent', ...agent },
        limits,
        store: { load: () => ({ staged }), save() {} },
        workspace,
        ui: { message() {}, status() {} },
    });
    session._accepted_id = async () => 'message-1';
    return { session, client, creates, uploads };
}

async function main() {
    const parsed = parse_spawn_body([
        'Do the work',
        'ROLE: ReVieWeR ',
        'TIMEOUT: 45',
        'REVIEW: b',
        'TIMEOUT: 46',
        'REVIEW: A',
        'ROLE: code',
        'AFTER: REVIEWZILLA_2',
        'AFTER: spawn_3',
        'ATTACH: input.txt',
    ].join('\n'), ['coagent', 'reviewzilla', 'codezilla']);
    assert.deepEqual(parsed.after, ['reviewzilla_2', 'spawn_3']);
    assert.deepEqual(parsed.invalid_after, []);
    assert.equal(parsed.role, 'reviewer');
    assert.equal(parsed.timeout, 45);
    assert.equal(parsed.review, 'B');
    assert.match(parsed.body, /ROLE: ReVieWeR/);
    assert.match(parsed.body, /TIMEOUT: 45/);
    assert.match(parsed.body, /REVIEW: b/);
    assert.deepEqual(parse_spawn_body('x\nTIMEOUT: 0\nREVIEW: C').invalid_lines, ['TIMEOUT: 0', 'REVIEW: C']);
    assert.deepEqual(parse_spawn_body('x\nTIMEOUT: 1.5\nREVIEW:').invalid_lines, ['TIMEOUT: 1.5', 'REVIEW:']);
    assert.deepEqual(parse_spawn_body('x\nREVIEW: C\nTIMEOUT: 0').invalid_lines, ['REVIEW: C', 'TIMEOUT: 0']);

    const review = make_session({ repo: { 'AGENTS.md': 'instructions' }, agent: { roles: { review: { agentId: 'review-id', name: 'reviewzilla' } } } });
    const review_result = await review.session._execute({ action: 'spawn', body: 'ROLE: review\nReview this' });
    assert.equal(review_result.line, 'spawn reviewzilla_1');
    assert.equal(review.creates[0].agent_id, 'review-id');
    assert.equal(review.uploads.filter(file => file.name === 'AGENTS.md').length, 1);
    assert.deepEqual(review.session.state.co_agents.reviewzilla_1 && {
        agent_id: review.session.state.co_agents.reviewzilla_1.agent_id,
        role: review.session.state.co_agents.reviewzilla_1.role,
        timeout: review.session.state.co_agents.reviewzilla_1.timeout,
        review: review.session.state.co_agents.reviewzilla_1.review,
    }, { agent_id: 'review-id', role: 'review', timeout: null, review: null });

    const worker = make_session({ agent: { roles: { code: { agentId: 'code-id', name: 'codezilla' }, review: { agentId: 'review-id', name: 'reviewzilla' } } } });
    await worker.session._execute({ action: 'spawn', body: 'ROLE: worker\nImplement' });
    assert.equal(worker.creates[0].agent_id, 'code-id');
    assert.ok(worker.session.state.co_agents.codezilla_1);
    await worker.session._execute({ action: 'spawn', body: 'ROLE: reviewer\nReview' });
    assert.equal(worker.creates[1].agent_id, 'review-id');
    assert.ok(worker.session.state.co_agents.reviewzilla_2);

    const role_fallback = make_session({ agent: { roles: { worker: { agentId: 'worker-id', name: 'workerzilla' } } } });
    await role_fallback.session._execute({ action: 'spawn', body: 'ROLE: worker\nImplement' });
    assert.equal(role_fallback.creates[0].agent_id, 'worker-id');
    assert.ok(role_fallback.session.state.co_agents.workerzilla_1);

    const unknown = make_session({ agent: { roles: { code: { agentId: 'code-id', name: 'codezilla' } } } });
    await unknown.session._execute({ action: 'spawn', body: 'ROLE: specialist\nDo it' });
    assert.equal(unknown.creates[0].agent_id, 'default-id');
    assert.ok(unknown.session.state.co_agents.coagent_1);

    const role_only = make_session({ agent: { coAgentId: '', roles: { review: { agentId: 'review-id', name: 'reviewzilla' } } } });
    const role_only_result = await role_only.session._execute({ action: 'spawn', body: 'ROLE: reviewer\nDo it' });
    assert.equal(role_only_result.ok, true);
    assert.equal(role_only.creates[0].agent_id, 'review-id');

    const unconfigured = make_session({ agent: { coAgentId: '', roles: {} } });
    const unconfigured_result = await unconfigured.session._execute({ action: 'spawn', body: 'ROLE: review\nDo it' });
    assert.equal(unconfigured_result.ok, false);
    assert.equal(unconfigured_result.line, 'spawn: no co-agent configured for role review');
    const legacy_error = await unconfigured.session._execute({ action: 'spawn', body: 'Do it' });
    assert.equal(legacy_error.line, 'spawn: no coAgentId configured for parent');

    const dependency = make_session({ agent: { roles: { review: { agentId: 'review-id', name: 'reviewzilla' } } } });
    dependency.session.state.co_agents.reviewzilla_2 = { state: 'working' };
    const after_result = await dependency.session._execute({ action: 'spawn', body: 'AFTER: reviewzilla_2\nROLE: review\nWait' });
    assert.equal(after_result.ok, true);
    assert.equal(after_result.pending_id, 'reviewzilla_1');
    const pending = dependency.session.state.co_agents.reviewzilla_1.pending_spawn;
    assert.deepEqual({ agent_id: pending.agent_id, role: pending.role, timeout: pending.timeout, review: pending.review }, {
        agent_id: 'review-id', role: 'review', timeout: null, review: null,
    });
    assert.deepEqual(pending.after, ['reviewzilla_2']);

    const deferred = make_session({ repo: { 'AGENTS.md': 'instructions' }, agent: { roles: { review: { agentId: 'review-id', name: 'reviewzilla' } } } });
    deferred.session.state.co_agents.reviewzilla_2 = { state: 'answered' };
    const deferred_result = await deferred.session._execute({ action: 'spawn', body: 'AFTER: reviewzilla_2\nROLE: reviewer\nTIMEOUT: 90\nREVIEW: a\nReview' });
    assert.equal(deferred_result.ok, true);
    const deferred_record = deferred.session.state.co_agents.reviewzilla_1;
    assert.deepEqual({ agent_id: deferred_record.agent_id, role: deferred_record.role, timeout: deferred_record.timeout, review: deferred_record.review }, {
        agent_id: 'review-id', role: 'reviewer', timeout: 90, review: 'A',
    });
    assert.deepEqual({ agent_id: deferred_record.pending_spawn.agent_id, role: deferred_record.pending_spawn.role, timeout: deferred_record.pending_spawn.timeout, review: deferred_record.pending_spawn.review }, {
        agent_id: 'review-id', role: 'reviewer', timeout: 90, review: 'A',
    });
    await deferred.session._launch_spawn('reviewzilla_1', deferred_record.pending_spawn);
    assert.equal(deferred.creates[0].agent_id, 'review-id');
    assert.equal(deferred.uploads.filter(file => file.name === 'AGENTS.md').length, 1);
    assert.equal(deferred_record.state, 'working');

    const auto = make_session({ repo: { 'AGENTS.md': 'instructions' } });
    const auto_brief = await auto.session._brief('Task', { auto_agents_md: true });
    assert.match(auto_brief.content, /Attached files \(relative to repo root\): AGENTS\.md/);
    assert.equal(auto.uploads.filter(file => file.name === 'AGENTS.md').length, 1);
    const no_agents = make_session({ exists: async () => false });
    const no_agents_brief = await no_agents.session._brief('Task', { auto_agents_md: true });
    assert.doesNotMatch(no_agents_brief.content, /Attached files \(relative to repo root\): AGENTS\.md/);
    assert.equal(no_agents.uploads.length, 0);
    const exists_error = make_session({ exists: async () => { throw new Error('unavailable'); } });
    const exists_error_brief = await exists_error.session._brief('Task', { auto_agents_md: true });
    assert.equal(exists_error_brief.attachments.length, 0);
    const explicit = make_session({ repo: { 'AGENTS.md': 'instructions' } });
    const explicit_brief = await explicit.session._brief('Task\nATTACH: AGENTS.md', { auto_agents_md: true });
    assert.equal(explicit_brief.attachments.length, 1);
    assert.equal(explicit.uploads.filter(file => file.name === 'AGENTS.md').length, 1);
    const staged = make_session({ repo: { 'AGENTS.md': 'repo' }, staged: { 'AGENTS.md': { from: 'coagent_1', url: 'staged' } } });
    staged.session.staged_data.set('AGENTS.md', Buffer.from('staged version'));
    await staged.session._brief('Task', { auto_agents_md: true });
    assert.equal(staged.uploads[0].data.toString(), 'staged version');
    const crowded_repo = Object.fromEntries([...Array(20)].map((_, index) => [`file-${index}.txt`, 'file']).concat([['AGENTS.md', 'instructions']]));
    const crowded = make_session({ repo: crowded_repo });
    const many_attachments = ['Task', ...[...Array(20)].map((_, index) => `ATTACH: file-${index}.txt`)].join('\n');
    await assert.rejects(crowded.session._brief(many_attachments, { auto_agents_md: true }), /max\. 20 files per message/);
    const send_style = make_session({ repo: { 'AGENTS.md': 'instructions' } });
    await send_style.session._brief('Task');
    assert.equal(send_style.uploads.length, 0);
    let sent_to;
    const legacy_sender = make_session({ agent: { coAgentId: '' } });
    legacy_sender.session.state.co_agents.old = { thread_id: 'old-thread', agent_id: 'saved-agent', state: 'working' };
    legacy_sender.client.send_message = async thread_id => { sent_to = thread_id; return {}; };
    const send_result = await legacy_sender.session._execute({ action: 'send', target: 'old', body: 'Continue' });
    assert.equal(send_result.ok, true);
    assert.equal(sent_to, 'old-thread');

    const invalid = make_session();
    const invalid_result = await invalid.session._execute({ action: 'spawn', body: 'TIMEOUT: 0\nDo it' });
    assert.equal(invalid_result.ok, false);
    assert.equal(invalid_result.line, 'spawn: invalid TIMEOUT: 0');

    console.log('ok');
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
