# AGENTS.md – monarch

Binding for every co-agent working on this repo, unless the brief says otherwise.

## Layout

- `vscode/src/` extension code (CommonJS, Node 18+, no npm dependencies at runtime)
- `vscode/media/` webview (chat window): `chat.js`, `chat_host.js`, `chat_layout.js`, `chat.css`, …
- `vscode/test/` local tests: plain Node scripts with `node:assert/strict`, one file per topic, no network
- `vscode/package.json` manifest and settings · `vscode/build_vsix.py` builds the VSIX (do not build unless briefed)
- `skills/` awork skills (German), `zillas/` agent prompts (German), `README.md` (English)

## Setup (run in every shell call that runs tests)

```bash
command -v npm >/dev/null || { mkdir -p /tmp/nd && curl -fsSL https://nodejs.org/dist/v22.11.0/node-v22.11.0-linux-x64.tar.gz | tar -xz -C /tmp/nd; }
export PATH=/tmp/nd/node-v22.11.0-linux-x64/bin:$PATH
[ -d /tmp/nodedeps/node_modules/jsdom ] || npm install --silent --prefix /tmp/nodedeps jsdom@26.1.0
```

jsdom stays pinned to 26.1.0 (27+ fails under Node 22.11 with `ERR_REQUIRE_ESM`).

The repo snapshot has no `.git`. Base state for diffs: `git clone --depth 1 https://github.com/mrtnRitter/Monarch /tmp/base` (not below `/workspace`); `SNAPSHOT.md` lists the overlaid files. Missing git metadata is no blocker.

## Tests

```bash
cd /tmp/repo/vscode
NODE_PATH=/tmp/nodedeps/node_modules node test/<name>_test.js        # one test
fail=0; for f in test/*_test.js; do NODE_PATH=/tmp/nodedeps/node_modules node "$f" >/dev/null 2>&1 || { echo "FAIL $f"; fail=1; }; done; echo "exit $fail"   # full suite
```

Test map (main target): `chat_layout` → `media/chat_layout.js` · `webview_*` → `media/chat.js`, `media/chat_host.js` (jsdom) · `chat_view_*`, `chat_html_layout` → `src/chat_view.js`, `src/chat_html.js` · `chat_panels`, `extension_panels` → `src/chat_panels.js`, `src/extension.js` · `git` → `src/git.js` · `workspace` → `src/workspace.js` · `venv` → `src/venv.js` · `staging`, `snapshot`, `relay_diff`, `session_*`, `cross_repo`, `notes` → `src/session.js` (+ `diff.js`, `snapshot.js`, `notes.js`).

`vscode` is mocked in tests via `Module._load` (see `test/chat_view_agent_test.js`); the awork client via a plain object (see `test/staging_test.js`).

## Conventions

- snake_case for variables, functions, methods; `'use strict';` at the top of `src/` files
- small functions, early returns, no dead code; JSDoc only for contracts and non-obvious semantics
- comments only for workarounds and limits, short plain English
- LF line endings, UTF-8; deliver complete files under the same repo path
- every external wait (git, network, timers, VS Code events) has a time limit, is abortable and cleans up listeners and timers
- a test for a fixed bug fails at the base state and passes afterwards; controlled fakes that never answer, answer late or fail

## Limits

- do not touch `vscode/*.vsix`, `.monarch/`, `.gitignore`; `README.md`, `skills/`, `zillas/` only when the brief says so
- no network in tests (local temp git repos and bare remotes are fine)
- grep checks for old references apply to `vscode/src/` and `vscode/media/` only, not to tests
