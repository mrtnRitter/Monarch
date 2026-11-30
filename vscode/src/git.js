'use strict';
/** Git queries for safe workspace snapshots and repository line-ending defaults. */

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { is_junk, safe_rel_path } = require('./files');

const max_buffer = 64 * 1024 * 1024;

function _is_abort(error) {
    return error?.name === 'AbortError' || error?.code === 'ABORT_ERR';
}

function _throw_if_aborted(signal) {
    if (!signal?.aborted) return;
    if (signal.reason?.name === 'AbortError') throw signal.reason;
    const error = new Error('The operation was aborted');
    error.name = 'AbortError';
    throw error;
}

/** Convert a failed Git process into the public error format. */
function _git_failure(args, error, stderr) {
    if (_is_abort(error)) return error;
    const stderr_line = String(stderr || '').split(/\r?\n/, 1)[0].trim();
    return new Error(`git ${args[0]} failed: ${stderr_line || error.message}`);
}

/** Run Git with accepted exit statuses and optional stdin. */
function _exec_git(cwd, args, { signal, timeout_ms = 15000, env } = {}, accepted_codes = [], stdin = null) {
    return new Promise((resolve, reject) => {
        _throw_if_aborted(signal);
        const child = execFile('git', args, {
            cwd,
            signal,
            timeout: timeout_ms,
            maxBuffer: max_buffer,
            windowsHide: true,
            encoding: 'utf8',
            env: { ...process.env, ...env },
        }, (error, stdout, stderr) => {
            if (!error) {
                resolve({ stdout, stderr, code: 0 });
                return;
            }
            if (_is_abort(error)) {
                reject(error);
                return;
            }
            if (accepted_codes.includes(error.code)) {
                resolve({ stdout, stderr, code: error.code });
                return;
            }
            reject(_git_failure(args, error, stderr));
        });
        if (stdin !== null) child.stdin.end(stdin);
    });
}

/** Run a bounded Git command and return its UTF-8 stdout. */
async function run_git(cwd, args, { signal, timeout_ms = 15000, env } = {}) {
    return (await _exec_git(cwd, args, { signal, timeout_ms, env })).stdout;
}

/** Return an explicit .gitattributes default or the majority index line ending. */
async function eol_default(cwd, { signal } = {}) {
    try {
        const attributes = await fs.readFile(path.join(cwd, '.gitattributes'), { encoding: 'utf8', signal });
        for (const line of attributes.split(/\r?\n/)) {
            const tokens = line.trim().split(/\s+/);
            if (tokens[0] !== '*') continue;
            if (tokens.includes('eol=lf')) return 'lf';
            if (tokens.includes('eol=crlf')) return 'crlf';
        }
    } catch (error) {
        if (_is_abort(error)) throw error;
        if (error.code !== 'ENOENT') return null;
    }

    try {
        const output = await run_git(cwd, ['ls-files', '--eol'], { signal });
        let lf = 0;
        let crlf = 0;
        for (const line of output.split(/\r?\n/)) {
            const token = line.trimStart().split(/\s+/, 1)[0];
            if (token === 'i/lf') lf += 1;
            else if (token === 'i/crlf') crlf += 1;
        }
        return lf > crlf ? 'lf' : crlf > lf ? 'crlf' : null;
    } catch (error) {
        if (_is_abort(error)) throw error;
        return null;
    }
}

/** Return bounded Git facts for a repository that may not be open in VS Code. */
async function repo_info(cwd, { signal, timeout_ms = 5000 } = {}) {
    const run = args => run_git(cwd, args, { signal, timeout_ms });
    try {
        if ((await run(['rev-parse', '--is-inside-work-tree'])).trim() !== 'true') return { git: false };
    } catch (error) {
        if (_is_abort(error)) throw error;
        return String(error?.message || '').includes('ENOENT') ? { git: null } : { git: false };
    }

    const info = { git: true, remote: null, branch: null, changes: undefined, ahead: null };
    try {
        info.branch = (await run(['branch', '--show-current'])).trim() || null;
    } catch (error) {
        if (_is_abort(error)) throw error;
    }

    let upstream = null;
    try {
        upstream = (await run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])).trim() || null;
    } catch (error) {
        if (_is_abort(error)) throw error;
    }

    let remotes = [];
    try {
        remotes = (await run(['remote'])).split(/\r?\n/).map(name => name.trim()).filter(Boolean);
    } catch (error) {
        if (_is_abort(error)) throw error;
    }
    const upstream_remote = upstream && remotes
        .filter(name => upstream.startsWith(`${name}/`))
        .sort((a, b) => b.length - a.length)[0];
    const remote_name = upstream_remote || (remotes.includes('origin') ? 'origin' : remotes[0]);
    if (remote_name) {
        try {
            info.remote = (await run(['remote', 'get-url', remote_name])).trim() || null;
        } catch (error) {
            if (_is_abort(error)) throw error;
        }
    }

    try {
        const entries = (await run(['status', '--porcelain=v1', '-z', '--untracked-files=all'])).split('\0');
        let changes = 0;
        for (let index = 0; index < entries.length; index += 1) {
            const entry = entries[index];
            if (!entry) continue;
            changes += 1;
            if (entry[0] === 'R' || entry[0] === 'C') index += 1;
        }
        info.changes = changes;
    } catch (error) {
        if (_is_abort(error)) throw error;
    }

    if (upstream) {
        try {
            info.ahead = Number((await run(['rev-list', '--count', '@{u}..HEAD'])).trim());
        } catch (error) {
            if (_is_abort(error)) throw error;
        }
    }
    if (info.changes === undefined) delete info.changes;
    _throw_if_aborted(signal);
    return info;
}

function _included_path(file_path) {
    return safe_rel_path(file_path) === file_path && !is_junk(file_path) && file_path !== '.monarch' && !file_path.startsWith('.monarch/');
}

function _sorted_unique(paths) {
    return [...new Set(paths)].sort();
}

/** Read safe repository files and Git's changed/deleted path sets. */
async function repo_state(cwd, { signal } = {}) {
    const files_output = await run_git(cwd, ['ls-files', '-co', '--exclude-standard', '-z'], { signal });
    const status_output = await run_git(cwd, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { signal });
    const branch_output = await run_git(cwd, ['branch', '--show-current'], { signal });
    let head = null;
    try {
        head = (await run_git(cwd, ['rev-parse', '--verify', '-q', 'HEAD'], { signal })).trim() || null;
    } catch (error) {
        if (_is_abort(error)) throw error;
    }

    const files = [];
    const missing = [];
    const seen = new Set();
    for (const file_path of files_output.split('\0')) {
        if (!file_path || seen.has(file_path) || !_included_path(file_path)) continue;
        seen.add(file_path);
        _throw_if_aborted(signal);
        try {
            const stat = await fs.stat(path.join(cwd, file_path));
            _throw_if_aborted(signal);
            if (stat.isFile()) files.push({ path: file_path, size: stat.size });
        } catch (error) {
            if (signal?.aborted) _throw_if_aborted(signal);
            if (error.code === 'ENOENT') missing.push(file_path);
        }
    }

    const changed = [];
    const deleted = [...missing];
    const entries = status_output.split('\0');
    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        if (!entry) continue;
        const x = entry[0];
        const y = entry[1];
        const file_path = entry.slice(3);
        if (_included_path(file_path)) (x === 'D' || y === 'D' ? deleted : changed).push(file_path);
        if (x === 'R' || x === 'C') index += 1;
    }

    return {
        branch: branch_output.trim() || null,
        head,
        files,
        changed: _sorted_unique(changed),
        deleted: _sorted_unique(deleted),
    };
}


/** Commit only safe, selected workspace paths. */
async function commit_paths(cwd, paths, message, { signal, timeout_ms = 15000 } = {}) {
    let inside_work_tree;
    try {
        inside_work_tree = (await run_git(cwd, ['rev-parse', '--is-inside-work-tree'], { signal, timeout_ms })).trim() === 'true';
    } catch (error) {
        if (_is_abort(error)) throw error;
        if (/not a git repository|must be run in a work tree/i.test(error.message)) {
            return { status: 'skipped', reason: 'not a git repository', paths: [] };
        }
        throw error;
    }
    if (!inside_work_tree) return { status: 'skipped', reason: 'not a git repository', paths: [] };

    const candidates = [...new Set((Array.isArray(paths) ? paths : []).filter(file_path =>
        typeof file_path === 'string' && safe_rel_path(file_path) === file_path && !is_junk(file_path)
        && file_path !== '.monarch' && !file_path.startsWith('.monarch/'),
    ))];
    if (!candidates.length) return { status: 'skipped', reason: 'no files to commit', paths: [] };

    const ignored_result = await _exec_git(cwd, ['check-ignore', '-z', '--stdin', '--no-index'], { signal, timeout_ms }, [1], `${candidates.join('\0')}\0`);
    const ignored = new Set(ignored_result.stdout.split('\0').filter(Boolean));
    const selected = candidates.filter(file_path => !ignored.has(file_path));
    if (!selected.length) return { status: 'skipped', reason: 'no files to commit', paths: [] };

    await run_git(cwd, ['add', '--', ...selected], { signal, timeout_ms });
    const staged = await _exec_git(cwd, ['diff', '--cached', '--quiet', '--', ...selected], { signal, timeout_ms }, [1]);
    if (staged.code === 0) return { status: 'skipped', reason: 'no changes', paths: [] };

    await run_git(cwd, ['commit', '-m', message, '--', ...selected], { signal, timeout_ms });
    const sha = (await run_git(cwd, ['rev-parse', '--short', 'HEAD'], { signal, timeout_ms })).trim();
    return { status: 'committed', sha, paths: selected };
}

/** Push the current branch to its configured upstream without prompting. */
async function push_upstream(cwd, { signal, timeout_ms = 60000 } = {}) {
    let upstream;
    try {
        upstream = (await run_git(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { signal, timeout_ms })).trim();
    } catch (error) {
        if (_is_abort(error)) throw error;
        if (/no upstream configured|upstream branch.*not stored/i.test(error.message)) {
            return { status: 'skipped', reason: 'no upstream' };
        }
        throw error;
    }
    if (!upstream) return { status: 'skipped', reason: 'no upstream' };

    await run_git(cwd, ['push'], {
        signal,
        timeout_ms,
        env: { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
    });
    return { status: 'pushed', upstream };
}

module.exports = { run_git, eol_default, repo_state, repo_info, commit_paths, push_upstream };
