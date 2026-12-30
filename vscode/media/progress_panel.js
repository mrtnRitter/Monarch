'use strict';

(() => {
    const STATUS_LABEL = { open: 'offen', run: 'läuft', review: 'Prüfung', done: 'fertig', parked: 'geparkt', blocked: 'blockiert' };
    const ICON = {
        open: '<circle cx="8" cy="8" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/>',
        run: '<path d="M5.5 3.5v9l7-4.5z" fill="currentColor"/>',
        review: '<circle cx="7" cy="7" r="3.75" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.9 9.9l3.4 3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
        done: '<path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
        parked: '<path d="M5.75 4v8M10.25 4v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    };
    ICON.blocked = ICON.parked;
    const ROLE_LABEL = { worker: 'Worker', code: 'Worker', review: 'Review', reviewer: 'Review', contract: 'Contract' };
    const escape_html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const mmss = seconds => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
    const elapsed_seconds = since => Math.max(0, (Date.now() - since) / 1000);
    const minutes_text = minutes => {
        const value = Math.floor(Math.max(0, minutes));
        if (value < 60) return `${value} min`;
        const hours = Math.floor(value / 60);
        const remainder = value % 60;
        return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
    };
    const elapsed_text = started_at => minutes_text((Date.now() - started_at) / 60000);
    const duration_text = duration_ms => duration_ms == null ? '–' : minutes_text(duration_ms / 60000);
    const eta_text = value => value == null ? 'ETA –' : value === 0 ? 'fertig' : `ETA ~${minutes_text(value)}`;
    const icon = status => `<svg class="st-icon" viewBox="0 0 16 16" aria-hidden="true">${ICON[status] || ICON.open}</svg>`;
    const normalized_status = status => Object.hasOwn(STATUS_LABEL, status) ? status : 'open';
    const role_label = role => ROLE_LABEL[String(role ?? '').toLowerCase()] || 'Worker';
    const is_open = (view, key, default_open = false) => Boolean(view.open?.has(key)) !== default_open;

    function tree_row({ key, level, status, cells, title, expandable = false, expanded = false, current = false, lane = false }) {
        const classes = ['pp-row', `s-${status}`, lane && 'lane', current && 'current', expandable && 'has-kids', expanded && 'expanded'].filter(Boolean).join(' ');
        const attrs = key == null ? '' : ` data-key="${escape_html(key)}"${expandable ? ` tabindex="0" role="button" aria-expanded="${expanded}"` : ''}`;
        const toggle = expandable
            ? '<svg class="pp-tog" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
            : '<span class="pp-tog-placeholder"></span>';
        return `<div class="${classes}" style="--lvl:${level}" title="${escape_html(title)}"${attrs}>${toggle}${icon(status)}${cells}</div>`;
    }

    function package_time(item) {
        if (item.status === 'done') return duration_text(item.duration_ms);
        if (item.since != null) return `<span data-tick="${escape_html(item.id)}">${mmss(elapsed_seconds(item.since))}</span>`;
        return '–';
    }

    function agent_row(agent, package_item, level) {
        let status = agent.status === 'cancelled' ? 'parked' : normalized_status(agent.status);
        if (status === 'run' && role_label(agent.role) !== 'Worker') status = 'review';
        const label = role_label(agent.role);
        let time = '–';
        if (agent.status === 'done') {
            time = agent.started_at != null && agent.ended_at != null
                ? duration_text(Math.max(0, agent.ended_at - agent.started_at))
                : '–';
        } else if (agent.status === 'run' && package_item.since != null) {
            time = `<span data-tick="${escape_html(package_item.id)}">${mmss(elapsed_seconds(package_item.since))}</span>`;
        }
        const time_text = agent.status === 'run' && package_item.since != null
            ? mmss(elapsed_seconds(package_item.since))
            : time === '–' ? '' : time;
        const cells = `<span class="pp-name"><span class="pp-role">${label}</span> · ${escape_html(agent.id)}</span><span class="pp-time">${time}</span>`;
        const title = `${label} ${agent.id} – ${STATUS_LABEL[status]}${time_text ? `, ${time_text}` : ''}`;
        return tree_row({ level, status, cells, title, lane: true });
    }

    function package_row(item, level, view, default_open = false, current = false) {
        const agents = Array.isArray(item.agents) ? item.agents : [];
        const key = `package:${item.id}`;
        const expandable = agents.length > 0;
        const expanded = expandable && is_open(view, key, default_open);
        const status = normalized_status(item.status);
        const who = status === 'parked' ? 'wartet auf Entscheidung' : item.who || '–';
        const time_text = status === 'done' ? duration_text(item.duration_ms)
            : item.since != null ? mmss(elapsed_seconds(item.since)) : '–';
        const cells = `<span class="pp-id">${escape_html(item.id)}</span><span class="pp-name">${escape_html(item.name)}</span><span class="pp-who">${escape_html(who)}</span><span class="pp-time">${package_time(item)}</span>`;
        const row = tree_row({
            key, level, status, cells, expandable, expanded, current: current || status === 'run' || status === 'review',
            title: `${item.id} ${item.name} – ${STATUS_LABEL[status]}, ${who}${time_text !== '–' ? `, ${time_text}` : ''}`,
        });
        return row + (expanded ? agents.map(agent => agent_row(agent, item, level + 1)).join('') : '');
    }

    function release_row(release, view, current_id) {
        const packages = Array.isArray(release.packages) ? release.packages : [];
        const expandable = packages.length > 0;
        const key = `release:${release.id}`;
        const status = normalized_status(release.status);
        const current = release.id === current_id && ['run', 'blocked'].includes(status);
        const expanded = expandable && is_open(view, key, current);
        const count = release.package_count ?? packages.length;
        const who = status === 'blocked' ? 'angehalten'
            : status === 'open' && packages.length === 0 ? '' : `${count} Pakete`;
        let time = duration_text(release.duration_ms);
        if (status === 'run' && release.started_at != null) {
            time = `<span data-runtime="${escape_html(release.started_at)}">${elapsed_text(release.started_at)}</span>`;
        }
        const cells = `<span class="pp-id">${escape_html(release.id)}</span><span class="pp-name">${escape_html(release.name)}</span><span class="pp-who">${escape_html(who)}</span><span class="pp-time">${time}</span>`;
        const title = `${release.id} ${release.name} – ${STATUS_LABEL[status]}${status === 'blocked' ? ', wartet auf Deine Antwort' : packages.length === 0 ? ', noch keine Taskliste' : ''}`;
        const row = tree_row({
            key, level: 0, status, cells, expandable, expanded, current,
            title,
        });
        return row + (expanded ? packages.map(item => package_row(item, 1, view)).join('') : '');
    }

    function render(container, model, view) {
        if (!container || !model || !view) return;
        const bigrun = model.mode === 'bigrun';
        const run = model.run || {};
        const count = bigrun ? `${run.done ?? 0}/${run.total ?? 0}` : `${model.done ?? 0}/${model.total ?? 0}`;
        const started_at = bigrun ? run.started_at : model.started_at;
        const eta = bigrun ? run.eta_min : model.eta_min;
        const runtime = started_at == null ? '–' : `<span data-runtime="${escape_html(started_at)}">${elapsed_text(started_at)}</span>`;
        const summary = `${count} · ${runtime} · ${eta_text(eta)}`;
        const title = bigrun ? 'Großer Lauf' : `${model.release?.id ?? ''} ${model.release?.name ?? ''}`.trim();
        const entries = bigrun
            ? (Array.isArray(run.releases) ? run.releases : []).map(release => release_row(release, view, model.release?.id)).join('')
            : (Array.isArray(model.packages) ? model.packages : []).map(item => package_row(item, 0, view)).join('');
        const legend_statuses = bigrun ? ['open', 'run', 'review', 'done', 'parked', 'blocked'] : ['open', 'run', 'review', 'done', 'parked'];
        const legend = legend_statuses.map(status => `<span class="s-${status}">${icon(status)}${STATUS_LABEL[status]}</span>`).join('');
        const panel = container.ownerDocument.createElement('div');
        panel.className = 'progress-panel';
        panel.innerHTML = `<div class="pp-head"><span class="t">${escape_html(title)}</span><span class="s">${summary}</span></div><div class="pp-list">${entries}</div><div class="pp-legend">${legend}</div>`;
        const list = panel.querySelector('.pp-list');
        list.addEventListener('click', event => {
            const row = event.target.closest('[data-key]');
            if (row?.hasAttribute('role')) view.toggle(row.dataset.key);
        });
        list.addEventListener('keydown', event => {
            const row = event.target.closest('[data-key]');
            if (!row?.hasAttribute('role') || (event.key !== 'Enter' && event.key !== ' ')) return;
            event.preventDefault();
            view.toggle(row.dataset.key);
        });
        container.replaceChildren(panel);
    }

    window.monarch_progress_panel = { render };
})();
