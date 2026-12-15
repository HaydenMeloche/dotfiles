export DOTFILES="${DOTFILES:-$HOME/.dotfiles}"
export CODE_DIR="${CODE_DIR:-$HOME/code}"
export LANG="en_US.UTF-8"
export PAGER="less"
export EDITOR="nvim"
export VISUAL="$EDITOR"
export GIT_USERNAME="HaydenMeloche"
export PI_TODO_PATH="$HOME/.pi/agent/todos"

setopt noclobber
setopt auto_cd

path_prepend() {
  [[ -d "$1" ]] || return
  case ":$PATH:" in *":$1:"*) ;; *) export PATH="$1:$PATH" ;; esac
}

path_prepend "$HOME/.local/bin"
path_prepend "$DOTFILES/bin"
path_prepend "$HOME/.npm-global/bin"
path_prepend "$HOME/.bun/bin"

# Keep navigation and display helpers available even if shell plugins fail to load.
[[ -f "$DOTFILES/lib/lscolors.zsh" ]] && source "$DOTFILES/lib/lscolors.zsh"
[[ -f "$DOTFILES/lib/smartdots.zsh" ]] && source "$DOTFILES/lib/smartdots.zsh"

export NVM_DIR="$HOME/.nvm"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then
  source "$NVM_DIR/nvm.sh" --no-use
  _nvm_default="$NVM_DIR/versions/node/$(<"$NVM_DIR/alias/default")"
  if [[ -d "$_nvm_default/bin" ]]; then
    path_prepend "$_nvm_default/bin"
  else
    nvm use default --silent
  fi
  unset _nvm_default
fi

export SDKMAN_DIR="$HOME/.sdkman"
[[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"

# Keep the Cloud CLI available without displaying its active account in the prompt.
export SPACESHIP_GCLOUD_SHOW=false

fpath=("$HOME/.docker/completions" $fpath)

plugins=()
ZSH_THEME=""
if command -v sheldon >/dev/null 2>&1; then
  eval "$(sheldon source)"
fi

zstyle ':completion:*' menu no
zstyle ':completion:*:descriptions' format '[%d]'
zstyle ':fzf-tab:*' switch-group '<' '>'
zstyle ':fzf-tab:complete:(cd|z):*' fzf-preview 'eza -1 --color=always $realpath'
zstyle ':fzf-tab:complete:(cat|bat|less|nvim|vim|e):*' fzf-preview '[[ -d $realpath ]] && eza -1 --color=always $realpath || bat --color=always --style=numbers --line-range=:200 $realpath'

[[ -f "$DOTFILES/lib/aliases.zsh" ]] && source "$DOTFILES/lib/aliases.zsh"

if command -v direnv >/dev/null 2>&1; then
  eval "$(direnv hook zsh)"
fi

# `wt switch` needs a shell function to cd into the worktree.
if command -v wt >/dev/null 2>&1; then
  eval "$(wt config shell init zsh)"
fi

# Ctrl-R command-history search, Ctrl-T file search, and Alt-C directory search.
if command -v fzf >/dev/null 2>&1; then
  source <(fzf --zsh)
  if command -v fd >/dev/null 2>&1; then
    export FZF_DEFAULT_COMMAND='fd --type f --hidden --exclude .git'
    export FZF_CTRL_T_COMMAND="$FZF_DEFAULT_COMMAND"
    export FZF_ALT_C_COMMAND='fd --type d --hidden --exclude .git'
  fi
  export FZF_CTRL_T_OPTS="--preview 'bat --color=always --style=numbers --line-range=:200 {}'"
  export FZF_ALT_C_OPTS="--preview 'eza -1 --color=always {}'"
fi

if command -v bat >/dev/null 2>&1; then
  export MANPAGER="sh -c 'col -bx | bat -l man -p'"
  export MANROFFOPT='-c'
  export BAT_THEME='ansi'
fi

if [[ -d "$DOTFILES/custom" ]]; then
  for file in "$DOTFILES"/custom/*.zsh(N); do source "$file"; done
fi

# This file is intentionally untracked: tokens, work endpoints, and local paths go here.
[[ -f "$HOME/.zshlocal" ]] && source "$HOME/.zshlocal"

# Smarter cd: `z foo` jumps to frecent directories, `zi` picks with fzf.
# Initialized last so its directory-change hook isn't overridden.
if command -v zoxide >/dev/null 2>&1; then
  eval "$(zoxide init zsh)"

  # Alt-Z opens the zi picker, keeping any half-typed command for later.
  zoxide-jump() { zle push-input; BUFFER="zi"; zle accept-line }
  zle -N zoxide-jump
  bindkey '\ez' zoxide-jump

  # `z foo<Tab>` lists zoxide's matches for foo, falling back to local folders.
  _z_zoxide() {
    (( CURRENT == 2 )) && [[ -n $PREFIX ]] || { _cd -/; return }
    local -a dirs=(${(f)"$(zoxide query -l --exclude "$PWD" -- $PREFIX 2>/dev/null)"})
    (( $#dirs )) && compadd -U -V zoxide -- $dirs || _cd -/
  }
  compdef _z_zoxide z
fi

