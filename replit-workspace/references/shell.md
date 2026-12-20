# Shells and the replit-shell helper

Shell sessions run in the workspace container. Panes in each browser tab attach to those sessions, and one session can show in several panes and tabs. A pane header reads `~/workspace: <last command>` and renames itself after every command; a trailing number is a session count, not an ID. Opening a workspace tab can add idle `bash` sessions, which Replit closes on its own. A container restart ends every session.

## Rules

- Work in a workspace tab you opened yourself. Creating a session in the user's own tab switches their pane away from whatever they were watching.
- Type only through the helper. It types into the one session it created in that tab, and every line it types starts with a unique `: aside-<key>;` no-op, so it can tell its own session from any other. It refuses when the pane is hidden, unreadable, shows a coding agent you did not start, or has switched to another session. When it refuses, call `replitShell.open(tab)` for a new session instead of working around the error.
- Do not click the terminal's text rows; that can switch the pane to another session.
- Output is readable only when the account setting Tools & files > User Settings > Project Editor > Advanced Developer Settings > `switch "Accessible Terminal Output"` is on. If the helper says terminal text is not readable, turn it on and tell the user: it applies to their whole Replit account, and Replit warns it can slow the terminal.
- Never `rm -rf /tmp/aside`: the helper keeps its scratch files there while a session is open.

## Load and open

```js
(0, eval)(await fs.readFile('<this skill folder>/scripts/replit-shell.js', 'utf8'));
const tab = await openTab('https://replit.com/@<user>/<app>');
await replitShell.open(tab);   // { session, rows, cols }
```

`open` shows the Shell tool if needed, creates a new bash session from the pane's header menu (`New Shell`), waits for its fresh prompt before typing anything, and tags that pane. Loading the file again resets the helper's memory of open sessions, so open again after reloading it. One session per tab; for a second session at the same time, open the workspace in another tab.

## API

| Call | Result |
|-|-|
| `run(tab, cmd, { timeoutMs, cwd, raw, maxBytes })` | `{ exit, out, bytes, timedOut }`. Runs `cmd` as a bash script in the workspace root (or `cwd`, relative to it), stdin from `/dev/null`. `out` is the exact stdout and stderr together, as a string or a Buffer with `raw: true`. Killed after `timeoutMs` (default 90000), then `exit` is 124 and `timedOut` is true. |
| `read(tab, path, { raw })` | Exact file contents as a string, or a Buffer with `raw: true`. Throws if the file cannot be read. |
| `write(tab, path, content)` | Creates or overwrites the file with exact contents (string or Buffer), creating parent folders. Keeps an existing file's permissions. Returns `{ path, bytes, sha256 }` after checking the written file's SHA-256. |
| `edit(tab, path, [{ find, replace, all }])` | Exact-text replacements, applied in order. Each `find` must match once unless `all: true`. If any edit fails, nothing is written. Returns `write`'s result plus `replaced` counts. Refuses files that are not UTF-8 text. |
| `launch(tab, cmd)` | Types an interactive or long-running command (a REPL, a coding agent, a foreground server) and returns at once. Until it exits, `run`, `read`, `write` and `edit` refuse this session. |
| `send(tab, text, { enter })` | Types text into the program you launched: an answer to a prompt, a follow-up message. Presses Enter unless `enter: false`. |
| `interrupt(tab)` | Ctrl+C to the program you launched. `{ stopped: true }` once the prompt is back; otherwise `{ stopped: false, screen }`. |
| `screen(tab)` | The visible terminal rows of your pane, for watching a launched program. |
| `close(tab)` | Deletes your scratch files and exits the session. A launched program that is still running is left alone (`leftRunning`). |
| `isAgentHeader(header)` | Whether a pane header names a coding agent. |

## How runs behave

- Every `run` is a fresh non-interactive bash in the workspace root. `cd`, `export` and shell functions do not carry over to the next `run`; chain them in one command or pass `cwd`. Project secrets and Replit variables are in the environment; never print them.
- Commands that ask questions get end-of-input and usually fail. Use their non-interactive flags (`--yes`, `--ci`), or `launch` the command and answer with `send`.
- Do not start servers with `run`: it waits for the command to finish. Restart the project's workflow instead, or start a background job and poll it:

  ```js
  await replitShell.run(tab, 'nohup pnpm run build > /tmp/build.log 2>&1 & echo $!');   // prints the PID
  await replitShell.run(tab, 'tail -5 /tmp/build.log; kill -0 <pid> 2>/dev/null && echo running');
  ```

- One Aside REPL call is limited to 120 seconds, so keep each `run` under about 90 seconds and use the background pattern for anything longer.
- Output over `maxBytes` (default 8 MB) throws; write it to a file and read parts with `head`, `tail` or `sed -n`.
- `launch` adds `; echo <exit marker>` to the command so the helper knows when it ends. Do not end a launched command with a `#` comment.

## Speed

Measured on a 79-row, 256-column pane in December 2026: a short `run` takes about 1 second. Text output and reads travel at roughly 30 KB per second (`seq 1 30000`, 170 KB, took 5 seconds); incompressible files are slower (a 742 KB PNG took 54 seconds). Writes travel at roughly 7 KB per second for incompressible data and faster for source code. That is fine for source files. Generate large or binary files inside the container (a script, a download, a build) rather than sending them through the terminal. A narrow pane sends smaller chunks and is slower.

## Errors

| Message starts with | Meaning and next step |
|-|-|
| `No shell session of yours in this tab` | Call `open(tab)`. |
| `Your shell pane is hidden or gone` | The tab changed layout or reloaded. Call `open(tab)` again. |
| `Terminal text is not readable` | Turn on Accessible Terminal Output (Rules above). |
| `Not typing: this pane shows a coding agent` or `the pane switched to another session` | Stop. Do not type anything else in that pane. Call `open(tab)` for a new session. |
| `Your session is still running what you launched` | Use `send` or `interrupt`, or `open` a new session (in another tab if you still need to watch the program). |
| `The command's output files are gone` | Something deleted `/tmp/aside`. Call `open(tab)` again. |
| `No result after N s` | Look with `screen(tab)`. The command keeps its own timeout; open a new session if the pane is stuck. |

## Coding agents in the shell

Only when the user asks for Claude Code, Codex or another coding CLI.

1. Check what is installed: `command -v claude codex gemini aider opencode`. If the requested CLI is missing, say so and list what is there; do not substitute another one. On Replit, `npm install -g` lands in `/home/runner/workspace/.config/npm/node_global`, which survives restarts.
2. Before the first sign-in, make the CLI's login and history survive restarts ([resets-and-keepalive.md](resets-and-keepalive.md)). Signing in is the user's step: show them the URL the CLI prints or hand the tab over. Never copy or print tokens.
3. Record `git status --short` first, so changes made by other sessions are not credited to this run.
4. Write the task to a file with `replitShell.write(tab, '/tmp/task.txt', task)`, then start the agent with `launch` in a tab of its own, so you can keep running commands in another:
   - Claude Code: `claude -n <name> "$(cat /tmp/task.txt)"`. For unattended runs add `--permission-mode auto`, which approves routine actions and still stops for risky ones. One-shot without a session UI: `claude -p "$(cat /tmp/task.txt)" > /tmp/claude-out.txt 2>&1` through `run` or in the background.
   - Codex: `codex "$(cat /tmp/task.txt)"`, or one-shot `codex exec "$(cat /tmp/task.txt)" > /tmp/codex-out.txt 2>&1`. If it exits with "app server did not become ready", rerun with `--no-daemon`. If its sandbox will not start on Replit, wrapping it as `setpriv --inh-caps=-all --ambient-caps=-all -- codex ...` has worked.
   - Pass flags the user gave exactly as written. Never add permission-bypass flags (`--dangerously-skip-permissions`, `--permission-mode bypassPermissions`, `--dangerously-bypass-approvals-and-sandbox`, `--yolo`) on your own.
5. Poll `replitShell.screen(tab)` every 20 to 60 seconds. While working, both CLIs show "esc to interrupt"; when that is gone and a final summary is on screen, the turn is done. If the terminal garbles the final message, read the transcript from your other tab: Claude Code writes `$CLAUDE_CONFIG_DIR/projects/<project>/<session>.jsonl` (default `~/.claude`), Codex writes under `$CODEX_HOME/sessions/` (default `~/.codex`).
6. Review the agent's work like your own: read the diff and run the checks. Report its final message, the session name, and `git status --short` before and after. Use `send` only for follow-ups the user asked for.
