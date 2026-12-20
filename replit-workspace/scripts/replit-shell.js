// replit-shell.js: read, edit, run and test a Replit project's code through your own Shell session.
// Load in the Aside REPL:
//   (0, eval)(await fs.readFile('<this skill folder>/scripts/replit-shell.js', 'utf8'));
// Then, with `tab` = a workspace tab you opened:
//   await replitShell.open(tab);                                  // new private bash session
//   const r = await replitShell.run(tab, 'git status --short');   // { exit, out, bytes, timedOut }
//   const text = await replitShell.read(tab, 'src/App.tsx');
//   await replitShell.edit(tab, 'src/App.tsx', [{ find: 'old text', replace: 'new text' }]);
//   await replitShell.write(tab, 'src/new-file.ts', 'export const x = 1;\n');
//   await replitShell.launch(tab, 'python3 -q'); await replitShell.send(tab, 'exit()');  // interactive programs
//   await replitShell.close(tab);
// Needs the Replit account setting Accessible Terminal Output (User Settings > Advanced Developer Settings).
// Output and file contents travel gzip + base64 through the terminal and are checked with SHA-256.
// Every line it types starts with a unique `: aside-<key>;` no-op, so it only ever types into its own session.

globalThis.replitShell = (() => {
  const AGENT = /^(claude|codex|gemini|aider|opencode|cursor-agent|devin|amp|goose|qwen|crush|droid|cline)$/;
  const isAgentHeader = (header) =>
    String(header || '').replace(/^~\/workspace\s*:\s*/, '').split(/;|&&|\|\||\|/).some((seg) => {
      const words = seg.trim().replace(/^(\w+=("[^"]*"|'[^']*'|\S*)\s+)+/, '').split(/\s+/);
      const cmd = (words[0] || '').replace(/^.*\//, '');
      return AGENT.test(cmd) || (/^(npx|bunx|pnpx)$/.test(cmd) && /claude|codex|gemini/.test(words[1] || ''));
    });
  const norm = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '');
  const rid = () => Math.random().toString(36).slice(2, 8);
  const q = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
  const states = new Map();
  const state = (tab) => {
    if (!states.has(tab)) states.set(tab, { closed: true, lastKey: null, prevKey: null, busy: null, busyKey: null, prompt: null, rows: 24, cols: 80, dir: '/tmp/aside' });
    return states.get(tab);
  };

  // ---- page helpers -------------------------------------------------------------------------
  // Find the visible Shell pane (hidden tabs keep their panes in the DOM): its header button and the
  // smallest container holding exactly one terminal. With tag: true, mark that container as yours.
  const findPane = (tab, tag = false) => tab.evaluate((tag) => {
    const isHead = (b) => /^~\/workspace/.test((b.getAttribute('aria-label') || b.textContent || '').trim());
    const h = [...document.querySelectorAll('button')].find((b) => isHead(b) && !b.closest('[inert]') && b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
    if (!h) return null;
    document.querySelectorAll('[data-aside-shell-head]').forEach((e) => e.removeAttribute('data-aside-shell-head'));
    h.setAttribute('data-aside-shell-head', '1');
    let c = h;
    for (let i = 0; i < 12 && c && !c.querySelector('.xterm'); i++) c = c.parentElement;
    const ok = !!c && c.querySelectorAll('.xterm').length === 1 && c.querySelectorAll('textarea.xterm-helper-textarea').length === 1 &&
      [...c.querySelectorAll('button')].filter(isHead).length === 1;
    const tree = ok ? c.querySelector('.xterm-accessibility-tree') : null;
    const rows = tree ? [...tree.children].map((r) => r.textContent.replace(/\u00a0/g, ' ').trim()).filter(Boolean) : [];
    if (tag && ok) {
      document.querySelectorAll('[data-aside-shell]').forEach((e) => e.removeAttribute('data-aside-shell'));
      c.setAttribute('data-aside-shell', '1');
    }
    return { header: (h.getAttribute('aria-label') || h.textContent).replace(/\s+/g, ' ').trim(), ok, readable: !!tree, rows };
  }, tag);

  // Focus the tagged pane's input and describe it.
  const pane = (tab) => tab.evaluate(() => {
    const c = document.querySelector('[data-aside-shell]');
    const live = !!c && !c.closest('[inert]') && c.checkVisibility() && c.querySelectorAll('.xterm').length === 1;
    const ta = live ? c.querySelector('textarea.xterm-helper-textarea') : null;
    if (ta) ta.focus();
    const b = c && [...c.querySelectorAll('button')].find((x) => /^~\/workspace/.test((x.getAttribute('aria-label') || x.textContent || '').trim()));
    return {
      focused: !!ta && document.activeElement === ta,
      header: b ? (b.getAttribute('aria-label') || b.textContent).replace(/\s+/g, ' ').trim() : '',
      readable: !!(c && c.querySelector('.xterm-accessibility-tree')),
    };
  });

  // Visible terminal rows of the tagged pane (null when terminal text is not exposed).
  const screen = (tab) => tab.evaluate(() => {
    const t = document.querySelector('[data-aside-shell] .xterm-accessibility-tree');
    return t ? [...t.children].map((r) => r.textContent.replace(/\u00a0/g, ' ').trimEnd()) : null;
  });

  // gunzip base64 in the page; returns { b64, sha } of the raw bytes.
  const gunzip = (tab, b64) => tab.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const out = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', out))].map((x) => x.toString(16).padStart(2, '0')).join('');
    let s = '';
    for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode(...out.subarray(i, i + 0x8000));
    return { b64: btoa(s), sha };
  }, b64);

  // gzip raw base64 in the page; returns { gz, sha } (gz as base64, sha of the raw bytes).
  const gzip = (tab, b64) => tab.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const gz = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bin))].map((x) => x.toString(16).padStart(2, '0')).join('');
    let s = '';
    for (let i = 0; i < gz.length; i += 0x8000) s += String.fromCharCode(...gz.subarray(i, i + 0x8000));
    return { gz: btoa(s), sha };
  }, b64);

  // ---- typing guard and input ---------------------------------------------------------------
  const SETTING = 'Terminal text is not readable: turn on Tools & files > User Settings > Advanced Developer Settings > Accessible Terminal Output';
  // True once the program you launched has exited: its exit marker is on screen, or your bare prompt is the last row
  // below the launch line. Anything uncertain (screen lag, launch line scrolled away) counts as still running.
  async function ended(tab) {
    const s = state(tab);
    const rows = ((await screen(tab)) || []).map((r) => r.trim());
    if (rows.some((r) => r.startsWith(`__L_${s.busyKey}_`))) return true;
    let k = -1;
    for (let i = rows.length - 1; i >= 0 && k < 0; i--) if (rows[i].includes(`aside-${s.busyKey};`)) k = i;
    const tail = k < 0 ? [] : rows.slice(k + 1).filter(Boolean);
    return !!s.prompt && tail.length > 0 && tail[tail.length - 1] === s.prompt;
  }

  // Refuse unless the tagged pane is visible, readable and still shows the session you created.
  // launched: true is for typing into a program you started with launch().
  async function guard(tab, { launched = false } = {}) {
    const s = state(tab);
    if (s.closed) throw new Error('No shell session of yours in this tab: call replitShell.open(tab)');
    const p = await pane(tab);
    if (!p.focused) throw new Error('Your shell pane is hidden or gone: call replitShell.open(tab) again');
    if (!p.readable) throw new Error(SETTING);
    const h = norm(p.header);
    if (s.lastKey && !h.includes(s.lastKey) && !(s.prevKey && h.includes(s.prevKey))) {
      throw new Error('Not typing: the pane switched to another session: ' + p.header);
    }
    if (launched) {
      if (!s.busy) throw new Error('Nothing you launched is running in this session; use replitShell.run');
      return;
    }
    // An agent you launched yourself is handled by the busy check below; any other agent header means hands off.
    if (isAgentHeader(p.header) && !(s.busyKey && h.includes(`aside${s.busyKey}`))) throw new Error('Not typing: this pane shows a coding agent: ' + p.header);
    if (s.busy) {
      if (await ended(tab)) s.busy = null;
      else throw new Error(`Your session is still running what you launched (${s.busy.slice(0, 60)}): use replitShell.send or interrupt, or open a new session (another tab if you still need to watch it)`);
    }
  }

  // Synthetic paste into the tagged terminal (the system clipboard is untouched).
  const paste = (tab, text) => tab.evaluate((t) => {
    const ta = document.querySelector('[data-aside-shell] textarea.xterm-helper-textarea');
    if (!ta) return false;
    ta.focus();
    const dt = new DataTransfer();
    dt.setData('text/plain', t);
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return true;
  }, text);

  // Type one shell command line, prefixed with a unique no-op so the pane header identifies your session.
  async function sendLine(tab, line, key = rid()) {
    await guard(tab);
    if (!(await paste(tab, `: aside-${key}; ${line}`))) throw new Error('Shell input not found');
    await tab.keyboard.press('Enter');
    const s = state(tab);
    s.prevKey = s.lastKey;
    s.lastKey = `aside${key}`;
    return key;
  }

  async function waitRow(tab, re, timeoutMs) {
    const t0 = Date.now();
    for (;;) {
      const rows = await screen(tab);
      if (!rows) throw new Error('Terminal text is not readable (Accessible Terminal Output is off)');
      for (let i = rows.length - 1; i >= 0; i--) if (re.test(rows[i])) return { rows, i };
      if (Date.now() - t0 > timeoutMs) return null;
      await tab.waitForTimeout(120);
    }
  }

  // ---- public API ---------------------------------------------------------------------------
  // Create a new bash session in the visible Shell pane of `tab` and tag it as yours.
  // Nothing is typed until the pane shows the new session's fresh prompt.
  async function open(tab) {
    let info = await findPane(tab);
    if (!info) {
      const shellTab = tab.getByRole('button', { name: 'Shell', exact: true });
      if (await shellTab.count()) await shellTab.first().click();
      else {
        await tab.getByRole('button', { name: 'Tools & files' }).first().click();
        await tab.locator('input[placeholder="Search tools…"]').fill('Shell');
        await tab.getByRole('option', { name: /^Shell/ }).first().click();
      }
      for (let i = 0; i < 60 && !(info = await findPane(tab)); i++) await tab.waitForTimeout(250);
      if (!info) throw new Error('No visible Shell pane');
    }
    if (info.ok && !info.readable) throw new Error(SETTING);
    const before = info.header;
    await tab.locator('[data-aside-shell-head]').click();
    await tab.getByRole('menuitem', { name: 'New Shell' }).click();
    const t0 = Date.now();
    let ready = null;
    let sig = null;
    let since = 0;
    while (!ready && Date.now() - t0 < 20000) {
      const i = await findPane(tab);
      if (i && i.ok && !i.readable) throw new Error(SETTING);
      if (i && i.ok && !isAgentHeader(i.header)) {
        const now = i.rows.join('\n');
        if (now !== sig) { sig = now; since = Date.now(); }
        const prompt = /[$#%>]$/.test(i.rows[i.rows.length - 1] || '') || (i.rows.length && Date.now() - since > 1500);
        // A header like "~/workspace: bash 2" with only a prompt on screen is an untouched idle session: safe to use
        // even when Replit reused it or kept the same label for the new one.
        const fresh = i.header !== before || (/^~\/workspace\s*:\s*bash(\s*\d+)?$/.test(i.header) && i.rows.length === 1 && Date.now() - t0 > 1500);
        if (prompt && fresh) ready = i;
      }
      if (!ready) await tab.waitForTimeout(150);
    }
    if (!ready) throw new Error('New Shell did not show a fresh prompt; nothing was typed');
    await findPane(tab, true);
    const s = state(tab);
    Object.assign(s, { closed: false, lastKey: null, prevKey: null, busy: null, busyKey: null, prompt: null, dir: `/tmp/aside/${rid()}` });
    const id = rid();
    // __ad FILEBASE OFFSET LEN ID: gzip FILEBASE.out once, print one base64 chunk of it between markers.
    await sendLine(tab, `mkdir -p ${s.dir} && __ad() { [ -f "$1.out" ] && [ -f "$1.rc" ] || { printf '\\n%s\\n' "__E""_$4_LOST"; return; }; [ "$2" = 0 ] && gzip -c "$1.out" > "$1.gz"; printf '\\n%s\\n' "__S""_$4"; tail -c +$(($2+1)) "$1.gz" | head -c "$3" | base64 -w0; printf '\\n%s\\n' "__E""_$4_$(cat "$1.rc")_$(stat -c %s "$1.gz")_$(stat -c %s "$1.out")_$(sha256sum < "$1.out" | cut -c1-16)"; }; echo "__D""_${id}_$(stty size | tr ' ' _)"`);
    const hit = await waitRow(tab, new RegExp(`^__D_${id}_(\\d+)_(\\d+)$`), 15000);
    if (!hit) {
      s.closed = true;
      throw new Error('The new shell did not answer in your pane. Stop and check the Shell session menu before typing anything else');
    }
    const m = hit.rows[hit.i].match(/_(\d+)_(\d+)$/);
    s.rows = +m[1];
    s.cols = +m[2];
    for (let i = 0; i < 20 && !s.prompt; i++) {
      const rows = await screen(tab);
      const at = rows.findIndex((r) => r.trim() === hit.rows[hit.i].trim());
      s.prompt = rows.slice(at + 1).find((r) => r.trim())?.trim() || null;
      if (!s.prompt) await tab.waitForTimeout(150);
    }
    return { session: ready.header, rows: s.rows, cols: s.cols };
  }

  // Run a shell command (bash, non-interactive, stdin from /dev/null, cwd = workspace root unless `cwd`).
  // Returns { exit, out, bytes, timedOut }: out is the exact stdout+stderr text (a Buffer with raw: true).
  async function run(tab, cmd, { timeoutMs = 90000, cwd, raw = false, maxBytes = 8e6 } = {}) {
    const s = state(tab);
    const f = `${s.dir}/${rid()}`;
    const script = (cwd ? `cd -- ${q(cwd)} || exit 97\n` : '') + cmd + '\n';
    const secs = Math.max(1, Math.ceil(timeoutMs / 1000));
    let chunk = Math.max(300, Math.floor(((s.rows - 6) * s.cols) / 4) * 3);
    let id = rid();
    await sendLine(tab, `printf %s ${Buffer.from(script, 'utf8').toString('base64')} | base64 -d > ${f}.sh; timeout -k 5 ${secs} bash ${f}.sh > ${f}.out 2>&1 < /dev/null; echo $? > ${f}.rc; __ad ${f} 0 ${chunk} ${id}`);
    let wait = timeoutMs + 30000;
    const parts = [];
    let off = 0;
    let meta = null;
    for (let attempt = 0; attempt < 400; attempt++) {
      const hit = await waitRow(tab, new RegExp(`^__E_${id}_`), wait);
      if (!hit) throw new Error(`No result after ${Math.round(wait / 1000)} s; the shell may be stuck (see replitShell.screen)`);
      const fields = hit.rows[hit.i].match(/_(\d+)_(\d+)_(\d+)_([0-9a-f]{16})$/);
      if (!fields) throw new Error(`The command's output files are gone (was ${s.dir} or /tmp/aside removed?); call replitShell.open(tab) again`);
      const [, rc, gzSize, outSize, sha] = fields;
      meta = { exit: +rc, gzSize: +gzSize, bytes: +outSize, sha };
      if (meta.bytes > maxBytes) throw new Error(`Output is ${meta.bytes} bytes (over maxBytes); write it to a file and read parts with head/tail/sed`);
      let start = -1;
      for (let i = hit.i - 1; i >= 0; i--) if (hit.rows[i] === `__S_${id}`) { start = i; break; }
      if (start < 0) {
        chunk = Math.max(300, Math.floor(chunk / 6) * 3); // did not fit on screen: halve and retry
      } else {
        parts.push(hit.rows.slice(start + 1, hit.i).join('').replace(/\s+/g, ''));
        off += chunk;
        if (off >= meta.gzSize) break;
      }
      id = rid();
      wait = 30000;
      await sendLine(tab, `__ad ${f} ${off} ${chunk} ${id}`);
    }
    const dec = await gunzip(tab, parts.join(''));
    if (dec.sha.slice(0, 16) !== meta.sha) throw new Error('Output check failed (SHA-256 mismatch); run the command again');
    const buf = Buffer.from(dec.b64, 'base64');
    return { exit: meta.exit, out: raw ? buf : buf.toString('utf8'), bytes: meta.bytes, timedOut: meta.exit === 124 };
  }

  // Exact file contents as a string (or a Buffer with { raw: true }). Paths are relative to the workspace root.
  async function read(tab, path, opts = {}) {
    const r = await run(tab, `cat -- ${q(path)}`, { ...opts, raw: true });
    if (r.exit !== 0) throw new Error(`read ${path}: ${r.out.toString('utf8').trim()}`);
    return opts.raw ? r.out : r.out.toString('utf8');
  }

  // Create or overwrite a file with exact contents (string or Buffer), creating parent folders. Verified by SHA-256.
  async function write(tab, path, content) {
    const s = state(tab);
    const bytes = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const { gz, sha } = await gzip(tab, bytes.toString('base64'));
    const f = `${s.dir}/${rid()}`;
    const per = 24000;
    for (let i = 0, n = 0; i < gz.length || n === 0; i += per, n++) {
      const kid = rid();
      await sendLine(tab, `printf %s ${gz.slice(i, i + per)} ${n === 0 ? '>' : '>>'} ${f}.b64; echo "__K""_${kid}"`);
      if (!(await waitRow(tab, new RegExp(`^__K_${kid}$`), 60000))) throw new Error('write: the shell did not take the data');
    }
    const id = rid();
    await sendLine(tab, `base64 -d ${f}.b64 | gzip -dc > ${f}.new && [ "$(sha256sum < ${f}.new | cut -c1-64)" = ${sha} ] && mkdir -p -- "$(dirname -- ${q(path)})" && cat ${f}.new > ${q(path)} && echo "__W""_${id}_$(sha256sum < ${q(path)} | cut -c1-64)" || echo "__W""_${id}_FAILED"; rm -f ${f}.b64 ${f}.new`);
    const hit = await waitRow(tab, new RegExp(`^__W_${id}_(\\w+)$`), 60000);
    if (!hit) throw new Error('write: no confirmation from the shell');
    const got = hit.rows[hit.i].split('_').pop();
    if (got !== sha) throw new Error(`write ${path} failed (${got === 'FAILED' ? 'decode, folder or permission error' : 'hash mismatch'})`);
    return { path, bytes: bytes.length, sha256: sha };
  }

  // Exact-text replacements applied in order; each `find` must match once (or set all: true). Nothing is written if any edit fails.
  async function edit(tab, path, edits) {
    const raw = await read(tab, path, { raw: true });
    let text = raw.toString('utf8');
    if (!Buffer.from(text, 'utf8').equals(raw)) throw new Error(`edit ${path}: not UTF-8 text; use write() with a Buffer`);
    const counts = [];
    for (const e of [].concat(edits)) {
      const find = e.find ?? e.old ?? e.oldText;
      const repl = e.replace ?? e.new ?? e.newText;
      if (typeof find !== 'string' || !find || typeof repl !== 'string') throw new Error('Each edit needs { find, replace } strings');
      const n = text.split(find).length - 1;
      if (n === 0) throw new Error(`edit ${path}: text not found: ${JSON.stringify(find.slice(0, 120))}`);
      if (n > 1 && !e.all) throw new Error(`edit ${path}: text found ${n} times; add context or set all: true: ${JSON.stringify(find.slice(0, 120))}`);
      text = e.all ? text.split(find).join(repl) : text.replace(find, () => repl);
      counts.push(n);
    }
    return { ...(await write(tab, path, text)), replaced: counts };
  }

  // Start an interactive or long-running program (a coding agent, a REPL, a server) in your session and return at once.
  // Until it exits, run/read/write/edit refuse this session; watch it with screen(), answer it with send().
  async function launch(tab, cmd) {
    const s = state(tab);
    cmd = String(cmd).trim();
    if (/^exit$/.test(cmd)) { await sendLine(tab, 'exit'); s.closed = true; return; }
    const key = rid();
    await sendLine(tab, `${cmd}${/&$/.test(cmd) ? ' ' : '; '}echo "__L""_${key}_$?"`, key);
    s.busy = cmd;
    s.busyKey = key;
  }

  // Type text into the program you launched (an answer, a follow-up prompt); Enter unless enter: false.
  async function send(tab, text, { enter = true } = {}) {
    await guard(tab, { launched: true });
    if (!(await paste(tab, String(text)))) throw new Error('Shell input not found');
    if (enter) await tab.keyboard.press('Enter');
  }

  // Ctrl+C to the program you launched. Returns { stopped } once your prompt is back (checks for ~5 s).
  async function interrupt(tab) {
    await guard(tab, { launched: true });
    await tab.keyboard.press('Control+C');
    const s = state(tab);
    for (let i = 0; i < 25; i++) {
      if (await ended(tab)) { s.busy = null; return { stopped: true }; }
      await tab.waitForTimeout(200);
    }
    return { stopped: false, screen: ((await screen(tab)) || []).filter((r) => r.trim()).slice(-8) };
  }

  // Remove your scratch files and end your session. A launched program that is still running is left alone.
  async function close(tab) {
    const s = state(tab);
    if (s.closed) return { closed: true };
    if (s.busy && !(await ended(tab))) { s.closed = true; return { closed: true, leftRunning: s.busy }; }
    s.busy = null;
    try { await sendLine(tab, `rm -rf ${s.dir}; exit`); } catch (e) { return { closed: true, note: e.message }; } finally { s.closed = true; }
    return { closed: true };
  }

  return { open, run, read, write, edit, launch, send, interrupt, close, screen, isAgentHeader };
})();
