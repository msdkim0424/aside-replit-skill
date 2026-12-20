# Resets, keep-alive and recovery

## A reset, or just a different pane?

- Shell sessions survive a page reload, but after a reload a pane can attach to a different session. Open the pane's header menu: it lists every live session plus `New Shell`. If the agent's session is listed, nothing was lost; select it to watch it.
- A real reset replaces the container. Every shell session, coding agent and dev server dies. Files under `/home/runner/workspace` (a persistent disk) survive. The rest of `/home/runner` is a throwaway overlay, including `~/.claude`, `~/.codex` and anything installed there.

## Why containers stop

- Idle suspend, observed in December 2026: the workspace page counts as active only while `document.visibilityState === 'visible'`. After 20 minutes hidden (a background tab, a minimized window), it disconnects from the container (client flag `pid2_river_idle_suspend`, 1,200,000 ms). With no client connected, Replit stops the container soon after, and the next visit boots a fresh one. The Replit desktop app runs the same page code, so it behaves the same.
- Tabs Aside opens report themselves as visible, so they do not suspend while open. Closing a tab disconnects it.
- Replit sometimes moves a workspace to a new machine. The Agent chat may say "The workspace was moved to a new machine". Same effect.
- Memory pressure can kill processes inside a running container. Check `memory.events` below; zero counters in a fresh container say nothing about the previous one.

## Diagnose

In your own shell ([shell.md](shell.md)):

```sh
echo "container start $(ps -o lstart= -p 1) (UTC), up $(ps -o etimes= -p 1 | tr -d ' ')s"
cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.events 2>/dev/null; nproc
ls -lt /home/runner/workspace/.local/state/workflow-logs 2>/dev/null | head -5
```

In the page: `await tab.evaluate(() => ({ loaded: new Date(performance.timeOrigin).toISOString(), keepAlive: window.__asideKeepAlive ?? null }))`.

If the container started well after the tab loaded, and the tab had been in the background for 20 minutes or more before the agent died, the reset is consistent with idle suspend. Replit does not show the reason, so say "consistent with" unless the Agent chat named a machine move or the memory counters show an OOM kill.

## Keep a background tab connected

Apply this to a workspace tab whose shells or agents must keep running while the user is elsewhere:

```js
await tab.evaluate(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  window.__asideKeepAlive = { since: new Date().toISOString() };
  window.__asideKeepAliveOff = () => {
    delete document.visibilityState;
    delete document.hidden;
    delete window.__asideKeepAlive;
    document.dispatchEvent(new Event('visibilitychange'));
    return 'off';
  };
  document.dispatchEvent(new Event('visibilitychange')); // cancels an idle timer that is already running
});
```

- The page then always reports itself visible, so the 20-minute timer never runs. Focus is untouched, so Replit's "Agent needs your response" alerts still fire.
- It lasts until that tab reloads or navigates; apply it again after that. Check with `tab.evaluate(() => window.__asideKeepAlive)`, undo with `tab.evaluate(() => window.__asideKeepAliveOff())`.
- One connected tab per workspace is enough. It keeps the development container running for as long as the tab stays open, so switch it off when the long job is done. Tell the user which tab has it and that a reload ends it.
- It matches Replit's client as observed in December 2026. If resets continue with keep-alive on, diagnose again instead of assuming.
- Without Aside: keep the workspace in its own visible window, or come back to it within 20 minutes.
- For your own job tabs: if you started a long-running agent, keep one tab connected (`keepTab`) until it finishes, or apply keep-alive to the user's workspace tab.

## Make CLI logins and history survive restarts

1. Check in a shell: `echo "claude=[$CLAUDE_CONFIG_DIR] codex=[$CODEX_HOME]"`. Empty values mean Claude Code and Codex keep logins and conversations in `~/.claude` and `~/.codex`, which every restart wipes.
2. When the user wants them to persist, open Tools & files > Secrets and add two non-secret variables with `button "New configuration"` (Replit saves them in `.replit` under a `[userenv...]` section, so `.replit` shows as changed in git):
   - `CLAUDE_CONFIG_DIR` = `/home/runner/workspace/.local/claude`
   - `CODEX_HOME` = `/home/runner/workspace/.local/codex`
3. Make sure those folders can never be committed: `git check-ignore -v .local/claude/x` must name an ignore rule; otherwise add `.local/` to `.gitignore`. Replit's global ignore file already covers `.config/`. If other people can view the project's files, do not store logins there at all.
4. In a new shell (the variables apply to new sessions only): `mkdir -p "$CLAUDE_CONFIG_DIR" "$CODEX_HOME" && chmod 700 "$CLAUDE_CONFIG_DIR" "$CODEX_HOME"`. Then the user signs in once more (`claude auth login`, `codex login`). To keep earlier conversations, copy them before the next restart: `cp -a ~/.claude/projects "$CLAUDE_CONFIG_DIR"/` and `cp -a ~/.codex/sessions "$CODEX_HOME"/`.
5. Verify from another new shell with `claude auth status` and `codex login status`. Never read or print the files in those folders; they hold tokens.

## Resume coding agents after a reset

1. See what there is to resume: `ls -t "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"/projects/*/*.jsonl | head -5` for Claude Code, the `codex resume` picker for Codex.
2. In a new shell of your own (it becomes that agent's pane): `replitShell.open(tab)`, then `replitShell.launch(tab, '<command below>')`. Answer a picker or send a follow-up with `replitShell.send`, only as the user asked.
   - Claude Code: `claude --resume` opens a picker (typing filters it, and the first Enter may only confirm the search), `claude --resume <name or id>` goes straight there, and `claude --continue` takes the latest conversation in this folder.
   - Codex: `codex resume` opens a picker, `codex resume --last` takes the latest, `codex resume <id or name>` goes straight there.
3. When several agents shared the workspace, do not use `--continue` or `--last`; pick each one by its title. Start new sessions with a name (`claude -n web`) so they are easy to find later.
4. A resumed session waits at the interrupted step. Resuming is not permission to carry on: tell the agent to continue only when the user asked for that.
5. tmux or nohup do not help against these resets: a container restart kills them too.
