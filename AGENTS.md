# AGENTS.md – monarch

Binding for every co-agent working on this repo, unless the brief says otherwise.

## Layout

- `.agent/tasks.md` is the versioned task list for the running release.
- `.monarch/` holds local state such as `bigrun.json` and downloads; it is not versioned.
- `docs/mission.md` is the release roadmap; `docs/spec.md` is the file and behavior contract.
- `docs/ui-rules.md` applies to every UI package.
- `vscode/src/` extension code (CommonJS, Node 18+, no npm dependencies at runtime)
- `vscode/media/` webview (chat window): `chat.js`, `chat_host.js`, `chat_layout.js`, `chat.css`, …
- `vscode/test/` local tests: plain Node scripts with `node:assert/strict`, one file per topic, no network
- `vscode/package.json` manifest and settings · `vscode/build_vsix.py` builds the VSIX (do not build unless briefed)
- `skills/` awork skills (German), `zillas/` agent prompts (German), `README.md` (English)

## Setup (before tests; run this command in each test shell)

```bash
command -v npm >/dev/null || { mkdir -p /tmp/nd && curl -fsSL https://nodejs.org/dist/v22.11.0/node-v22.11.0-linux-x64.tar.gz | tar -xz -C /tmp/nd; }; export PATH=/tmp/nd/node-v22.11.0-linux-x64/bin:$PATH; [ -d /tmp/nodedeps/node_modules/jsdom ] || npm install --silent --prefix /tmp/nodedeps jsdom@26.1.0
```

jsdom stays pinned to 26.1.0 (27+ fails under Node 22.11 with `ERR_REQUIRE_ESM`).

The repo snapshot has no `.git`. Base state for diffs: `git clone --depth 1 https://github.com/mrtnRitter/Monarch /tmp/base` (not below `/workspace`); `SNAPSHOT.md` lists the overlaid files. Missing git metadata is no blocker.

## Tests

```bash
cd /tmp/repo/vscode
timeout 160s env NODE_PATH=/tmp/nodedeps/node_modules node test/<name>_test.js  # one test
timeout 160s bash -c 'fail=0; for f in test/*_test.js; do NODE_PATH=/tmp/nodedeps/node_modules node "$f" >/dev/null 2>&1 || { echo "FAIL $f"; fail=1; }; done; echo "exit $fail"; exit "$fail"'  # full suite
```

Test map (name → main target): `mission` → `src/mission.js` · `progress` → `src/progress.js` · `bigrun`, `bigrun_panels` → `src/bigrun.js`, `src/chat_panels.js` · `session_progress` → `src/session.js` · `chat_view_progress` → `src/chat_view.js` · `webview_progress`, `webview_progress_panel` → `media/progress.js`, `media/progress_panel.js` · `webview_bigrun_card` → `media/chat.js`.

Other tests: `auto_commit`, `session_activity`, `session_limits`, `session_relay`, `session_time`, `staging` → `src/session.js` (staging also `src/files.js`) · `cross_repo`, `snapshot` → `src/session.js`, `src/snapshot.js` · `relay_diff` → `src/session.js`, `src/diff.js` · `notes` → `src/notes.js`, `src/repo.js`, `src/session.js` · `repo_context` → `src/repo.js` · `spawn_roles` → `src/orca.js`, `src/session.js` · `chat_html_layout` → `src/chat_html.js` · `chat_layout` → `media/chat_layout.js` · `chat_scroll` → `media/chat_scroll.js` · `chat_time` → `media/chat_time.js` · `webview_notes`, `webview_question` → `media/chat.js`, `media/chat_host.js` · `chat_panels` → `src/chat_panels.js` · `extension_panels` → `src/extension.js` · `git` → `src/git.js` · `terminal` → `src/chat_view.js` · `venv` → `src/venv.js` · `workspace` → `src/workspace.js` · `chat_view_agent`, `chat_view_notes_groups`, `chat_view_notes_width`, `chat_view_repo`, `chat_view_summary`, `chat_view_workspace_add` → `src/chat_view.js`.

`vscode` is mocked in tests via `Module._load` (see `test/chat_view_agent_test.js`); the awork client via a plain object (see `test/staging_test.js`).

## Conventions

- snake_case for variables, functions, methods; `'use strict';` at the top of `src/` files
- small functions, early returns, no dead code; JSDoc only for contracts and non-obvious semantics
- comments only for workarounds and limits, short plain English
- UI text is German; internal code and identifiers are English
- Mission is the release roadmap; Spec is the file and behavior contract
- LF line endings, UTF-8; deliver complete files under the same repo path
- every external wait (git, network, timers, VS Code events) has a time limit, is abortable and cleans up listeners and timers
- a test for a fixed bug fails at the base state and passes afterwards; controlled fakes that never answer, answer late or fail

## Limits

- do not touch `vscode/*.vsix`, `.monarch/`, `.gitignore`; `README.md`, `skills/`, `zillas/` only when the brief says so
- do not deliver `vscode/package.json` (download blocked); report any required changes in the reply
- no network in tests (local temp git repos and bare remotes are fine)
- grep checks for old references apply to `vscode/src/` and `vscode/media/` only, not to tests
