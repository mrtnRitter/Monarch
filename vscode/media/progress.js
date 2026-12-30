'use strict';

(() => {
    const CONFIGS = [
        { sm: 0, drop: 0, level: 3 }, { sm: 0, drop: 0, level: 2 }, { sm: 0, drop: 0, level: 1 },
        { sm: 1, drop: 0, level: 1 }, { sm: 1, drop: 0, level: 0 }, { sm: 1, drop: 1, level: 0 },
        { sm: 2, drop: 1, level: 0 }, { sm: 2, drop: 2, level: 0 },
    ];
    const LABEL = { open: 'offen', run: 'läuft', review: 'Prüfung', done: 'fertig', parked: 'geparkt', blocked: 'angehalten' };
    const ICON = {
        open: '<circle cx="8" cy="8" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/>',
        run: '<path d="M5.5 3.5v9l7-4.5z" fill="currentColor"/>',
        review: '<circle cx="7" cy="7" r="3.75" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.9 9.9l3.4 3.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
        done: '<path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
        parked: '<path d="M5.75 4v8M10.25 4v8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    };
    ICON.blocked = ICON.parked;
    const escape_html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const mmss = seconds => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.floor(Math.max(0, seconds) % 60)).padStart(2, '0')}`;
    const minutes_text = minutes => {
        const value = Math.floor(Math.max(0, minutes));
        if (value < 60) return `${value} min`;
        const hours = Math.floor(value / 60);
        const remainder = value % 60;
        return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
    };
    const eta_text = value => value == null ? 'ETA –' : value === 0 ? 'fertig' : `ETA ~${minutes_text(value)}`;
    const icon = status => `<svg class="st-icon" viewBox="0 0 16 16" aria-hidden="true">${ICON[status] || ICON.open}</svg>`;
    const live = item => item.since != null;
    const is_anchor = item => item.status === 'run' || item.status === 'review';
    const current_seconds = since => Math.max(0, (Date.now() - since) / 1000);
    const elapsed_text = started_at => minutes_text((Date.now() - (started_at ?? Date.now())) / 60000);

    function detail_for(level, rank) {
        if (level === 3) return 'full';
        if (rank > 0) return level === 0 ? 'id' : 'dots';
        return ['time', 'who', 'full'][level];
    }

    function step_html(item, detail) {
        const status = LABEL[item.status] ? item.status : 'open';
        const done_details = status === 'done' ? [
            Number.isFinite(item.duration_ms) ? `${Math.round(item.duration_ms / 60000)} min` : null,
            ...(Array.isArray(item.agents) && item.agents.length ? [`Co-Agenten: ${item.agents.map(agent => `${agent.id} (${agent.role})`).join(', ')}`] : []),
        ].filter(Boolean).join(' · ') : '';
        const details = status === 'done' && done_details
            ? ` – ${done_details}`
            : live(item) ? ` (${item.who || ''}, ${mmss(current_seconds(item.since))})` : '';
        const title = `${item.id} ${item.name} – ${LABEL[status]}${details}${status === 'parked' ? ': wartet auf Entscheidung' : ''}`;
        let inner = `${icon(status)}<span class="st-id">${escape_html(item.id)}</span>`;
        if (detail === 'full') inner += `<span class="st-name">${escape_html(item.name)}</span>`;
        if (live(item)) {
            if (detail === 'full' || detail === 'who') inner += `<span class="st-who">– ${escape_html(item.who)}</span>`;
            if (detail === 'full' || detail === 'who' || detail === 'time') inner += `<span class="st-time" data-tick="${escape_html(item.id)}">${mmss(current_seconds(item.since))}</span>`;
        }
        if (detail === 'dots') inner += '<span class="st-more">…</span>';
        return `<span class="pb-step s-${status}" title="${escape_html(title)}">${inner}</span>`;
    }

    function draw(bar, model, start, end, level) {
        const items = model.packages || [];
        const current = items.map((item, index) => is_anchor(item) ? index : -1).filter(index => index >= 0);
        bar.querySelector('.pb-steps').innerHTML = items.slice(start, end + 1).map((item, offset) => {
            const rank = current.indexOf(start + offset);
            return step_html(item, rank < 0 ? 'id' : detail_for(level, rank));
        }).join('<span class="pb-dot">·</span>');
    }

    const fits = bar => {
        const steps = bar.querySelector('.pb-steps');
        return steps.scrollWidth <= steps.clientWidth + 0.5;
    };

    function fit_bar(bar, model) {
        const items = model.packages || [];
        const count = items.length;
        if (!count) return;
        const current = items.map((item, index) => is_anchor(item) ? index : -1).filter(index => index >= 0);
        let first = current.length ? current[0] : items.findIndex(item => item.status === 'open');
        if (first < 0) first = count - 1;
        const last = current.length ? current[current.length - 1] : first;
        const ranges = [[Math.max(0, first - 1), Math.min(count - 1, last + 1)], [first, Math.min(count - 1, last + 1)], [first, last]];
        let chosen = null;
        for (const config of CONFIGS) {
            bar.classList.toggle('sm1', config.sm === 1);
            bar.classList.toggle('sm2', config.sm === 2);
            const [start, end] = ranges[config.drop];
            draw(bar, model, start, end, config.level);
            if (fits(bar)) { chosen = { start, end, level: config.level }; break; }
        }
        if (!chosen) return;
        let { start, end } = chosen;
        while (end + 1 < count) {
            draw(bar, model, start, end + 1, chosen.level);
            if (!fits(bar)) break;
            end += 1;
        }
        while (start > 0) {
            draw(bar, model, start - 1, end, chosen.level);
            if (!fits(bar)) break;
            start -= 1;
        }
        draw(bar, model, start, end, chosen.level);
    }

    function create(zone) {
        if (!zone) return { update() {}, dispose() {} };
        let model = null;
        let bar = null;
        let interval = null;
        let is_open = false;
        let disposed = false;
        const open = new Set();
        const observer = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(() => {
            try { if (bar && model) fit_bar(bar, model); } catch (error) { fail(error); }
        }) : null;

        function stop_interval() {
            if (interval === null) return;
            window.clearInterval(interval);
            interval = null;
        }

        function tick() {
            if (!model) return;
            for (const node of zone.querySelectorAll('[data-tick]')) {
                const item = model.packages?.find(candidate => candidate.id === node.dataset.tick);
                if (item) node.textContent = mmss(current_seconds(item.since));
            }
            for (const node of zone.querySelectorAll('[data-runtime]')) {
                node.textContent = elapsed_text(Number(node.dataset.runtime));
            }
        }

        function sync_interval() {
            if (model) {
                if (interval === null) interval = window.setInterval(tick, 1000);
            } else stop_interval();
        }

        function make_bar() {
            const packages = model.packages || [];
            const is_bigrun = model.mode === 'bigrun';
            const run = model.run;
            const release = model.release || {};
            const has_packages = packages.length > 0;
            const node = document.createElement('div');
            node.className = 'progress-bar';
            node.tabIndex = 0;
            node.setAttribute('role', 'button');
            node.setAttribute('aria-expanded', String(is_open));
            node.title = is_open ? 'Zuklappen' : is_bigrun ? 'Alle Releases anzeigen' : 'Alle Pakete anzeigen';
            const prefix = is_bigrun
                ? `<span class="pb-prefix${release.blocked ? ' blocked' : ''}" title="${escape_html(`Release ${release.id}${release.blocked ? ' – angehalten, wartet auf Deine Antwort' : ''}`)}">${release.blocked ? icon('parked') : ''}${escape_html(release.id)}</span>`
                : '';
            const parts = [];
            if (is_bigrun && has_packages) parts.push(`<span class="sm-count" title="${escape_html(`${model.done} von ${model.total} Paketen fertig (${release.id})`)}">${escape_html(`${model.done}/${model.total}`)}</span>`);
            else if (!is_bigrun) parts.push(`<span class="sm-count" title="${escape_html(`${model.done} von ${model.total} Paketen fertig`)}">${escape_html(`${model.done}/${model.total}`)}</span>`);
            if (is_bigrun && run) parts.push(`<span class="sm-run" title="${escape_html(`Großer Lauf: ${run.done} von ${run.total} Releases fertig`)}">Lauf ${escape_html(`${run.done}/${run.total}`)}</span>`);
            const started_at = is_bigrun ? run?.started_at : model.started_at;
            if (started_at != null) parts.push(`<span class="sm-time" title="${is_bigrun ? 'Laufzeit des Großen Laufs' : 'Laufzeit dieses Releases'}" data-runtime="${Number(started_at)}">${elapsed_text(started_at)}</span>`);
            const eta = is_bigrun ? run?.eta_min : model.eta_min;
            const eta_title = is_bigrun
                ? `Restzeit des Großen Laufs: Rest von ${release.id} (${eta_text(model.eta_min)}) + Median der fertigen Releases × offene Releases`
                : 'Restzeit dieses Releases: Median der fertigen Pakete × offene Pakete ÷ parallel arbeitende Minis; ab 2 fertigen Paketen, auf 5 min gerundet';
            if (eta !== undefined) parts.push(`<span class="sm-eta" title="${escape_html(eta_title)}">${eta_text(eta)}</span>`);
            const fill = Number.isFinite(model.fill) ? Math.max(0, Math.min(1, model.fill)) * 100 : 0;
            node.innerHTML = `${prefix}<span class="pb-steps"></span><span class="pb-summary">${parts.join('')}</span><svg class="pb-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 10l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="pb-fill" style="width:${fill}%"></span>`;
            node.classList.toggle('open', is_open);
            node.addEventListener('click', () => set_open(!is_open));
            node.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); set_open(!is_open); }
                else if (event.key === 'Escape' && is_open) { event.preventDefault(); set_open(false); }
            });
            return node;
        }

        function render(options = {}) {
            if (disposed || !model) return;
            const active = zone.ownerDocument.activeElement;
            const keep_focus = active === bar;
            const focus_key = active && zone.contains(active) ? active.dataset.key : null;
            const old_list = zone.querySelector('.pp-list');
            const old_scroll_top = old_list?.scrollTop ?? 0;
            const anchor = old_list && !options.scroll_current ? (() => {
                const list_rect = old_list.getBoundingClientRect();
                const rows = [...old_list.querySelectorAll('[data-key]')];
                const row = options.anchor_key
                    ? rows.find(candidate => candidate.dataset.key === options.anchor_key)
                    : rows.find(candidate => {
                        const rect = candidate.getBoundingClientRect();
                        return rect.bottom > list_rect.top && rect.top < list_rect.bottom;
                    });
                if (!row) return null;
                return { key: row.dataset.key, offset: row.getBoundingClientRect().top - list_rect.top };
            })() : null;
            const panel_host = document.createElement('div');
            panel_host.className = 'progress-panel-host';
            bar = make_bar();
            zone.replaceChildren(panel_host, bar);
            if (is_open && typeof window.monarch_progress_panel?.render === 'function') {
                window.monarch_progress_panel.render(panel_host, model, { open, toggle: key => {
                    if (open.has(key)) open.delete(key); else open.add(key);
                    render({ anchor_key: key });
                } });
            }
            const list = panel_host.querySelector('.pp-list');
            if (list) {
                list.scrollTop = old_scroll_top;
                if (options.scroll_current) {
                    const current = list.querySelector('.pp-row.current');
                    if (current) {
                        const list_rect = list.getBoundingClientRect();
                        const row_rect = current.getBoundingClientRect();
                        const offset = row_rect.top - list_rect.top;
                        const target = model.mode === 'bigrun' ? row_rect.height : list.clientHeight / 2;
                        list.scrollTop = Math.max(0, list.scrollTop + offset - target);
                    }
                } else if (anchor) {
                    const target = [...list.querySelectorAll('[data-key]')].find(node => node.dataset.key === anchor.key);
                    if (target) {
                        const offset = target.getBoundingClientRect().top - list.getBoundingClientRect().top;
                        list.scrollTop += offset - anchor.offset;
                    }
                }
            }
            fit_bar(bar, model);
            if (keep_focus) bar.focus({ preventScroll: true });
            else if (focus_key) {
                const target = [...panel_host.querySelectorAll('[data-key]')].find(node => node.dataset.key === focus_key);
                (target || bar).focus({ preventScroll: true });
            }
            sync_interval();
        }

        function fail(error) {
            stop_interval();
            observer?.disconnect();
            zone.replaceChildren();
            bar = null;
            console.error('Fortschrittsanzeige konnte nicht gerendert werden.', error);
        }

        function set_open(value) {
            const opening = value && !is_open;
            is_open = value;
            if (opening) open.clear();
            try { render({ scroll_current: opening }); } catch (error) { fail(error); }
        }

        function on_keydown(event) {
            if (event.key === 'Escape' && is_open && zone.contains(event.target)) {
                event.preventDefault();
                set_open(false);
            }
        }
        zone.addEventListener('keydown', on_keydown);

        return {
            update(next_model) {
                if (disposed) return;
                model = next_model;
                if (model == null) {
                    stop_interval();
                    observer?.disconnect();
                    is_open = false;
                    bar = null;
                    zone.replaceChildren();
                    return;
                }
                try {
                    observer?.observe(zone);
                    render();
                } catch (error) { fail(error); }
            },
            dispose() {
                if (disposed) return;
                disposed = true;
                stop_interval();
                observer?.disconnect();
                zone.removeEventListener('keydown', on_keydown);
                zone.replaceChildren();
                bar = null;
                model = null;
            },
        };
    }

    window.monarch_progress = { create };
})();
