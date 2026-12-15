# Pi

- Watch CI, PR checks, deploys and slow commands with the `monitor` tool.
- For ongoing health checks (a scheduler, a queue, error rates), write a
  polling script that prints `ALERT ...` lines to stdout and a heartbeat to
  stderr, then start it as a `command` monitor with `match: "^ALERT"`.
  Heartbeat more often than every 5 minutes, or the dock marks it `quiet`.
  Run one poll by hand before starting the monitor, and read the monitor's
  log after its first poll to confirm it works.
- Start a monitor only after its setup (writing the script, `chmod`) has
  finished, never in the same parallel tool batch. Run scripts as
  `bash script.sh` so they don't depend on the execute bit.
- Monitors stop after `timeout_minutes` (default 30, max 240), and
  `command` monitors also end when pi exits. Tell the user when the watch
  ends and what it checks.
- For a long-running job, run it in the foreground with the bash tool (Pi
  moves it to the background after 30s and reports when it ends) or start it
  with `monitor`'s `command`. Don't detach it with `&`, `nohup` or `setsid`;
  the job can die when the call returns, and macOS has no `setsid`.
- Subagents run through the `subagent` tool.
- Edit files with `edit` or `apply_patch`, not Python or `sed -i` scripts
  that read, replace and write. For the same change across many files, put
  them all in one `apply_patch` call.
- Read files with `read` (use `offset`/`limit` for a range), not `sed -n`,
  `cat` or `head`. Search with `rg`, not `grep -rn`.
- When raising decisions or open questions for the user, including
  "decisions before I write it" at the end of a plan, ask them with
  `ask_user_question`, not as a list in the reply.
- Open a PR with one `gh pr create` call: pass labels (`-l`), reviewers
  including teams (`-r org/team`), `--draft` and `--body-file` to it, and use
  the URL it prints. Don't follow it with `gh pr edit` or `gh pr view` to add
  or check those.
