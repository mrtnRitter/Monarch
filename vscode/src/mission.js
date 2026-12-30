'use strict';

const task_columns = ['ID', 'Paket', 'Dateien', 'Abhängig von', 'Modus', 'Review', 'Status'];
const mission_columns = ['Release', 'Thema', 'Voraussetzung', 'Review', 'Status'];
const task_statuses = ['offen', 'läuft', 'Prüfung', 'fertig', 'geparkt'];
const mission_statuses = ['geplant', 'bereit', 'in Arbeit', 'umgesetzt', 'abgenommen', 'geparkt'];

function _split_row(line) {
    let content = line.trim();
    if (content.startsWith('|')) content = content.slice(1);
    if (content.endsWith('|')) content = content.slice(0, -1);

    const cells = [];
    let cell = '';
    for (let index = 0; index < content.length; index++) {
        const character = content[index];
        if (character === '\\' && content[index + 1] === '|') {
            cell += '|';
            index++;
        } else if (character === '|') {
            cells.push(cell.trim());
            cell = '';
        } else {
            cell += character;
        }
    }
    cells.push(cell.trim());
    return cells;
}

function _is_separator(cells) {
    return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function _parse_table(text, columns) {
    if (typeof text !== 'string') return [];
    const lines = text.split(/\r?\n/);

    for (let header_index = 0; header_index < lines.length; header_index++) {
        if (!lines[header_index].trimStart().startsWith('|')) continue;
        const header = _split_row(lines[header_index]);
        if (header.length !== columns.length || !header.every((cell, index) => cell === columns[index])) continue;

        const rows = [];
        let row_index = header_index + 1;
        if (row_index < lines.length && _is_separator(_split_row(lines[row_index]))) row_index++;
        for (; row_index < lines.length && lines[row_index].trimStart().startsWith('|'); row_index++) {
            const cells = _split_row(lines[row_index]);
            if (_is_separator(cells) || !cells[0]) continue;
            rows.push(columns.map((_, index) => cells[index] || ''));
        }
        return rows;
    }
    return [];
}

function _list_values(value) {
    const trimmed = value.trim();
    if (!trimmed || trimmed === '–' || trimmed === '-') return [];
    return trimmed.split(',').map((item) => item.trim()).filter(Boolean);
}

function _status_value(value, statuses) {
    const trimmed = value.trim();
    const ordered = [...statuses].sort((left, right) => right.length - left.length);
    const escaped = ordered.map((status) => status.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const match = new RegExp(`^(${escaped.join('|')})(?=$|[^\\p{L}\\p{N}_])`, 'iu').exec(trimmed);
    if (!match) return { status: null, remainder: '' };
    const canonical = statuses.find((status) => status.toLowerCase() === match[1].toLowerCase());
    return { status: canonical, remainder: trimmed.slice(match[0].length) };
}

/** Parse task rows from the first matching Markdown table. @param {string} text Markdown text. @returns {Array<object>} Parsed task rows. */
function parse_tasks(text) {
    return _parse_table(text, task_columns).map(([id, name, files, dependency_text, mode, review, status_text]) => {
        const parsed_status = _status_value(status_text, task_statuses);
        const agent_match = parsed_status.status === 'läuft' ? /\(([^)]*)\)/.exec(parsed_status.remainder) : null;
        return {
            id,
            name,
            files,
            depends: _list_values(dependency_text),
            mode,
            review,
            status: parsed_status.status,
            status_agent: agent_match ? agent_match[1].trim() : null
        };
    });
}

/** Parse mission rows from the first matching Markdown table. @param {string} text Markdown text. @returns {Array<object>} Parsed release rows. */
function parse_mission(text) {
    return _parse_table(text, mission_columns).map(([release, topic, requirement_text, review, status_text]) => {
        const parsed_status = _status_value(status_text, mission_statuses);
        const hint_match = parsed_status.status ? /\s+[–-]\s+(.*)$/.exec(parsed_status.remainder) : null;
        return {
            release,
            topic,
            requires: _list_values(requirement_text),
            review,
            status: parsed_status.status,
            hint: hint_match ? hint_match[1].trim() : null
        };
    });
}

/** Select ready releases or report every release that blocks a big run. @param {Array<object>} rows Parsed mission rows. @returns {object} Big-run scope or blocking statuses. */
function bigrun_scope(rows) {
    const releases = [];
    const blocking = [];
    const skipped = new Set(['umgesetzt', 'abgenommen', 'geparkt']);
    for (const row of rows) {
        if (skipped.has(row.status)) continue;
        if (row.status === 'bereit') releases.push(row);
        else blocking.push({ release: row.release, status: row.status });
    }
    if (blocking.length) return { ok: false, reason: 'blocked', blocking };
    if (!releases.length) return { ok: false, reason: 'none', blocking: [] };
    return {
        ok: true,
        releases,
        first: releases[0].release,
        last: releases[releases.length - 1].release,
        count: releases.length
    };
}

module.exports = { parse_tasks, parse_mission, bigrun_scope, task_columns, mission_columns };
