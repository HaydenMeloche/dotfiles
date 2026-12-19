# dotfiles

This is my personal macOS development setup, kept in git so I can rebuild a machine quickly, track down config changes when something breaks, and share pieces that might be useful. It covers a lot of tools, though day to day I mostly use Herdr as my multiplexer, Pi as my harness, and the various terminal tools in this repo with Zsh as my shell.

I primarily use AI to alter my config, and this repo is laid out to make it easy for an agentic tool to do that (with `AGENTS.md` instructions, symlinked configs, and local-only files for private settings). It's tailored to how I work, so if you're browsing for ideas, copy what you like rather than running `./bootstrap` directly.

## Current favourites

Rather than listing every tool in this repo, here are my current favourites that I recommend checking out:

- **[Herdr](https://herdr.dev)** (`home/.config/herdr/config.toml`) — Vim-style navigation with `Ctrl-W`, `Alt-1..9` for the first nine agents, `Alt-0` for the tenth, and `Alt-[` / `Alt-]` to cycle through agents. Copied on first setup.
- **[Pi](https://github.com/badlogic/pi-mono)** (`home/.pi/agent/`, `home/AGENTS.md`, `home/skills/`) — My daily coding harness, paired with [`pi-open-tui`](https://github.com/OldSuns/pi-open-tui) (`open-tui.json`), a custom startup header (`extensions/welcome.ts`) with my GitHub avatar drawn as an inline image, Git status and 7-day commit stats, a gradient working spinner (`extensions/indicator.ts`), automatic session names from the first prompt, which also set the window title (`extensions/title.ts`), compact one-line tool calls with result summaries and inline colored diffs (`extensions/tool-rows.ts`), a working line that only shows text for queued messages and open questions (`extensions/working.ts`), the git branch and context percentage on the right of the footer so the working status in the top left doesn't push them around (`extensions/status.ts`), short labels for long links and code-styled file paths in messages (`extensions/links.ts`), Herdr pane instructions (`home/AGENTS.md`), type definitions for editing the extensions (`extensions/package.json`, `tsconfig.json`), subagents ([`pi-subagents`](https://www.npmjs.com/package/pi-subagents)), a `/split-commits` prompt (`prompts/split-commits.md`) that breaks uncommitted changes into small commits, a `/review` prompt (`prompts/review.md`) that reviews any repo under the current folder with ranked findings and a verdict, Pi-only instructions (`APPEND_SYSTEM.md`), and shared `AGENTS.md` instructions and skills synced across tools.
- **Zsh + terminal tools** (`home/.zshrc`, `home/.config/sheldon/plugins.toml`, `lib/`) — Fast startup (~0.15s) managed with [Sheldon](https://github.com/rossmacarthur/sheldon); [`fzf`](https://github.com/junegunn/fzf) wired to [`fd`](https://github.com/sharkdp/fd), [`bat`](https://github.com/sharkdp/bat), and [`eza`](https://github.com/eza-community/eza) previews; [`zoxide`](https://github.com/ajeetdsouza/zoxide) (`Alt-Z` without losing a half-typed command); `smartdots` (`...` → `../..`); and `bat` as `MANPAGER`.
- **[Worktrunk](https://github.com/max-sixty/worktrunk) + Git** (`home/.config/worktrunk/config.toml`, `home/.gitconfig`) — `wt` keeps worktrees tucked into `.worktrees/<branch>` inside each repo (great for one agent per worktree), and [`hunk`](https://github.com/modem-dev/hunk) handles diffs as the Git pager.
- **Aliases & shell helpers** (`lib/aliases.zsh`, `home/.gitconfig`) — Small quality-of-life shortcuts: `killport 3000` to kill whatever is listening on a port, `git-root` to jump to the repo root, `oo` to open the current directory in Finder, `myip` and `path` for quick checks, `reload` / `update` for shell and dotfiles upkeep, and Git aliases like `git undo`, `git redo`, and `gh:` shorthand for `git@github.com:`.

## Install

```sh
git clone git@github.com:HaydenMeloche/dotfiles.git ~/.dotfiles
cd ~/.dotfiles
./bootstrap
```

`bootstrap` installs Homebrew (if missing), runs `brew bundle`, applies macOS defaults, installs NVM, SDKMAN!, Codex, Claude Code, Cursor Agent CLI, and Pi, links config files into `~`, and updates Sheldon plugins. Rex is installed separately from the Rex website.

### Symlinks vs copy-once files

- Most files under `home/` are symlinked into `~` (existing non-symlink files are backed up with a timestamp). Editing `~/.zshrc` edits `home/.zshrc` directly.
- Files that apps rewrite with machine state are copied once on first install instead of linked: `~/.codex/config.toml`, `~/.cursor/cli-config.json`, `~/.pi/agent/settings.json`, `~/.gitconfig.local`, and `~/.ssh/config`.
- `home/AGENTS.md` is linked for Claude Code, Codex, and Pi, and written to `~/.cursor/rules/agents.mdc` with `alwaysApply: true` frontmatter.

### After install

1. Set Git name and email in `~/.gitconfig.local`.
2. Configure SSH keys in `~/.ssh/config`.
3. Put private environment variables and machine-specific paths in `~/.zshlocal`.
4. Optional: copy `repos.tsv.example` to `~/.repos.tsv` and run `scripts/clone-repos` to clone repositories into `$CODE_DIR` (default `~/code`).
