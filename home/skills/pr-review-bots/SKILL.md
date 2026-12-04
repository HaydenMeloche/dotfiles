---
name: pr-review-bots
description: Wait for and respond to Codex and Cursor Bugbot reviews on a GitHub PR. Use after pushing to a PR or marking a draft ready.
---

# PR review bots

Codex and Cursor Bugbot review again on every push and when a draft is marked
ready. Wait for both before reporting.

- Wait with a `monitor` on the PR (`gh_pr`), not a `sleep` loop. It wakes
  when the checks finish or one fails, which covers Bugbot. Codex posts a
  comment, not a check, so it can land a little later.
- Then call `pr_glance` once. Its `bots` section shows Codex's state
  (finished or not, findings or not, and whether it reviewed the head commit)
  and whether Bugbot passed or left comments. Its unresolved threads list
  each bot comment with `file:line` and the thread and comment IDs.
- If Codex hasn't reviewed the head commit yet, wait a minute and call
  `pr_glance` again instead of reporting.
- Reply to each bot comment with the commit that fixes it, or with why it
  wasn't fixed, using the comment ID from `pr_glance`.

Without `pr_glance`: Codex posts no review when it finds nothing. Read the
`codex-review-state` blob in its summary comment and check `status`,
`has_any_findings`, and that `commit_sha` matches the PR head. Bugbot is the
"Cursor Bugbot" check; neutral means it left inline comments.
