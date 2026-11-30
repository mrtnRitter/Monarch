'use strict';
/** ORCA commands: "### ORCA: <action> [target]" blocks at the end of an agent answer. */

const header_pattern = /^###[ \t]*ORCA:[ \t]*(\w+)[ \t]*(\S*)[ \t]*$/;
const fence_pattern = /^(`{3,}|~{3,})/;

function _closes_fence(line, fence) {
    const trimmed = line.trim();
    return trimmed.length >= fence.length && trimmed[0] === fence[0] && /^(`+|~+)$/.test(trimmed);
}

/**
 * Split an answer into the text for the user and its ORCA commands.
 * Headers inside fenced code blocks are ignored. Each body runs until the next header or the end.
 * Returns {text, commands: [{action, target, body}]}.
 */
function parse_commands(text) {
    const lines = (text || '').split('\n');
    const headers = [];
    let fence = null;
    lines.forEach((line, index) => {
        if (fence) {
            if (_closes_fence(line, fence)) fence = null;
            return;
        }
        const opening = line.match(fence_pattern);
        if (opening) {
            fence = opening[1];
            return;
        }
        const match = line.match(header_pattern);
        if (match) headers.push({ index, action: match[1].toLowerCase(), target: match[2] || null });
    });
    if (!headers.length) return { text: (text || '').trim(), commands: [] };
    const commands = headers.map((header, position) => {
        const end = position + 1 < headers.length ? headers[position + 1].index : lines.length;
        return { action: header.action, target: header.target, body: lines.slice(header.index + 1, end).join('\n').trim() };
    });
    return { text: lines.slice(0, headers[0].index).join('\n').trim(), commands };
}

/**
 * Parse dependency, role settings and spawned-attachment lines from a spawn brief.
 * AFTER accepts any configured co-agent name or spawn_N.
 */
function parse_spawn_body(body, co_agent_names = 'coagent') {
    const names = [...new Set((Array.isArray(co_agent_names) ? co_agent_names : [co_agent_names]).filter(name => typeof name === 'string' && name))];
    const names_by_lower = new Map(names.map(name => [name.toLowerCase(), name]));
    const escaped_names = names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
    const name_pattern = escaped_names.length ? escaped_names.join('|') : '(?!)';
    const after_pattern = new RegExp(`^\\s*AFTER:\\s*(spawn|${name_pattern})_(\\d+)\\s*$`, 'i');
    const after = [];
    const invalid_after = [];
    const invalid_lines = [];
    const lines = (body || '').split('\n');
    const remaining = lines.filter(line => {
        if (!/^\s*AFTER\s*:/i.test(line)) return true;
        const match = line.match(after_pattern);
        if (match) {
            const target = match[1].toLowerCase() === 'spawn' ? 'spawn' : names_by_lower.get(match[1].toLowerCase());
            if (target) after.push(`${target}_${match[2]}`);
            else invalid_after.push(line.trim());
        } else invalid_after.push(line.trim());
        return false;
    });
    const attachments = remaining
        .map(line => line.match(/^\s*ATTACH:\s*`?(spawn_\d+)`?\s*$/i)?.[1]?.toLowerCase())
        .filter(Boolean);
    const setting_lines = (label) => lines.filter(line => new RegExp(`^\\s*${label}\\s*:`, 'i').test(line));
    const role_line = setting_lines('ROLE')[0];
    const role = role_line === undefined ? null : role_line.replace(/^\s*ROLE\s*:/i, '').trim().toLowerCase();
    let timeout = null;
    let review = null;
    let timeout_seen = false;
    let review_seen = false;
    for (const line of lines) {
        if (/^\s*TIMEOUT\s*:/i.test(line)) {
            const match = line.match(/^\s*TIMEOUT\s*:\s*(\d+)\s*$/i);
            const value = match ? Number(match[1]) : NaN;
            if (!Number.isSafeInteger(value) || value <= 0) invalid_lines.push(line.trim());
            else if (!timeout_seen) timeout = value;
            timeout_seen = true;
        }
        if (/^\s*REVIEW\s*:/i.test(line)) {
            const match = line.match(/^\s*REVIEW\s*:\s*([AB])\s*$/i);
            if (!match) invalid_lines.push(line.trim());
            else if (!review_seen) review = match[1].toUpperCase();
            review_seen = true;
        }
    }
    return {
        body: remaining.join('\n').trim(),
        after: [...new Set(after)],
        attachment_spawns: [...new Set(attachments)],
        invalid_after,
        role,
        timeout,
        review,
        invalid_lines,
    };
}

module.exports = { parse_commands, parse_spawn_body };
