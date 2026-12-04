# Pi

Instructions for this harness. The shared AGENTS.md covers how to work; this
covers Pi's tools.

- Watch CI, PR checks, deploys and slow commands with the `monitor` tool.
- For a long-running job, run it in the foreground with the bash tool (Pi
  moves it to the background after 30s and reports when it ends) or start it
  with `monitor`'s `command`. Don't detach it with `&`, `nohup` or `setsid`;
  the job can die when the call returns, and macOS has no `setsid`.
- Subagents run through the `subagent` tool.
- Open a PR with one `gh pr create` call: pass labels (`-l`), reviewers
  including teams (`-r org/team`), `--draft` and `--body-file` to it, and use
  the URL it prints. Don't follow it with `gh pr edit` or `gh pr view` to add
  or check those.
