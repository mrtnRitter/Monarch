'use strict';

function _time(value) {
    return Number.isFinite(value) ? value : null;
}

function _role(role) {
    const normalized = String(role || '').toLowerCase();
    if (normalized === 'review' || normalized === 'reviewer') return 'Review';
    if (normalized === 'contract') return 'Contract';
    return 'Worker';
}

function _agent_status(agent) {
    if (agent.answered === true) return 'done';
    if (agent.state === 'working') return 'run';
    if (agent.state === 'waiting') return 'open';
    return 'cancelled';
}

function _agent_order(left, right) {
    const left_started = _time(left.first_started_at);
    const right_started = _time(right.first_started_at);
    if (left_started === null) return right_started === null ? 0 : 1;
    if (right_started === null) return -1;
    return left_started - right_started;
}

function _last_started(agents) {
    return agents.reduce((latest, agent) => {
        if (!latest) return agent;
        const latest_started = _time(latest.started_at);
        const agent_started = _time(agent.started_at);
        if ((agent_started === null && latest_started === null) || (agent_started !== null && (latest_started === null || agent_started >= latest_started))) return agent;
        return latest;
    }, null);
}

function _duration(agents) {
    const starts = agents.map(agent => _time(agent.first_started_at)).filter(value => value !== null);
    const ends = agents.map(agent => _time(agent.ended_at)).filter(value => value !== null);
    return starts.length && ends.length ? Math.max(0, Math.max(...ends) - Math.min(...starts)) : null;
}

function _package(task, co_agents) {
    const agents = co_agents.filter(agent => agent.task === task.id).sort(_agent_order);
    const working = agents.filter(agent => agent.state === 'working');
    const latest = _last_started(agents);
    let status = 'open';
    let who = null;
    let since = null;

    if (task.status === 'fertig') status = 'done';
    else if (task.status === 'geparkt') status = 'parked';
    else if (working.length) {
        const reviewers = working.filter(agent => ['Review', 'Contract'].includes(_role(agent.role)));
        const active = _last_started(reviewers.length ? reviewers : working);
        status = reviewers.length ? 'review' : 'run';
        who = active.id;
        since = _time(active.started_at);
    } else if (task.status === 'Prüfung') status = 'review';
    else if (task.status === 'läuft') status = 'run';
    else if (agents.length && latest) status = ['Review', 'Contract'].includes(_role(latest.role)) ? 'review' : 'run';

    return {
        id: task.id,
        name: task.name,
        status,
        who,
        since,
        duration_ms: status === 'done' ? _duration(agents) : null,
        agents: agents.map(agent => ({
            id: agent.id,
            role: _role(agent.role),
            status: _agent_status(agent),
            started_at: _time(agent.started_at),
            ended_at: _time(agent.ended_at)
        }))
    };
}

function median(values) {
    const sorted = values.filter(Number.isFinite).slice().sort((left, right) => left - right);
    if (!sorted.length) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round_eta(minutes) {
    if (minutes === 0) return 0;
    if (!Number.isFinite(minutes)) return null;
    return Math.max(5, Math.round(minutes / 5) * 5);
}

function worker_parallelism(agents, now) {
    const intervals = agents.filter(agent => _role(agent.role) === 'Worker').map(agent => {
        const start = _time(agent.started_at);
        const end = _time(agent.ended_at) ?? _time(now);
        return start === null || end === null || end <= start ? null : [start, end];
    }).filter(Boolean).sort((left, right) => left[0] - right[0]);
    if (!intervals.length) return 1;

    const duration = intervals.reduce((total, [start, end]) => total + end - start, 0);
    let union = 0;
    let interval_start = intervals[0][0];
    let interval_end = intervals[0][1];
    for (const [start, end] of intervals.slice(1)) {
        if (start <= interval_end) interval_end = Math.max(interval_end, end);
        else {
            union += interval_end - interval_start;
            interval_start = start;
            interval_end = end;
        }
    }
    union += interval_end - interval_start;
    return Math.max(1, duration / union);
}

function _release_eta(packages, agents, now) {
    const durations = packages.filter(item => item.status === 'done' && item.duration_ms !== null).map(item => item.duration_ms / 60_000);
    const open = packages.filter(item => !['done', 'parked'].includes(item.status)).length;
    if (!open) return 0;
    if (durations.length < 2) return null;
    return round_eta(median(durations) * open / worker_parallelism(agents, now));
}

function _live_packages(tasks, co_agents) {
    return tasks.map(task => _package(task, co_agents));
}

function _release_start(co_agents) {
    const starts = co_agents.map(agent => _time(agent.first_started_at)).filter(value => value !== null);
    return starts.length ? Math.min(...starts) : null;
}

function _bigrun_model({ tasks, source, now, bigrun }) {
    const releases = Array.isArray(bigrun.releases) ? bigrun.releases : [];
    const current_index = Number.isInteger(bigrun.current) ? bigrun.current : -1;
    const current = releases[current_index] || null;
    const packages = _live_packages(tasks, source.co_agents);
    const done = packages.filter(item => item.status === 'done').length;
    const release_eta = _release_eta(packages, source.co_agents, now);
    const rows = releases.map((release, index) => {
        const is_done = release.status === 'done';
        const is_running = release.status === 'running';
        const is_current = index === current_index && is_running;
        const status = is_done ? 'done' : is_running ? (bigrun.pause ? 'blocked' : 'run') : 'open';
        const saved_packages = Array.isArray(release.packages) ? release.packages : [];
        return {
            id: release.id,
            name: release.name,
            status,
            package_count: is_done ? saved_packages.length : is_current ? (tasks.length || null) : null,
            duration_ms: is_done && _time(release.started_at) !== null && _time(release.ended_at) !== null
                ? Math.max(0, release.ended_at - release.started_at) : null,
            started_at: _time(release.started_at),
            packages: is_done ? saved_packages : is_current ? (packages.length ? packages : null) : null
        };
    });
    const completed_releases = rows.filter(release => release.status === 'done');
    const unfinished = rows.filter(release => release.status !== 'done').length;
    const release_durations = completed_releases.filter(release => release.duration_ms !== null).map(release => release.duration_ms / 60_000);
    let run_eta = null;
    if (rows.length && !unfinished) run_eta = 0;
    else if (completed_releases.length && release_eta !== null && release_durations.length) {
        run_eta = round_eta(release_eta + median(release_durations) * rows.filter(release => release.status === 'open').length);
    }
    const current_is_running = current && current.status === 'running';
    const fill = releases.length ? (completed_releases.length + (current_is_running ? done / (tasks.length || 1) : 0)) / releases.length : 0;
    return {
        mode: 'bigrun',
        now,
        release: { id: current?.id ?? null, name: current?.name ?? null, blocked: Boolean(bigrun.pause) },
        packages,
        done,
        total: packages.length,
        started_at: _time(current?.started_at),
        eta_min: release_eta,
        fill,
        run: {
            done: completed_releases.length,
            total: rows.length,
            started_at: _time(bigrun.started_at),
            eta_min: run_eta,
            releases: rows
        }
    };
}

function build_progress({ tasks, source, now, bigrun = null }) {
    const co_agents = Array.isArray(source?.co_agents) ? source.co_agents : [];
    if (bigrun) return _bigrun_model({ tasks: Array.isArray(tasks) ? tasks : [], source: { ...source, co_agents }, now, bigrun });
    if (!Array.isArray(tasks) || tasks.length < 3 || source?.job_open !== true) return null;
    const packages = _live_packages(tasks, co_agents);
    const done = packages.filter(item => item.status === 'done').length;
    return {
        mode: 'release',
        now,
        release: { id: null, name: null, blocked: false },
        packages,
        done,
        total: packages.length,
        started_at: _release_start(co_agents),
        eta_min: _release_eta(packages, co_agents, now),
        fill: packages.length ? done / packages.length : 0,
        run: null
    };
}

module.exports = { build_progress, median, round_eta, worker_parallelism };
