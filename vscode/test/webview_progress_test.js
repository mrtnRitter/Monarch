'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync(path.join(__dirname, '../media/progress.js'), 'utf8');
const dom = new JSDOM('<!doctype html><div class="progress-zone"></div>', { runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
let fake_now = Date.now();
window.Date.now = () => fake_now;
const zone = window.document.querySelector('.progress-zone');
let observer_instance;
window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; this.disconnected = false; observer_instance = this; }
    observe(target) { this.target = target; this.disconnected = false; }
    disconnect() { this.disconnected = true; }
};
const timers = new Map();
let next_timer = 0;
window.setInterval = callback => {
    const id = ++next_timer;
    timers.set(id, callback);
    return id;
};
window.clearInterval = id => timers.delete(id);
window.eval(script);

const empty_progress = window.monarch_progress.create(null);
assert.equal(typeof empty_progress.update, 'function');
assert.equal(typeof empty_progress.dispose, 'function');
empty_progress.update({ mode: 'release' });
empty_progress.update(null);
empty_progress.dispose();
assert.equal(timers.size, 0, 'disposing progress stops the interval');

const now = fake_now;
const model = {
    mode: 'release', now, release: { id: null, name: null, blocked: false },
    packages: [
        { id: 'T1', name: 'Erstes Paket', status: 'done', who: null, since: null, duration_ms: 60000, agents: [{ id: 'agent-done', role: 'Worker', status: 'done', started_at: now - 60000, ended_at: now }] },
        { id: 'T2', name: 'Zweites Paket', status: 'done', who: null, since: null, duration_ms: 70000, agents: [] },
        { id: 'T3', name: 'Drittes Paket', status: 'run', who: 'Mini', since: now - 65000, duration_ms: null, agents: [] },
        { id: 'T4', name: 'Viertes Paket', status: 'open', who: null, since: null, duration_ms: null, agents: [] },
        { id: 'T5', name: 'Fünftes Paket', status: 'open', who: null, since: null, duration_ms: null, agents: [] },
    ],
    done: 2, total: 5, started_at: now - 59000, eta_min: 10, fill: 0.4, run: null,
};

const progress = window.monarch_progress.create(zone);
progress.update(model);
const bar = zone.querySelector('.progress-bar');
assert.ok(bar);
assert.equal(bar.getAttribute('role'), 'button');
assert.match(bar.textContent, /2\/5/);
assert.match(bar.textContent, /ETA ~10 min/);
assert.equal(zone.querySelectorAll('.pb-step[title]').length, 5);
const done_title = zone.querySelector('.pb-step[title^="T1"]').title;
assert.match(done_title, /1 min/);
assert.match(done_title, /agent-done/);
assert.match(done_title, /Worker/);
assert.equal(zone.querySelector('.pb-fill').style.width, '40%');
assert.equal(timers.size, 1);
const rendered_bar = zone.querySelector('.progress-bar');
const initial_elapsed = zone.querySelector('[data-runtime]').textContent;
fake_now += 2000;
timers.values().next().value();
assert.equal(zone.querySelector('.progress-bar'), rendered_bar, 'ticks update text without rebuilding the bar');
assert.notEqual(zone.querySelector('[data-runtime]').textContent, initial_elapsed);
const no_running_package = {
    ...model,
    started_at: fake_now - 59000,
    packages: model.packages.map(item => ({ ...item, since: null })),
};
progress.update(no_running_package);
assert.equal(timers.size, 1, 'runtime keeps ticking when no package is running');
const no_package_bar = zone.querySelector('.progress-bar');
const elapsed_without_running_package = zone.querySelector('[data-runtime]').textContent;
fake_now += 2000;
timers.values().next().value();
assert.equal(zone.querySelector('.progress-bar'), no_package_bar, 'runtime ticks do not rebuild the bar');
assert.notEqual(zone.querySelector('[data-runtime]').textContent, elapsed_without_running_package);
progress.update({ ...no_running_package, eta_min: 0 });
assert.equal(timers.size, 1, 'the interval keeps running when ETA is zero');
progress.update(null);
assert.equal(timers.size, 0, 'clearing progress stops the interval');
progress.update({ ...no_running_package, eta_min: null });
assert.equal(timers.size, 1, 'an unknown ETA keeps runtime ticking');

const previous_scroll_width = Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, 'scrollWidth');
const previous_client_width = Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, 'clientWidth');
Object.defineProperty(window.HTMLElement.prototype, 'scrollWidth', { configurable: true, get() { return this.classList?.contains('pb-steps') ? 100 : 0; } });
Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return this.classList?.contains('pb-steps') ? 1 : 0; } });
const review_model = {
    ...model,
    packages: [
        { id: 'T1', name: 'Vorheriges', status: 'open', who: null, since: null, duration_ms: null, agents: [] },
        { id: 'T2', name: 'Prüfung ohne Zeit', status: 'review', who: null, since: null, duration_ms: null, agents: [] },
        { id: 'T3', name: 'Nächstes', status: 'open', who: null, since: null, duration_ms: null, agents: [] },
        { id: 'T4', name: 'Weiteres', status: 'open', who: null, since: null, duration_ms: null, agents: [] },
    ],
    done: 0, total: 4,
};
progress.update(review_model);
assert.deepEqual([...zone.querySelectorAll('.pb-step .st-id')].map(node => node.textContent), ['T2'], 'a review package without since stays visible at the tightest fit');
if (previous_scroll_width) Object.defineProperty(window.HTMLElement.prototype, 'scrollWidth', previous_scroll_width);
else delete window.HTMLElement.prototype.scrollWidth;
if (previous_client_width) Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', previous_client_width);
else delete window.HTMLElement.prototype.clientWidth;

progress.update(null);
assert.equal(zone.children.length, 0);
assert.equal(timers.size, 0);
assert.equal(observer_instance.disconnected, true);

progress.update(model);
assert.equal(observer_instance.disconnected, false);
zone.querySelector('.progress-bar').click();
assert.equal(zone.querySelector('.progress-bar').getAttribute('aria-expanded'), 'true');
assert.ok(zone.querySelector('.progress-panel-host'));
const esc = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
zone.querySelector('.progress-bar').dispatchEvent(esc);
assert.equal(zone.querySelector('.progress-bar').getAttribute('aria-expanded'), 'false');

let panel_call;
window.monarch_progress_panel = { render: (...args) => {
    panel_call = args;
    const list = window.document.createElement('div');
    list.className = 'pp-list';
    const row = window.document.createElement('button');
    row.dataset.key = 'package:T3';
    row.textContent = 'T3';
    list.append(row);
    args[0].append(list);
} };
zone.querySelector('.progress-bar').click();
assert.equal(panel_call[0], zone.querySelector('.progress-panel-host'));
assert.equal(panel_call[1], model);
assert.equal(typeof panel_call[2].open.has, 'function');
assert.equal(typeof panel_call[2].toggle, 'function');
zone.querySelector('.pp-list').scrollTop = 42;
zone.querySelector('[data-key="package:T3"]').focus();
progress.update({ ...model });
assert.equal(window.document.activeElement.dataset.key, 'package:T3', 'panel focus survives model updates');
assert.equal(zone.querySelector('.pp-list').scrollTop, 42, 'panel scroll position survives model updates');
const focused_bar = zone.querySelector('.progress-bar');
focused_bar.focus();
progress.update({ ...model });
assert.equal(zone.querySelector('.progress-bar').getAttribute('aria-expanded'), 'true');
assert.equal(window.document.activeElement, zone.querySelector('.progress-bar'));
window.monarch_progress_panel = { render() { throw new Error('panel render failed'); } };
assert.doesNotThrow(() => progress.update({ ...model }));
assert.equal(zone.children.length, 0, 'render failures are contained by the progress view');
window.monarch_progress_panel = null;
progress.update({ ...model });
zone.querySelector('.progress-bar').dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
assert.equal(zone.querySelector('.progress-bar').getAttribute('aria-expanded'), 'false');

const bigrun = {
    ...model, mode: 'bigrun', release: { id: '0.28.0', name: 'Fortschrittsbalken', blocked: false },
    run: { done: 1, total: 3, started_at: now - 3600000, eta_min: 45, releases: [] },
};
progress.update(bigrun);
assert.match(zone.querySelector('.progress-bar').textContent, /^0\.28\.0/);
assert.match(zone.querySelector('.progress-bar').textContent, /Lauf 1\/3/);
bigrun.release.blocked = true;
progress.update(bigrun);
assert.ok(zone.querySelector('.pb-prefix.blocked .st-icon'));
bigrun.run.eta_min = 0;
progress.update(bigrun);
assert.equal(timers.size, 1, 'big-run interval continues at zero run ETA');
progress.update(null);
assert.equal(timers.size, 0, 'clearing big-run progress stops the interval');
bigrun.run.eta_min = null;
progress.update(bigrun);
assert.equal(timers.size, 1, 'big-run uses the run ETA to keep runtime ticking');

progress.update({ ...model, eta_min: null });
assert.match(zone.querySelector('.progress-bar').textContent, /ETA –/);
progress.update({ ...model, eta_min: 0 });
assert.match(zone.querySelector('.progress-bar').textContent, /fertig/);
progress.dispose();
assert.equal(timers.size, 0);
assert.equal(observer_instance.disconnected, true);
progress.update(model);
assert.equal(timers.size, 0, 'updates after dispose cannot restart the interval');
assert.equal(zone.children.length, 0, 'updates after dispose cannot restore the bar');

const anchor_zone = window.document.createElement('div');
window.document.body.append(anchor_zone);
let anchor_offsets = { 'package:T1': -200, 'package:T2': -50, 'package:T3': 120 };
let shift_anchor_after_render = false;
const original_rect = window.HTMLElement.prototype.getBoundingClientRect;
const original_client_height = Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, 'clientHeight');
window.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.classList?.contains('pp-list')) return { top: 100, bottom: 300, height: 200, left: 0, right: 200, width: 200 };
    if (this.dataset?.key) {
        const list = this.closest('.pp-list');
        const top = 100 + (anchor_offsets[this.dataset.key] ?? -200) - (list?.scrollTop ?? 0);
        return { top, bottom: top + 20, height: 20, left: 0, right: 200, width: 200 };
    }
    return original_rect.call(this);
};
Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { configurable: true, get() {
    if (this.classList?.contains('pp-list')) return 200;
    return original_client_height?.get ? original_client_height.get.call(this) : 0;
} });
window.monarch_progress_panel = { render(container, anchor_model, view) {
    const list = window.document.createElement('div');
    list.className = 'pp-list';
    for (const item of anchor_model.packages) {
        const row = window.document.createElement('div');
        row.dataset.key = `package:${item.id}`;
        row.className = item.status === 'run' || item.status === 'review' ? 'pp-row current' : 'pp-row';
        row.textContent = item.id;
        row.addEventListener('click', () => view.toggle(row.dataset.key));
        list.append(row);
    }
    container.append(list);
    if (shift_anchor_after_render) {
        anchor_offsets = { ...anchor_offsets, 'package:T3': 160, 'package:T2': 160 };
        shift_anchor_after_render = false;
    }
} };
const anchor_progress = window.monarch_progress.create(anchor_zone);
const anchor_model = { ...model, eta_min: 0, packages: model.packages.slice(0, 3) };
anchor_progress.update(anchor_model);
anchor_zone.querySelector('.progress-bar').click();
let anchor_list = anchor_zone.querySelector('.pp-list');
assert.equal(anchor_list.scrollTop, 20, 'opening centers the current package in the list');
anchor_list.scrollTop = 100;
assert.equal(anchor_zone.querySelector('[data-key="package:T3"]').getBoundingClientRect().top - anchor_list.getBoundingClientRect().top, 20);
shift_anchor_after_render = true;
anchor_progress.update({ ...anchor_model, packages: [{ id: 'T0', name: 'Neu', status: 'open', agents: [] }, ...anchor_model.packages] });
anchor_list = anchor_zone.querySelector('.pp-list');
assert.equal(anchor_zone.querySelector('[data-key="package:T3"]').getBoundingClientRect().top - anchor_list.getBoundingClientRect().top, 20, 'model updates preserve the first visible row offset');
anchor_list.scrollTop = 100;
anchor_offsets = { ...anchor_offsets, 'package:T2': 120 };
const toggle_row = anchor_zone.querySelector('[data-key="package:T2"]');
assert.equal(toggle_row.getBoundingClientRect().top - anchor_list.getBoundingClientRect().top, 20);
shift_anchor_after_render = true;
toggle_row.click();
anchor_list = anchor_zone.querySelector('.pp-list');
assert.equal(anchor_zone.querySelector('[data-key="package:T2"]').getBoundingClientRect().top - anchor_list.getBoundingClientRect().top, 20, 'toggling preserves the toggled row offset');
anchor_progress.dispose();
window.HTMLElement.prototype.getBoundingClientRect = original_rect;
if (original_client_height) Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', original_client_height);
else delete window.HTMLElement.prototype.clientHeight;
window.monarch_progress_panel = null;

const panel_script = fs.readFileSync(path.join(__dirname, '../media/progress_panel.js'), 'utf8');
window.eval(panel_script);
const runtime_zone = window.document.createElement('div');
window.document.body.append(runtime_zone);
const runtime_progress = window.monarch_progress.create(runtime_zone);
const runtime_model = { ...model, packages: [], started_at: fake_now - 59000, eta_min: 10 };
runtime_progress.update(runtime_model);
runtime_zone.querySelector('.progress-bar').click();
const header_runtime = runtime_zone.querySelector('.pp-head .s [data-runtime]');
assert.ok(header_runtime, 'panel header runtime uses the shared ticker');
const runtime_node = header_runtime;
const runtime_text = runtime_node.textContent;
fake_now += 60000;
timers.values().next().value();
assert.equal(runtime_zone.querySelector('.pp-head .s [data-runtime]'), runtime_node, 'runtime ticks preserve the node');
assert.notEqual(runtime_node.textContent, runtime_text, 'runtime ticks update the text');
runtime_progress.dispose();

const open_zone = window.document.createElement('div');
window.document.body.append(open_zone);
const open_progress = window.monarch_progress.create(open_zone);
const old_package = { id: 'OLD-T1', name: 'Alt', status: 'done', agents: [{ id: 'old-agent', role: 'code', status: 'open' }] };
const current_package = { id: 'RUN-T1', name: 'Aktuell', status: 'run', since: fake_now - 1000, agents: [] };
const open_model = {
    ...model, mode: 'bigrun', release: { id: 'R2', name: 'Aktuell', blocked: false },
    packages: [current_package], eta_min: 10,
    run: { done: 0, total: 2, started_at: fake_now - 60000, eta_min: 10, releases: [
        { id: 'R1', name: 'Alt', status: 'done', packages: [old_package] },
        { id: 'R2', name: 'Aktuell', status: 'run', started_at: fake_now - 30000, packages: [current_package] },
    ] },
};
open_progress.update(open_model);
open_zone.querySelector('.progress-bar').click();
const release_runtime = open_zone.querySelector('[data-key="release:R2"] .pp-time [data-runtime]');
assert.ok(release_runtime, 'running release rows use the shared ticker');
const release_runtime_text = release_runtime.textContent;
fake_now += 60000;
timers.values().next().value();
assert.equal(open_zone.querySelector('[data-key="release:R2"] .pp-time [data-runtime]'), release_runtime, 'release ticks preserve the node');
assert.notEqual(release_runtime.textContent, release_runtime_text, 'release ticks update the text');
const old_release_row = open_zone.querySelector('[data-key="release:R1"]');
old_release_row.click();
assert.equal(open_zone.querySelector('[data-key="release:R1"]').getAttribute('aria-expanded'), 'true');
open_zone.querySelector('.progress-bar').click();
open_zone.querySelector('.progress-bar').click();
assert.equal(open_zone.querySelector('[data-key="release:R1"]').getAttribute('aria-expanded'), 'false', 'reopening clears previous expansion choices');
assert.equal(open_zone.querySelector('[data-key="release:R2"]').getAttribute('aria-expanded'), 'true', 'reopening expands only the running release');
open_progress.dispose();


dom.window.close();
