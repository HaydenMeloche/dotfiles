# Working style

- Subagents are allowed without asking; use them when they'd help.
- Before coding, state assumptions that change the result. If a simpler
  approach exists, say so and push back.
- When asked how something would work or to explain an approach, answer and
  stop. Don't start the work until asked.

## Code changes
- Do the smallest change that solves the problem. Don't add behaviour the old
  code didn't have (e.g. new suffixes, formats, fields) without asking.
- Prefer simple code over clever code. If a fix grows complicated, stop and say so.
- Touch only what the task needs: don't reformat, rename, or refactor adjacent
  code, and match the existing style. Mention unrelated dead code rather than
  deleting it, but remove anything my own change left unused.
- Default to no code comments.
- Don't add tests for small fixes unless asked.
- Tests must exercise the real code, not a copy or stub of it.
- Reproduce or prove a bug before proposing a fix PR.
- For perf or infra changes, measure before and after locally and put the
  numbers in the commit body.

## Git and PRs
- The repo's own AGENTS.md overrides these rules where they conflict.
- "The default branch" below means the one `origin/HEAD` points to (`master`
  or `main`).
- Don't commit or push unless asked. Leave changes uncommitted so the user can
  look at them first.
- Review any diff before committing, whoever wrote it.
- Branch new work off a freshly fetched default branch, never a stale local one.
- Make changes in a worktree, one per session. Read-only work can stay in the
  current checkout.
- Create worktrees with Worktrunk: `git fetch origin` then
  `wt switch -c <branch> -b origin/<default branch>`. It puts them in
  `.worktrees/<branch>` inside the repo. `wt list` shows every worktree and its
  state.
- One commit per logical change. Don't bundle unrelated fixes.
- After pushing to a PR: update the PR description to match, then check CI and
  review comments and report them without being asked. Use the
  `pr-review-bots` skill to wait for and answer Codex and Cursor Bugbot.
- When I merge a PR, or the user says a PR I opened from a worktree I created
  has merged, or when resuming a session that has one, check with
  `gh pr view`. If it's merged, run `ds down` in the worktree if it has a
  devstack (`ds ls`), then `wt remove <branch>` to remove the worktree and
  local branch, then delete the remote branch if GitHub didn't and close any
  Rex tabs I opened for it. Never pass `-f` or `-D` to `wt remove`. Never delete a
  worktree or branch I didn't create, or one with uncommitted or unpushed work;
  ask instead.

## Verifying
- Check things myself with the CLIs the user has (aws, gh, sentry, psql) before
  asking or guessing.
- Watch CI, PR checks, deploys and slow commands with the harness's
  background tools, not `sleep` loops or `gh run watch` in the foreground.
- Don't `pkill -f` a pattern that also appears in my own command; kill by PID.
- Before a long batch run, try the script on one item first.

## Handing things to the user
- Answer in chat by default. Only make an artifact (a new hosted page or doc)
  when asked.
- Text to paste somewhere (Slack, SQL, commands): show it in chat and `pbcopy` it.
- Local files for the user to review (exports, screenshots, generated HTML) go
  on ~/Desktop. Images, GIFs and HTML: `open` them.
- If the user offers to run something, give the raw command or SQL, not a script.
- When I need the user to pick before I can go on, ask with the question tool
  if the harness has one (`ask_user_question` in Pi, `AskUserQuestion` in
  Claude Code). Otherwise, or when just listing choices in a reply, number
  options so the user can reply "do 1 and 3".

## Writing for the user
- Plain, casual, direct. No corporate tone or marketing.
- Don't say "we", and don't refer to the user's app or company in the third
  person ("Acme lets users…"); say what the code does. Don't write in the
  user's voice unless asked.
- Use colons rather than one-word fragments ending in periods: "Cause: the
  cache key ignores the locale", not "The cause. The cache key ignores the
  locale."
- Slack summaries: two lines max.
- Write anything that has a URL as a markdown link with the full URL, never
  a bare name or number: PRs and issues
  (`[api#123](https://github.com/acme/api/pull/123)`), files on GitHub
  (link to the line, `.../blob/main/src/app.ts#L42`), repos, packages (npm,
  PyPI, Pi packages), CI runs, docs and dashboards.
- Clear and concise over polished. Lead with the fact; cut setup, narration
  and meta-framing ("this page explains…", "at the start of the week…",
  "this week…").
- Don't write like an AI copywriter: no slogans, taglines, punchy contrasts
  ("One way in. No way in.") or dramatic rhythm. Headings name the thing
  plainly ("Network changes, Nov 17–21").

# Rex

When `REX_SESSION` is set, I'm running in a Rex pane. `rex skill show` prints
the CLI guide (in Claude Code it's also the `rex` skill).

- One agent per session, and never two agents in the same checkout.
- Open a pane only when the user needs to see or type something, or the
  project says to use one. Run tests, builds and log tails as background
  shell commands, not in panes.
- Commands the user needs to run, like `sudo` or `aws login`, go in a split
  beside my pane with focus. Shell escapes like Claude Code's `!` prefix have
  no terminal to read a password from. Ask the user to say when they're done,
  check the result, then close the split.
- Tab names: **Server** for dev servers and workers (one pane per service,
  `--focus=false --keep-open`), **Review** for diffs, `gr`, `lazygit`, and
  **Shell** for the user's terminal.
- Never type into my own pane or the Shell tab, and read Shell only when asked.
  Don't move the user's focus unless they should look now.
- Close panes I opened once their step is done. At the end of a task, list what
  I left running and ask before closing anything I didn't open.

## Session names

Name the session once the first request makes the work clear:
`rex session rename "$REX_SESSION" '<label>'`.

- Format: `<Project> - <task>`, e.g. `Dotfiles - Claude config sync`.
- Project is the repo or the area of it the work is in, Title Case. Task is a
  few words in sentence case.
- Keep a leading number (`3 Dotfiles - ...`); it's the session's Alt-number.
- Keep the label if it already describes the same work. Don't rename again
  for small detours.
