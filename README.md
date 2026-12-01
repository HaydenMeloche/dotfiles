# Dotfiles

This repo represents my personal development setup built in an infrastructure-as-code style of repository. I use it to centrally store as many configs as possible and keep them versioned for debugging and sharing purposes.


## Install

```sh
git clone git@github.com:HaydenMeloche/dotfiles.git ~/.dotfiles
cd ~/.dotfiles
./bootstrap
```
The installation script symlinks the files in this repo to the locations that their applications expect their configs to live. For example `$repo_dir/home/.zshrc` (the file in this repo) will be symlinked to `~/.zshrc`. Any direct config updates in the future to `~/.zshrc` is updating the git-versioned file in this repo. Files that apps write machine state into (`~/.codex/config.toml`, `~/.cursor/cli-config.json`, `~/.pi/agent/settings.json`, `~/.gitconfig.local`, `~/.ssh/config`) are copied once instead.

Once the script is complete, set your Git identity in `~/.gitconfig.local` and add your SSH key to `~/.ssh/config`. A `~/.zshlocal` file is created for private environment variables.

Use `dotfiles-update` later to update the repository, packages, and shell plugins.

## What is configured

- `Brewfile` — Homebrew command-line tools and desktop applications.
- `bootstrap` — the main installer: installs Homebrew packages and developer tools, applies macOS defaults, and creates configuration symlinks.
- `bin/dotfiles-update` — updates this repository, Homebrew packages, and Sheldon plugins.
- `scripts/install-{nvm,sdkman,codex,claude,cursor-agent,pi}` — install NVM, SDKMAN!, Codex, Claude Code, Cursor Agent CLI, and Pi if they are not already available.
- `scripts/macos-defaults` — Dark Mode, keyboard and scrolling preferences, never sleeping on AC power, Dock layout, Finder settings, and trackpad click behavior.
- `scripts/clone-repos` — clone the repositories listed in `~/.repos.tsv` (or `$REPOS_FILE`) into `~/code` (or `$CODE_DIR`), without replacing existing directories. `repos.tsv.example` shows the format.

## Shell and terminal

- `home/.zprofile` — Homebrew and Docker CLI environment setup.
- `home/.zshrc` — shell defaults (including `CODE_DIR`, where repos live, default `~/code`), PATH entries, NVM, SDKMAN!, Sheldon, direnv, fzf with bat and eza previews, bat as the man pager, zoxide, Herdr tab naming, and loading of private local settings.
- `lib/aliases.zsh` — common shell and Git aliases plus `killport`.
- `lib/lscolors.zsh` — file-listing and completion colours.
- `lib/smartdots.zsh` — expands repeated `.` keystrokes into parent-directory navigation.
- `home/.config/sheldon/plugins.toml` and `prompt/spaceship.zsh` — Zsh plugin list and the Spaceship prompt loader.
- `home/.config/ghostty/config` — TokyoNight theme, FiraCode Nerd Font, and Option as Alt.
- `home/.config/rex/init.lua` and `home/.config/rex/rex_open.lua` — Rex terminal config and the rex-open picker (Alt-Cmd-O) for files, links and commands in a pane's output. Rex itself is installed from the Rex website, not Homebrew.

## Editor

- `home/.config/nvim/init.lua` — Neovim Treesitter and rendered-Markdown plugins, plus autocomplete when editing a command line opened with Ctrl-X Ctrl-E.

## Git, SSH, and coding agents

- `home/.config/worktrunk/config.toml` — Worktrunk (`wt`) puts worktrees in `.worktrees/<branch>` inside each repo. `.zshrc` loads its shell function so `wt switch` can change directory.
- `home/.gitconfig` — Git defaults, aliases, global ignores, SSH GitHub URL rewriting, and a local identity include.
- `home/.gitignore_global` — ignores common editor, environment, certificate, and signing-key files, plus `.worktrees/`, across repositories.
- `home/.gitconfig.local.example` — template for the untracked local Git identity.
- `home/.ssh/config.example` — template for the untracked SSH GitHub host configuration.
- `home/.codex/config.toml` — starting Codex config (model, permissions, plugins), copied to `~/.codex/config.toml` on first install. Codex keeps trusted projects and hook state in its own copy.
- `home/.codex/hooks.json` and `home/.codex/herdr-agent-state.sh` — report Codex session state to Herdr.
- `home/AGENTS.md` — global coding agent instructions: Rex sessions and panes, working style, code changes, Git and PRs, and writing. `home/.claude/CLAUDE.md` is a symlink to it, `bootstrap` links it to `~/.codex/AGENTS.md` and `~/.pi/agent/AGENTS.md`, and writes it with `alwaysApply: true` frontmatter to `~/.cursor/rules/agents.mdc`.
- `home/skills/` — agent skills shared by Claude Code, Codex, and Pi: `pr-review-bots` (waiting for and answering Codex and Cursor Bugbot). `bootstrap` links each one into `~/.claude/skills/`, `~/.codex/skills/`, and `~/.pi/agent/skills/`.
- `home/.claude/settings.json` — Claude Code display settings and the Rex SessionStart hook.
- `home/.claude/statusline.sh` — status line in the style of pi-powerline-footer (model, folder, git status, context, and cost), linked to both `~/.claude/statusline.sh` and `~/.cursor/statusline.sh`.
- `home/.cursor/cli-config.json` — starting Cursor Agent CLI config (status line, attribution off, auto-review, zen display), copied to `~/.cursor/cli-config.json` on first install. Cursor keeps auth, model picker state, and server caches in its own copy.
- `home/.cursor/hooks.json` and `home/.cursor/herdr-agent-state.sh` — Cursor Agent CLI `sessionStart` hooks for Herdr session state and Rex terminal context.
- `home/.pi/agent/settings.json` — starting Pi settings (packages: apply_patch, web access, Claude Code provider, pi-open-tui, pi-schedule-prompt, Cursor provider; default model; enabled models limited to the latest generation; hidden thinking blocks; startup header without the model scope and loaded-resource listing), copied to `~/.pi/agent/settings.json` on first install. Pi installs listed packages on startup and keeps changelog and device state in its own copy.
- `home/.pi/agent/open-tui.json` — pi-open-tui layout: header off so `welcome.ts` shows, compact tool rows, no thinking preview, footer in the editor border.
- `home/.pi/agent/extensions/herdr-agent-state.ts` — reports Pi session state to Herdr.
- `home/.pi/agent/extensions/welcome.ts` — Pi startup header in a box: time-of-day greeting, model and folder, last session in this directory, Git branch and status, your commits and lines changed over the last 7 days across repos under `$CODE_DIR`, and Pi usage stats.
- `home/.config/herdr/config.toml` — Herdr terminal theme, UI, status indicators, sound, and toast delivery preferences.

## Coding agents in this repo

- `AGENTS.md` — notes for coding agents working on this repo: what must stay out of the public repo, how files are installed, and shell load order. `CLAUDE.md` imports it for Claude Code.

## Local-only settings

- `~/.zshlocal` for private shell variables.
- `~/.gitconfig.local` for Git identity.
- `~/.repos.tsv` for the list of repositories `scripts/clone-repos` clones.
- `~/.ssh/config` and SSH keys for SSH configuration and credentials.
- Codex, Claude, and Cursor CLI authentication, session history, caches, and per-machine trust settings.
