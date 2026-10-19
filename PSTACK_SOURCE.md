# pstack (Claude Code build): where it came from

- Source: https://github.com/cursor/plugins/tree/main/harness/pstack/claude-code
- Installed as a plugin at user scope (all projects) from the `cursor-plugins` marketplace (`cursor/plugins`):
  `pstack@cursor-plugins` 0.15.27, commit 6b78e9f4e46c75d1697d837e51f07c2692e60b24 (2026-10-19).
- Author: Lauren Tan (@poteto). License: MIT.
- An unmodified copy used to live in `./pstack/`. It was removed once the plugin was installed;
  commit a04e6fe still has it.

## Added from cursor-team-kit

pstack's playbooks call these skills, but they ship in Cursor's separate `cursor-team-kit` plugin
(v1.2.0, MIT, Copyright 2026 Cursor), which has no Claude Code build. Copied unmodified from commit
f9be7aa00c2b2bf4b13562143a6918445e06b99d into `~/.claude/skills/`, each with the team kit's LICENSE:

- `deslop`: strips AI slop from the branch's code diff before commit.
- `control-ui`: drives a local web, IDE or Electron UI through Playwright or CDP for verification.
- `control-cli`: drives an interactive CLI or TUI through tmux or a PTY script for verification.

All three are instructions only, with no scripts and no network calls.
They sit outside the plugin, so plugin updates leave them alone.

`/autopilot` is not here. It is a closed-source Cursor built-in that watches a PR.
In pstack, `poteto-mode` sends PR-watching requests to `playbooks/babysit.md` instead.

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

1. Fetch the newest catalog: `claude plugin marketplace update cursor-plugins`.
   This refreshes the clone in `~/.claude/plugins/marketplaces/cursor-plugins` but not the installed plugin.
2. Review what changed since the installed commit (`gitCommitSha` for `pstack@cursor-plugins` in
   `~/.claude/plugins/installed_plugins.json`):
   `git -C ~/.claude/plugins/marketplaces/cursor-plugins diff <installed sha> HEAD -- harness/pstack/claude-code`
3. Install it: `claude plugin update pstack@cursor-plugins`, then start a new session.
4. Update the commit above. If pstack starts calling another `cursor-team-kit` skill, copy it into `~/.claude/skills/` too.
