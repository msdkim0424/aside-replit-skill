# Git, secrets, integrations and publishing

## Git and GitHub

- Prefer the shell for git (`git status --short`, `git log --oneline -5`, `git diff --stat`). The Git pane can lag: it may keep an old branch or an old error until the page reloads.
- Commit only when the user asks. Then stage just the files you changed (`git add -- <paths>`, not `git add -A`): Replit Agent or another session may have uncommitted work of its own.
- Replit Agent checkpoints and other agents may commit or push while you work. If a push is rejected, fetch, rebase, re-run the checks and push again. Never force-push to get past it.
- Replit's GitHub connection cannot push changes under `.github/workflows/`; its GitHub app lacks the `workflow` scope, and the whole push is rejected. Push those files from a desktop clone, or have the user sign in to the GitHub CLI inside the workspace: `gh auth login -h github.com -p https -w -s repo,workflow`, then `gh auth setup-git`. The user completes GitHub's device page themselves. That login covers this workspace only.
- A Git pane "unknown error" with no description often hides `Unsupported state: your index is currently locked`. Check `ls .git/index.lock` and `ps aux | grep '[g]it '`. Remove the lock only when no git process is running, then reload the page.
- An interrupted `git switch` or `checkout` can leave a large dirty tree. Finish the switch instead of committing that tree, and never `reset --hard` it without the user's say-so.
- If keystrokes went to an open editor file instead of the shell, `git diff` shows the stray text; restore with `git checkout -- <file>` and do not commit it.

## Secrets and configuration

- Secrets live in Tools & files > Secrets, per project (`button "New Secret"`); account-level secrets can be linked in with `button "Link Account Secrets"`. They reach shells, workflows and the Agent as environment variables.
- The user adds or changes secret values; you never type, print, log or commit them. Check presence with `[ -n "$NAME" ] && echo set`.
- Non-secret variables go in the same pane's configurations (`button "New configuration"`). Replit writes them to `.replit`, so `.replit` shows as changed in git.
- Development and the published app can hold different values. Confirm which one the request is about before changing anything.

## Integrations and connectors

- Tools & files > Integrations, or the composer's `Add attachment` > Add an integration, connects Replit-native and outside services.
- Custom OAuth connectors take a client ID, a client secret and the redirect URL `https://replit.com/connectors/oauth/callback`. After Configure, the card offers Sign in: that is a separate authorization the user completes. Configured is not connected.
- The Notion connector only sees pages shared with Replit's integration (in Notion, add it under the page's Connections).
- Replit's MCP server for outside AI clients is `https://mcp.replit.com/server/mcp`. It works with apps and hands tasks to Replit Agent, but it cannot choose the Agent mode or model, type into a shell, or restart workflows; that is what the browser workflow in this skill is for.

## Publishing

- Publishing is public, ongoing-cost, and visible to others. Do it only when the user asks for this project. Replit Agent can prepare a publish, but the publish itself is confirmed in Tools & files > Publishing (or the top-bar Publish / Republish).
- A publish runs through steps such as Provision, Security checks, Build, Bundle and Promote, and can take ten minutes or more. The previous version keeps serving until Promote finishes. Confirm with the live URL (or the app's version endpoint), not only the pane.
- Deployment types include Autoscale (billed while serving, can scale to zero), Reserved VM (always on, billed by the hour; it never sleeps), Static and Scheduled. Changing the type means unpublishing and publishing again, which can drop the `.replit.app` address and history, so treat it as destructive. Pause takes the app offline but keeps billing; Unpublish stops it.
- Read the deployment's settings before telling the user an app "sleeps". Sleeping applies to the development workspace, not to a Reserved VM.
- A published app's filesystem does not persist across republishes. Keep data in the database or App Storage.
