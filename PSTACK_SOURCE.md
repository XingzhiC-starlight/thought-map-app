# pstack (Claude Code build): where it came from

- Source: https://github.com/cursor/plugins/tree/main/harness/pstack/claude-code
- Commit: f9be7aa00c2b2bf4b13562143a6918445e06b99d (2026-10-18), plugin version 0.15.27
- Author: Lauren Tan (@poteto). License: MIT.
- Copied unmodified into `./pstack/` (157 files, 55 skills, 2 agents).

## Added from cursor-team-kit

pstack's playbooks call these skills, but they ship in Cursor's separate `cursor-team-kit` plugin
(v1.2.0, MIT, Copyright 2026 Cursor), which has no Claude Code build. Copied unmodified from the same
commit into `./pstack/skills/`, each with the team kit's LICENSE:

- `deslop`: strips AI slop from the branch's code diff before commit.
- `control-ui`: drives a local web, IDE or Electron UI through Playwright or CDP for verification.
- `control-cli`: drives an interactive CLI or TUI through tmux or a PTY script for verification.

All three are instructions only, with no scripts and no network calls.

`/autopilot` is not here. It is a closed-source Cursor built-in that watches a PR.
In pstack, `poteto-mode` sends PR-watching requests to `playbooks/babysit.md` instead.

Re-copying `harness/pstack/claude-code` over `./pstack/` deletes these three folders, so copy them again afterwards.

## Audit notes (2026-10-18)

- No hooks, no MCP servers, no settings overrides, no binaries (apart from 6 guide JPEGs).
- Scripts under `skills/poteto-mode/scripts/` and `skills/show-me-your-work/scripts/`:
  `gh`/`git` calls are read-only (`pr view/list/checks`, GraphQL queries, `git worktree list`).
  The only install is `bun install --frozen-lockfile` of `commander@14.0.0`.
- Watch out for:
  - `poteto-mode` defaults to "just do it" for reversible and external actions such as team chat or tickets.
    Claude Code's permission prompts still apply.
  - `make-bot-ui` tells the agent to run `curl -fsSL https://tailscale.com/install.sh | sudo sh`.
  - Most pstack PRs are merged by the author with no other reviewer, and releases come almost daily.
    Diff before you update.

## Update

Re-copy `harness/pstack/claude-code` from a newer commit and diff it against `./pstack/`.
Or install the tracked version instead: `/plugin marketplace add cursor/plugins`, then `/plugin install pstack@cursor-plugins`.
