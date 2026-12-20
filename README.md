# Replit skill for Aside (`replit-workspace`)

A skill for [Aside](https://aside.com), the AI browser agent, that lets it work on your Replit projects with your own signed-in account. By default Aside does the coding itself: it opens its own Shell session in the workspace, reads, edits, runs and tests the project's files there, and checks the running app. It drives Replit Agent, Claude Code or Codex only when you ask.

Tested on replit.com in December 2026. Replit changes its UI often, so the skill tells Aside to trust what the page shows and to report any difference.

한국어 안내는 아래에 있습니다.

## What Aside can do with it

- Work on your project's code directly: search and read files, make exact edits, add dependencies, run commands, tests and builds, restart workflows and check the Preview. A bundled helper (`scripts/replit-shell.js`) moves exact file contents and command output through the terminal and verifies them with SHA-256.
- Tell you what the skill is for when it loads, then report the files it changed, the checks it ran with their exit codes, and what the app showed.
- Stay out of other sessions: it types only into the shell session it created and never into a pane where an agent is running.
- When you ask: read or change the Replit Agent mode, model and effort, send a prompt to Replit Agent and check the result itself, or run Claude Code or Codex in its own session.
- Diagnose shell and agent resets. A workspace tab hidden for 20 minutes disconnects, and Replit then stops the container. The skill includes a keep-alive for background tabs, and makes Claude Code and Codex logins and history survive restarts.
- Follow safe defaults for git, secrets, integrations and publishing.

It leaves its changes uncommitted unless you ask, and it will not switch to a paid mode, accept an upsell, publish, push or handle your API keys unless you explicitly ask.

To read the terminal, Aside needs Replit's Accessible Terminal Output setting (User Settings > Advanced Developer Settings). If it is off, Aside turns it on and tells you.

## Install

Option 1. Paste this into an Aside chat:

```text
Install the Aside skill in the replit-workspace folder of https://github.com/msdkim0424/aside-replit-skill
```

Option 2. Download `replit-workspace.zip` from [Releases](https://github.com/msdkim0424/aside-replit-skill/releases), unzip it, then in Aside open Settings > Capabilities > Skills > Import and choose the `replit-workspace` folder.

Read `replit-workspace/SKILL.md` before installing. Skills change how Aside behaves.

## Try it

- "In my Replit project https://replit.com/@you/app, fix the bug where the login button does nothing, and show me what you changed."
- "Run the tests in that project and fix whatever fails."
- "Ask Replit Agent to plan a dark mode for that project, and tell me which Agent mode and model it used."
- "My Claude Code session on Replit keeps dying. Find out why and keep it alive."

## Files

- `replit-workspace/SKILL.md`: the main instructions.
- `replit-workspace/scripts/replit-shell.js`: the shell helper (open, run, read, write, edit, launch, send, interrupt, close).
- `replit-workspace/references/shell.md`: the helper's API, limits and errors, and coding-agent recipes.
- `replit-workspace/references/resets-and-keepalive.md`: resets, keep-alive, persistent CLI logins, resuming sessions.
- `replit-workspace/references/git-secrets-publishing.md`: git, secrets, integrations and publishing.

## 한국어 안내

[Aside](https://aside.com)(AI 브라우저 에이전트)가 내 계정으로 로그인된 브라우저에서 Replit 프로젝트 작업을 하게 해 주는 스킬입니다. 기본값은 Aside가 직접 코딩하는 것입니다. 워크스페이스에 자기 셸 세션을 열고, 그 안에서 프로젝트 파일을 읽고 고치고 실행하고 테스트한 뒤, 실행 중인 앱까지 확인합니다. Replit Agent, Claude Code, Codex는 요청할 때만 씁니다. 2026년 12월 replit.com에서 테스트했습니다.

할 수 있는 일

- 프로젝트 코드를 직접 작업합니다. 파일 검색과 읽기, 정확한 수정, 의존성 추가, 명령어·테스트·빌드 실행, 워크플로 재시작, Preview 확인까지 합니다. 함께 들어 있는 헬퍼(`scripts/replit-shell.js`)가 파일 내용과 명령어 출력을 터미널로 정확히 주고받고 SHA-256으로 검증합니다.
- 스킬을 불러오면 이 스킬이 무엇을 하는지 먼저 알려 주고, 끝나면 바꾼 파일, 실행한 검사와 종료 코드, 앱에서 확인한 결과를 보고합니다.
- 자기가 만든 셸 세션에만 입력하고, 에이전트가 돌고 있는 창에는 입력하지 않습니다.
- 요청하면 Replit Agent의 모드, 모델, effort를 확인하거나 바꾸고, Replit Agent에 프롬프트를 보내 결과를 직접 확인하거나, Claude Code나 Codex를 자기 세션에서 실행합니다.
- 셸과 에이전트가 자꾸 꺼지는 이유를 진단합니다. 워크스페이스 탭이 20분 동안 백그라운드에 있으면 연결이 끊기고 Replit이 컨테이너를 종료합니다. 백그라운드 탭의 연결을 유지하는 방법(keep-alive)과, Claude Code와 Codex의 로그인과 대화 기록을 재시작 후에도 남기는 방법이 들어 있습니다.
- git, 시크릿, 연동, 배포를 안전하게 다룹니다.

요청하지 않는 한 변경 사항을 커밋하지 않고, 유료 모드 전환, 업셀 수락, 배포, 푸시, API 키 입력도 하지 않습니다.

터미널 내용을 읽으려면 Replit의 Accessible Terminal Output 설정(User Settings > Advanced Developer Settings)이 켜져 있어야 합니다. 꺼져 있으면 Aside가 켜고 알려 줍니다.

설치

1. Aside 채팅에 위의 설치 문장(Option 1)을 그대로 붙여 넣으세요.
2. 또는 [Releases](https://github.com/msdkim0424/aside-replit-skill/releases)에서 `replit-workspace.zip`을 받아 압축을 풀고, Aside의 Settings > Capabilities > Skills > Import에서 `replit-workspace` 폴더를 선택하세요.

설치 전에 `SKILL.md`를 한 번 읽어 보세요. 스킬은 Aside의 동작 방식을 바꿉니다.

## License

MIT, see [LICENSE](LICENSE).
