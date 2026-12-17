# pstack (Claude Code build): where it came from

- Source: https://github.com/cursor/plugins/tree/main/harness/pstack/claude-code
- Version 0.15.51, copied from commit 21fd23b108e61ccfbc99f48a07a3168dbec8e052 (2026-12-16).
  pstack itself last changed in aa9d1df (2026-12-03).
- Author: Lauren Tan (@poteto). License: MIT.
- Copied unmodified into `./pstack/` (629 files, 60 skills, 2 agents), plus the three
  `cursor-team-kit` skills below (635 files in all).

## Two copies, one version

- `./pstack/` is for sessions that have no pstack plugin, such as Claude Code cloud sessions.
  They start at `pstack/skills/poteto-mode/SKILL.md` and map Cursor names with
  `pstack/docs/harness/claude-code.md`. `claude --plugin-dir ./pstack` also loads it as a plugin
  for one local session.
- The owner's Mac has pstack installed as a plugin at user scope from the `cursor-plugins`
  marketplace (`pstack@cursor-plugins`). Claude Code never loads `./pstack/` on its own,
  so the two never show up twice.
- Keep both on the same commit. The installed commit is `gitCommitSha` for `pstack@cursor-plugins`
  in `~/.claude/plugins/installed_plugins.json`.

The copy was removed in 51da66c once the plugin was installed, then added back at 0.15.51 because
cloud sessions have no plugin and were reading the 0.15.27 copy out of git history.

## Added from cursor-team-kit

pstack's playbooks call these skills, but they ship in Cursor's separate `cursor-team-kit` plugin
(v1.2.0, MIT, Copyright 2026 Cursor), which has no Claude Code build. Copied unmodified from the
same commit into `./pstack/skills/`, each with the team kit's LICENSE. On the Mac they live in
`~/.claude/skills/`. None of the three has changed since commit f9be7aa (2026-10-18).

- `deslop`: strips AI slop from the branch's code diff before commit.
- `control-ui`: drives a local web, IDE or Electron UI through Playwright or CDP for verification.
- `control-cli`: drives an interactive CLI or TUI through tmux or a PTY script for verification.

All three are instructions only, with no scripts and no network calls.
0.15.51 calls no other `cursor-team-kit` skill.

`/autopilot` is not here. It is a closed-source Cursor built-in that watches a PR.
In pstack, `poteto-mode` sends PR-watching requests to `playbooks/babysit.md` instead.

## Audit notes (0.15.51, 2026-12-17)

- No hooks, no MCP servers, no settings overrides, no binaries (apart from 6 guide JPEGs).
- `skills/poteto-mode/scripts/` (the `watch-pr` PR watcher): every `gh` call is read-only
  (`pr view/list/checks`, `api graphql` queries, no mutations). The only install is
  `bun install --frozen-lockfile` of `commander@14.0.0`.
- `skills/show-me-your-work/scripts/log.sh` appends rows to a local TSV file.
- `skills/statechart/` is new since 0.15.27. When run, it installs Java (temurin-25) and the TLA+
  tools jar v1.7.4 through `mise`, and a Lean 4 toolchain from GitHub releases. Both downloads are
  pinned to a sha256 checksum.
- Other skills new since 0.15.27: `reframe`, `no-prose`, `ketchup-video`,
  `maintain-formal-verification-skill`. None removed.
- Watch out for:
  - `poteto-mode` defaults to "just do it" for reversible and external actions such as team chat or tickets.
    Claude Code's permission prompts still apply.
  - `make-bot-ui` tells the agent to run `curl -fsSL https://tailscale.com/install.sh | sudo sh`.
  - `poteto-mode` now has every subagent read `skills/poteto-mode/worker.md` first.
  - `/setup-pstack` writes model choices to `~/.claude/rules/pstack-models.md`, which Claude Code
    loads into every session.
  - Most pstack PRs are merged by the author with no other reviewer, and releases come almost daily.
    Diff before you update.

## Update

1. Fetch the newest catalog: `claude plugin marketplace update cursor-plugins`.
   This refreshes the clone in `~/.claude/plugins/marketplaces/cursor-plugins` but not the installed plugin.
2. Review what changed since the commit above:
   `git -C ~/.claude/plugins/marketplaces/cursor-plugins diff <commit above> HEAD -- harness/pstack/claude-code`
3. Install it on the Mac: `claude plugin update pstack@cursor-plugins`, then start a new session.
4. Replace `./pstack/` with `harness/pstack/claude-code` from the same commit, then copy the three
   `cursor-team-kit` skills back into `./pstack/skills/`, each with the team kit's LICENSE.
   Re-copying deletes them.
5. Update the commit and version above. If pstack starts calling another `cursor-team-kit` skill,
   copy it into `./pstack/skills/` and `~/.claude/skills/` too.
