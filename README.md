# Replit skill for Aside (`replit-workspace`)

A skill for [Aside](https://aside.com), the AI browser agent, that lets it work inside Replit with your own signed-in account. It covers Replit Agent settings and prompts, a private shell for commands and coding CLIs (Claude Code, Codex, git), workflows, safe git and publishing, and the reason shells and agents die when a workspace tab sits in the background.

Tested on replit.com in December 2026. Replit changes its UI often, so the skill tells Aside to trust what the page shows and to report any difference.

한국어 안내는 아래에 있습니다.

## What Aside can do with it

- Read or change the Replit Agent mode, model and effort, and report the values before and after.
- Send a prompt to Replit Agent and check the result itself instead of trusting the summary.
- Open its own shell session to run commands, Claude Code or Codex, and read back the output and exit codes. It never types into a pane where an agent is already running.
- Restart workflows and confirm the app answers.
- Diagnose shell and agent resets. A workspace tab hidden for 20 minutes disconnects, and Replit then stops the container. The skill includes a keep-alive for background tabs.
- Make Claude Code and Codex logins and history survive restarts, and resume interrupted sessions.
- Follow safe defaults for git, secrets, integrations and publishing.

It will not switch to a paid mode, accept an upsell, publish, force-push or handle your API keys unless you explicitly ask.

## Install

Option 1. Paste this into an Aside chat:

```text
Install the Aside skill in the replit-workspace folder of https://github.com/msdkim0424/aside-replit-skill
```

Option 2. Download `replit-workspace.zip` from [Releases](https://github.com/msdkim0424/aside-replit-skill/releases), unzip it, then in Aside open Settings > Capabilities > Skills > Import and choose the `replit-workspace` folder.

Read `replit-workspace/SKILL.md` before installing. Skills change how Aside behaves.

## Try it

- "Open my Replit project https://replit.com/@you/app and tell me which Agent mode and model it uses."
- "In that project, run the tests in a shell and tell me what failed."
- "My Claude Code session on Replit keeps dying. Find out why and keep it alive."

## Files

- `replit-workspace/SKILL.md`: the main instructions.
- `replit-workspace/references/shell.md`: the shell helper and coding-agent recipes.
- `replit-workspace/references/resets-and-keepalive.md`: resets, keep-alive, persistent CLI logins, resuming sessions.
- `replit-workspace/references/git-secrets-publishing.md`: git, secrets, integrations and publishing.

## 한국어 안내

[Aside](https://aside.com)(AI 브라우저 에이전트)가 내 계정으로 로그인된 브라우저에서 Replit 작업을 대신하게 해 주는 스킬입니다. 2026년 12월 replit.com에서 테스트했습니다.

할 수 있는 일

- Replit Agent의 모드, 모델, effort를 확인하거나 바꾸고 변경 전후 값을 알려 줍니다.
- Replit Agent에 프롬프트를 보내고, 요약만 믿지 않고 결과를 직접 확인합니다.
- 자기 셸 세션을 따로 열어 명령어, Claude Code, Codex를 실행하고 출력과 종료 코드를 읽습니다. 이미 에이전트가 돌고 있는 창에는 입력하지 않습니다.
- 워크플로를 재시작하고 앱이 응답하는지 확인합니다.
- 셸과 에이전트가 자꾸 꺼지는 이유를 진단합니다. 워크스페이스 탭이 20분 동안 백그라운드에 있으면 연결이 끊기고 Replit이 컨테이너를 종료합니다. 백그라운드 탭의 연결을 유지하는 방법(keep-alive)도 들어 있습니다.
- Claude Code와 Codex의 로그인과 대화 기록이 재시작 후에도 남도록 설정하고, 끊긴 세션을 이어서 엽니다.
- git, 시크릿, 연동, 배포를 안전하게 다룹니다.

직접 요청하지 않는 한 유료 모드 전환, 업셀 수락, 배포, 강제 푸시, API 키 입력은 하지 않습니다.

설치

1. Aside 채팅에 위의 설치 문장(Option 1)을 그대로 붙여 넣으세요.
2. 또는 [Releases](https://github.com/msdkim0424/aside-replit-skill/releases)에서 `replit-workspace.zip`을 받아 압축을 풀고, Aside의 Settings > Capabilities > Skills > Import에서 `replit-workspace` 폴더를 선택하세요.

설치 전에 `SKILL.md`를 한 번 읽어 보세요. 스킬은 Aside의 동작 방식을 바꿉니다.

## License

MIT, see [LICENSE](LICENSE).
