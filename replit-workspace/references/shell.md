# Shells in a Replit workspace

Shell sessions run in the workspace container. Panes in each browser tab attach to those sessions, and one session can show in several panes and tabs. A pane header reads `~/workspace: <last command>` and renames itself after every command; a trailing number is a session count, not an ID. Opening a workspace tab can add idle `bash` sessions, which Replit closes on its own. A container restart ends every session.

## Rules

- Do shell work in a tab you opened yourself. Switching a pane to a new session in the user's own tab hides their agent from view.
- Type only into a session you created and tagged. Never type into a pane whose header shows a coding agent you did not start for this request.
- After `exit` or a page reload, a pane reattaches to some other live session, possibly an agent. Stop typing, then create and tag a new session.
- Do not click the terminal's text rows; that can switch the pane to another session. The helper focuses the terminal's hidden input instead.
- Output is readable only when the account setting Tools & files > User Settings > Project Editor > Advanced Developer Settings > `switch "Accessible Terminal Output"` is on. If `.xterm-accessibility-tree` is missing, turn it on and tell the user: it applies to the whole account, and Replit warns it can slow the terminal.

## Helper

Run this once in the REPL. Tested on replit.com in December 2026.

```js
globalThis.replitShell = (() => {
  const AGENT = /^(claude|codex|gemini|aider|opencode|cursor-agent|devin|amp)$/;
  const isAgentHeader = (hdr) => hdr.replace(/^~\/workspace\s*:\s*/, '').split(/;|&&|\|\|/).some((seg) => {
    const w = seg.trim().replace(/^(\w+=("[^"]*"|'[^']*'|\S*)\s+)+/, '').split(/\s+/);
    return AGENT.test(w[0] || '') || (/^(npx|bunx)$/.test(w[0] || '') && /claude|codex|gemini/.test(w[1] || ''));
  });
  const norm = (s) => (s || '').replace(/[^A-Za-z0-9]/g, '');
  const state = { lastCmd: null, closed: false };

  const focusTagged = (p) => p.evaluate(() => {
    const c = document.querySelector('[data-aside-shell]');
    const ta = c && !c.closest('[inert]') ? c.querySelector('textarea.xterm-helper-textarea') : null;
    ta?.focus();
    const b = c && [...c.querySelectorAll('button')].find((x) => /^~\/workspace/.test((x.getAttribute('aria-label') || x.textContent || '').trim()));
    return { focused: !!ta && document.activeElement === ta, hdr: b ? (b.getAttribute('aria-label') || b.textContent).replace(/\s+/g, ' ').trim() : '' };
  });

  async function guard(p) {
    const st = await focusTagged(p);
    if (state.closed) throw new Error('Session was closed; call replitShell.open again');
    if (!st.focused) throw new Error('Tagged shell is hidden or gone; call replitShell.open again');
    if (isAgentHeader(st.hdr)) throw new Error('Tagged pane shows an agent session: ' + st.hdr);
    // The header always shows the last command typed into this session, so anything else means a different session.
    if (state.lastCmd && !norm(st.hdr).includes(norm(state.lastCmd).slice(0, 20))) {
      throw new Error('Pane switched to another session: ' + st.hdr);
    }
  }

  const screen = (p) => p.evaluate(() => {
    const t = document.querySelector('[data-aside-shell] .xterm-accessibility-tree');
    return t ? [...t.children].map((r) => r.textContent.replace(/\u00a0/g, ' ').trimEnd()) : null;
  });

  // Find the shell header in the visible (non-inert) pane and mark it. Hidden tabs keep their panes in the DOM.
  const pickHeader = (p) => p.evaluate(() => {
    document.querySelectorAll('[data-aside-shell-head]').forEach((e) => e.removeAttribute('data-aside-shell-head'));
    const h = [...document.querySelectorAll('button')].find((b) =>
      /^~\/workspace/.test((b.getAttribute('aria-label') || b.textContent || '').trim()) &&
      !b.closest('[inert]') && b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    h?.setAttribute('data-aside-shell-head', '1');
    return !!h;
  });

  // Create a new bash session in the visible shell pane and tag that pane.
  async function open(p) {
    if (!(await pickHeader(p))) {
      const tab = p.getByRole('button', { name: 'Shell', exact: true });
      if (await tab.count()) await tab.first().click();
      else {
        await p.getByRole('button', { name: 'Tools & files' }).first().click();
        await p.locator('input[placeholder="Search tools…"]').fill('Shell');
        await p.getByRole('option', { name: /^Shell/ }).first().click();
      }
      for (let i = 0; i < 40 && !(await pickHeader(p)); i++) await p.waitForTimeout(500);
      if (!(await pickHeader(p))) throw new Error('No visible shell pane');
    }
    await p.locator('[data-aside-shell-head]').click();
    await p.getByRole('menuitem', { name: 'New Shell' }).click();
    await p.waitForTimeout(1000);
    if (!(await pickHeader(p))) throw new Error('Shell pane disappeared');
    await p.locator('[data-aside-shell-head]').evaluate((h) => {
      document.querySelectorAll('[data-aside-shell]').forEach((e) => e.removeAttribute('data-aside-shell'));
      let c = h;
      for (let i = 0; i < 12 && c && !c.querySelector('.xterm'); i++) c = c.parentElement;
      c?.setAttribute('data-aside-shell', '1');
    });
    state.lastCmd = null;
    state.closed = false;
    const name = (await p.locator('[data-aside-shell-head]').innerText()).replace(/\s+/g, ' ').trim();
    if (isAgentHeader(name)) throw new Error('New pane shows an agent session: ' + name);
    return name;
  }

  // Run one command and wait for it. Returns { exit, lines, truncated }.
  async function run(p, cmd, { timeoutMs = 60000 } = {}) {
    await guard(p);
    const id = Math.random().toString(36).slice(2, 7);
    const full = `${cmd}; echo "__AS""IDE_${id}_$?"`;
    await p.keyboard.type(full, { delay: 2 });
    await p.keyboard.press('Enter');
    state.lastCmd = full;
    const re = new RegExp(`__ASIDE_${id}_(\\d+)`);
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      await p.waitForTimeout(700);
      const rows = await screen(p);
      if (!rows) throw new Error('No accessible terminal rows: turn on Accessible Terminal Output');
      const end = rows.findIndex((r) => re.test(r));
      if (end >= 0) {
        let start = -1;
        for (let i = end - 1; i >= 0; i--) if (rows[i].includes(`IDE_${id}_`)) { start = i; break; }
        return { exit: Number(rows[end].match(re)[1]), lines: rows.slice(start + 1, end).filter(Boolean), truncated: start < 0 };
      }
    }
    throw new Error(`Timed out after ${timeoutMs} ms; the command may still be running`);
  }

  // Type a command and press Enter without waiting (coding agents, long jobs, exit).
  async function launch(p, cmd) {
    await guard(p);
    await p.keyboard.type(cmd, { delay: 2 });
    await p.keyboard.press('Enter');
    state.lastCmd = cmd;
    if (/^\s*exit\s*$/.test(cmd)) state.closed = true; // the pane now shows some other session
  }

  return { open, run, launch, screen, isAgentHeader };
})();
```

Usage, with `tab` being a workspace tab you opened:

```js
await replitShell.open(tab);                                    // new bash session, tagged
const r = await replitShell.run(tab, 'git status --short | head -40');
console.log(r);                                                 // { exit: 0, lines: [...], truncated: false }
await replitShell.launch(tab, 'exit');                          // when done
```

`run` and `launch` refuse to type when the tagged pane is hidden, shows an agent, has switched to another session, or was closed with `exit`. Call `open` again rather than working around the error. The helper keeps one tagged session at a time.

## Long output and files

- The terminal keeps only the visible rows (roughly 50 to 80). `truncated: true` means the top scrolled away. Write long output to a file and page through it: `cmd > /tmp/out.txt 2>&1; wc -l /tmp/out.txt`, then `sed -n '1,60p' /tmp/out.txt | cut -c1-180`.
- Long lines wrap into extra rows; trim them with `cut -c1-180` or `fold -w 120`.
- For big files, copy them into a folder the dev server serves as static files (for example `public/_aside/`), `fetch` it from the dev URL in the REPL, then delete the folder. A `text/html` reply means the path is wrong or not served.
- `keyboard.type` is what reaches the terminal; `keyboard.insertText` does not. Avoid `!` inside double quotes (bash history expansion).
- To write a file, do not type heredocs; the terminal mangles indentation and quotes. Base64 the content in the REPL (`Buffer.from(text).toString('base64')`), append it in chunks of about 3000 characters with `run(page, "printf '%s' '<chunk>' >> /tmp/f.b64")`, then `base64 -d /tmp/f.b64 > path && sha256sum path` and compare with a hash computed locally.
- Clipboard paste (`navigator.clipboard.writeText` in the page, then Meta+V or Control+V) is faster but replaces the user's clipboard. Use it only when the user is not working at the same time.
- Wrap experiments that might hang in `timeout <seconds> ...`.

## Coding agents in the shell

1. Check what is installed: `command -v claude codex gemini aider opencode`. If the requested CLI is missing, say so and list what is there; do not substitute another one. On Replit, `npm install -g` lands in `/home/runner/workspace/.config/npm/node_global`, which survives restarts.
2. Before the first sign-in, make the CLI's login and history survive restarts ([resets-and-keepalive.md](resets-and-keepalive.md)). Signing in is the user's step: show them the URL the CLI prints or hand the tab over. Never copy or print tokens.
3. Record `git status --short` first, so changes made by other sessions are not credited to this run.
4. Launch in your own tagged session with `replitShell.launch`. Put the task on the command line instead of typing into the agent's input box: write it to `/tmp/task.txt` with the base64 recipe, then
   - Claude Code: `claude -n <name> "$(cat /tmp/task.txt)"`. For unattended runs add `--permission-mode auto`, which approves routine actions and still stops for risky ones. One-shot without a session UI: `claude -p "$(cat /tmp/task.txt)" > /tmp/claude-out.txt 2>&1`.
   - Codex: `codex "$(cat /tmp/task.txt)"`, or one-shot `codex exec "$(cat /tmp/task.txt)" > /tmp/codex-out.txt 2>&1`. If it exits with "app server did not become ready", rerun with `--no-daemon`. If its sandbox will not start on Replit, wrapping it as `setpriv --inh-caps=-all --ambient-caps=-all -- codex ...` has worked.
   - Pass flags the user gave exactly as written. Never add permission-bypass flags (`--dangerously-skip-permissions`, `--permission-mode bypassPermissions`, `--dangerously-bypass-approvals-and-sandbox`, `--yolo`) on your own.
5. Poll `replitShell.screen(page)` every 20 to 60 seconds. While working, both CLIs show "esc to interrupt"; when that is gone and a final summary is on screen, the turn is done. If the narrow terminal garbles the final message, read the transcript instead: Claude Code writes `$CLAUDE_CONFIG_DIR/projects/<project>/<session>.jsonl` (default `~/.claude`), Codex writes under `$CODEX_HOME/sessions/` (default `~/.codex`). Use a fresh session (`replitShell.open`) for those reads and for `git status`; leave the agent's pane alone.
6. Report the agent's final message, the session name, and `git status --short` before and after. Send the agent nothing more unless the user asks.
