---
name: pr-review-bots
description: Wait for and respond to Codex and Cursor Bugbot reviews on a GitHub PR. Use after pushing to a PR or marking a draft ready.
---

# PR review bots

Codex and Cursor Bugbot review again on every push and when a draft is marked
ready. Wait for both before reporting.

- Wait with a `monitor` on the PR (`gh_pr`), not a `sleep` loop. It wakes
  when the checks finish or one fails, which covers Bugbot. Codex posts a
  comment, not a check, so read its comment once the monitor reports.

- Codex: when it finds nothing it posts no review. Read the
  `codex-review-state` blob in its summary comment and check `status`,
  `has_any_findings`, and that `commit_sha` matches the PR head.
- Bugbot: it's the "Cursor Bugbot" check. Neutral means it left inline
  comments.
- Reply to each bot comment with the commit that fixes it, or with why it
  wasn't fixed.
