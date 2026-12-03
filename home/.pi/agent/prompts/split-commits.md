---
description: Split uncommitted changes into small, self-contained commits
argument-hint: "[extra instructions]"
---
Split the uncommitted changes in this repo into small commits, one per logical unit of work, instead of one big commit.

1. Read `git status` and the full diff (`git diff` and `git diff --staged`, plus any untracked files). Check the repo's AGENTS.md and recent `git log` for commit message style.
2. Group the changes into units that each make sense on their own: one fix, one feature, one refactor, one config change. Split a file across commits when its hunks belong to different units. Keep related changes together (code plus its test, config plus the code that reads it).
3. Order the units so each commit builds and works on its own; a commit that depends on another goes after it.
4. Show the plan: for each commit, the message and the files or hunks it includes. Flag anything that looks unrelated, accidental, or private (debug code, secrets, machine-generated config lines) and leave it out unless I say otherwise. Wait for me to confirm before committing.
5. Commit each unit in order. Stage partial files without interactive tools: write the hunks to a patch file and use `git apply --cached`. Check `git diff --staged` before each commit matches the plan.
6. Don't push unless the extra instructions below ask for it. At the end, show `git log --oneline` for the new commits and `git status` for anything left over.

${@:-}
