'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><div id="host"></div>', { runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
const panel_script = path.join(__dirname, '../media/progress_panel.js');
if (fs.existsSync(panel_script)) window.eval(fs.readFileSync(panel_script, 'utf8'));
assert.equal(typeof window.monarch_progress_panel?.render, 'function', 'the panel renderer is available');
const host = window.document.getElementById('host');
const calls = [];
const view = { open: new Set(), toggle: key => calls.push(key) };
const make_package = (id, agents = [], status = 'open') => ({
    id, name: `Paket ${id}`, status, who: status === 'run' ? 'minizilla' : null,
    since: status === 'run' ? Date.now() - 65000 : null, duration_ms: status === 'done' ? 125000 : null, agents,
});
const release_model = {
    mode: 'release', now: Date.now(), release: { id: '0.28.0', name: 'Fortschrittsbalken', blocked: false },
    packages: [
        make_package('T1'),
        make_package('T2', [{ id: 'a1', role: 'Review', status: 'open', started_at: null, ended_at: null }]),
        make_package('T3', [], 'run'), make_package('T4'),
    ],
    done: 1, total: 4, started_at: Date.now() - 180000, eta_min: 10, fill: 0.25, run: null,
};

window.monarch_progress_panel.render(host, release_model, view);
assert.equal(host.querySelectorAll('[data-key^="package:"]').length, 4, 'all four packages are listed');
for (const id of ['T1', 'T2', 'T3', 'T4']) assert.ok(host.querySelector(`[data-key="package:${id}"]`));
assert.match(host.querySelector('.pp-legend').textContent, /offen.*läuft.*Prüfung.*fertig.*geparkt/);
assert.equal(host.querySelector('[data-key="package:T2"]').getAttribute('aria-expanded'), 'false');
assert.ok(host.querySelector('.pp-row[data-key="package:T1"]'), 'every package row has its key');
assert.equal(host.querySelector('[data-key="package:T1"] svg.pp-tog'), null, 'a package without agents has no arrow');
assert.equal(host.querySelector('[data-key="package:T1"]').hasAttribute('aria-expanded'), false, 'a package without agents is not expandable');
const package_row = host.querySelector('[data-key="package:T2"]');
package_row.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
package_row.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
package_row.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
assert.deepEqual(calls, ['package:T2', 'package:T2', 'package:T2']);
view.open = new Set(['package:T2']);
window.monarch_progress_panel.render(host, release_model, view);
assert.equal(host.querySelector('[data-key="package:T2"]').getAttribute('aria-expanded'), 'true');
assert.ok([...host.querySelectorAll('.pp-role')].some(node => node.textContent === 'Review'));
const agent_row = host.querySelector('.pp-row.lane');
assert.equal(agent_row.children.length, 4, 'co-agent rows fill exactly the four lane columns');
assert.match(agent_row.querySelector('.pp-name').textContent, /Review · a1/);
assert.doesNotMatch(agent_row.title, /</, 'co-agent tooltips are plain text');
assert.match(agent_row.title, /a1/);
assert.match(agent_row.title, /offen/);

const running_release = {
    id: '0.29.0', name: 'Fortsetzen', status: 'run', package_count: 1, duration_ms: null,
    started_at: Date.now() - 65000, packages: [make_package('T2', [], 'run')],
};
const bigrun_model = {
    mode: 'bigrun', now: Date.now(), release: { id: '0.29.0', name: 'Fortsetzen', blocked: false },
    packages: running_release.packages, done: 0, total: 1, started_at: running_release.started_at,
    eta_min: 10, fill: 1 / 3,
    run: {
        done: 1, total: 3, started_at: Date.now() - 300000, eta_min: 30,
        releases: [
            { id: '0.28.0', name: 'Fertig', status: 'done', package_count: 1, duration_ms: 120000, started_at: Date.now() - 600000, packages: [make_package('T1', [], 'done')] },
            running_release,
            { id: '0.30.0', name: 'Noch offen', status: 'open', package_count: null, duration_ms: null, started_at: null, packages: null },
        ],
    },
};
view.open = new Set();
window.monarch_progress_panel.render(host, bigrun_model, view);
assert.equal(host.querySelectorAll('.pp-row.has-kids[data-key^="release:"]').length, 2, 'releases with packages are expandable');
const current_release = host.querySelector('[data-key="release:0.29.0"]');
assert.equal(current_release.getAttribute('aria-expanded'), 'true', 'the current release is open by default');
assert.equal(current_release.classList.contains('current'), true, 'the running release is marked current');
assert.equal(host.querySelector('[data-key="package:T2"]').classList.contains('current'), true, 'running packages are marked current');
assert.ok(host.querySelector('[data-key="package:T2"]'), 'the current release shows its package');
assert.equal(host.querySelector('.pp-row.s-done .pp-time').textContent, '2 min');
assert.ok(host.querySelector('[data-key="release:0.30.0"]'));
assert.equal(host.querySelector('[data-key="release:0.30.0"] .pp-who').textContent, '', 'open releases without packages show no package count');
assert.match(host.querySelector('[data-key="release:0.30.0"]').title, /noch keine Taskliste/);
assert.ok(host.querySelector('[data-key="release:0.29.0"] .pp-time [data-runtime]'), 'running release runtime is tickable');
assert.ok(host.querySelector('.pp-head .s [data-runtime]'), 'panel header runtime is tickable');
assert.equal(host.querySelector('[data-key="release:0.30.0"] svg.pp-tog'), null, 'release without packages has no arrow');
view.open = new Set(['release:0.29.0']);
window.monarch_progress_panel.render(host, bigrun_model, view);
assert.equal(host.querySelector('[data-key="release:0.29.0"]').getAttribute('aria-expanded'), 'false', 'the default-open release can be closed');
assert.equal(host.querySelector('[data-key="package:T2"]'), null);
running_release.status = 'blocked';
view.open = new Set();
window.monarch_progress_panel.render(host, bigrun_model, view);
const blocked_release = host.querySelector('[data-key="release:0.29.0"]');
assert.equal(blocked_release.getAttribute('aria-expanded'), 'true', 'the blocked current release is open by default');
assert.equal(blocked_release.classList.contains('current'), true, 'the blocked release is marked current');

dom.window.close();
