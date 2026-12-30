'use strict';

const assert = require('node:assert/strict');
const { parse_tasks, parse_mission, bigrun_scope } = require('../src/mission');

const task_text = [
    '| ID | Paket | Dateien | Abhängig von | Modus | Review | Status |',
    '|---|---|---|---|---|---|---|',
    '| T1 | One | a.js | – | direct | B | läuft |',
    '| T2 | Two | b.js | – | direct | B | offen |',
    '| T3 | Three | c.js | – | direct | B | offen |',
    '| T4 | Four | d.js | T2, T3 | direct | B | offen |',
    '| T5 | Five | e.js | – | direct | B | offen |',
    '| T6 | Six | f.js | – | direct | B | offen |',
    '| T7 | Seven | g.js | – | direct | B | offen |',
    '| T8 | Eight | h.js | – | direct | B | offen |',
    '| T9 | Nine | i.js | – | direct | B | offen |',
    '| T10 | Ten | j.js | – | direct | B | offen |',
    '| T11 | Eleven | k.js | – | direct | B | offen |',
    '| T12 | Twelve | l.js | – | direct | B | offen |',
    '| T13 | Thirteen | m.js | – | direct | B | offen |',
].join('\n');

const mission_text = [
    '| Release | Thema | Voraussetzung | Review | Status |',
    '|---|---|---|---|---|',
    '| 0.28.0 | Big run | – | B | in Arbeit |',
    '| 0.29.0 | Chat updates | – | B | bereit |',
    '| 0.30.0 | Resume | 0.28.0 | B | bereit |',
    '| 0.31.0 | Cleanup | – | A | bereit |',
    '| 0.32.0 | Workspace | – | B | bereit |',
    '| 0.33.0 | Settings | – | A | bereit |',
    '| 0.34.0 | File updates | – | B | bereit |',
    '| 0.35.0 | Private repos | – | B | bereit |',
    '| 0.36.0 | Screenshots | – | A | bereit |',
    '| 0.37.0 | Queued messages | – | B | bereit |',
].join('\n');

const tasks = parse_tasks(task_text);
assert.equal(tasks.length, 13);
assert.equal(tasks.find((task) => task.id === 'T1').status, 'läuft');
assert.deepEqual(tasks.find((task) => task.id === 'T4').depends, ['T2', 'T3']);

const task_cases = parse_tasks(`| Other | Heading |
|---|---|
| ignored | row |

| ID | Paket | Dateien | Abhängig von | Modus | Review | Status |
|---|---|---|---|---|---|---|
| T1 | escaped \\| name | a.js | – | direct | B | läuft (minizilla_3) |
| T2 | Done | b.js | - | direct | B | Fertig |
| T3 | Unknown | c.js | | direct | B | xyz |
| T4 | Prefix | d.js | | direct | B | läuftx |
| T5 | Punctuation | e.js | | direct | B | Fertig! |
`);
assert.equal(task_cases[0].name, 'escaped | name');
assert.equal(task_cases[0].status, 'läuft');
assert.equal(task_cases[0].status_agent, 'minizilla_3');
assert.equal(task_cases[1].status, 'fertig');
assert.equal(task_cases[2].status, null);
assert.equal(task_cases[3].status, null);
assert.equal(task_cases[4].status, 'fertig');

const missions = parse_mission(mission_text);
assert.equal(missions.length, 10);
assert.equal(missions.find((mission) => mission.release === '0.28.0').status, 'in Arbeit');
assert.deepEqual(missions.find((mission) => mission.release === '0.30.0').requires, ['0.28.0']);
const hinted = parse_mission(`| Release | Thema | Voraussetzung | Review | Status |
|---|---|---|---|---|
| 9.9.9 | Example | – | B | geplant – F19 |
`);
assert.equal(hinted[0].status, 'geplant');
assert.equal(hinted[0].hint, 'F19');
const dashed_hint = parse_mission(`| Release | Thema | Voraussetzung | Review | Status |\n|---|---|---|---|---|\n| 9.9.10 | Example | – | B | geplant - F20 |\n`);
assert.equal(dashed_hint[0].hint, 'F20');
const bounded = parse_tasks(`| ID | Paket | Dateien | Abhängig von | Modus | Review | Status |\n|---|---|---|---|---|---|---|\n| T9 | Before end | a.js | – | direct | B | offen |\noutside table\n| T10 | After end | b.js | – | direct | B | offen |\n`);
assert.deepEqual(bounded.map(task => task.id), ['T9']);

function mission_with_statuses(statuses) {
    return parse_mission([
        '| Release | Thema | Voraussetzung | Review | Status |',
        '|---|---|---|---|---|',
        ...statuses.map(([release, status]) => `| ${release} | Topic | – | B | ${status ?? ''} |`)
    ].join('\n'));
}

const ready_and_done = mission_with_statuses([
    ['1.0.0', 'bereit'], ['1.1.0', 'umgesetzt'], ['1.2.0', 'bereit']
]);
const scoped = bigrun_scope(ready_and_done);
assert.deepEqual(scoped, {
    ok: true,
    releases: [ready_and_done[0], ready_and_done[2]],
    first: '1.0.0',
    last: '1.2.0',
    count: 2
});
const planned = mission_with_statuses([['2.0.0', 'bereit'], ['2.1.0', 'geplant']]);
assert.deepEqual(bigrun_scope(planned), {
    ok: false,
    reason: 'blocked',
    blocking: [{ release: '2.1.0', status: 'geplant' }]
});
const unknown = mission_with_statuses([['3.0.0', 'bereit'], ['3.1.0', null]]);
assert.deepEqual(bigrun_scope(unknown), {
    ok: false,
    reason: 'blocked',
    blocking: [{ release: '3.1.0', status: null }]
});
assert.deepEqual(bigrun_scope(mission_with_statuses([['4.0.0', 'umgesetzt']])), {
    ok: false,
    reason: 'none',
    blocking: []
});
