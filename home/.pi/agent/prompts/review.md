---
description: Review a repo's uncommitted changes or branch, with ranked findings and a verdict
argument-hint: "[repo] [range] [focus]"
---
Review a code change and tell me whether it's ready to ship.

Arguments: ${@:-none}

1. Pick the repo. If the first argument is a directory (relative to the current directory, or a folder name in it), use that. Otherwise use the repo I've been working in during this session. If that's unclear, ask. Run every git command as `git -C <repo>`; the current directory may not be a git repo.
2. Pick the change. If an argument looks like a git range or ref (`main..HEAD`, a branch, a commit), review that. Otherwise review uncommitted work (staged, unstaged and untracked files); if there is none, review the current branch against the merge base with the default branch (`git merge-base origin/HEAD HEAD`). Say what you're reviewing before you start.
3. Read the repo's AGENTS.md or CLAUDE.md and treat its rules as review criteria. Any remaining arguments are extra focus areas.
4. Read the full diff, then the code around it: callers of changed functions, the tests, and config the change depends on. Don't judge a hunk without its context.
5. Look for bugs, broken edge cases, security problems, missing error handling, missing or wrong tests, and anything that breaks the repo's rules. Skip style nits a formatter or linter would catch.
6. Check every finding against the code before reporting it. Drop anything you can't point to a line for.
7. Report:
   - Verdict first: **ship**, **ship after fixes**, or **don't ship**, with one line on why.
   - Findings ranked P0 (breaks prod or loses data) to P3 (minor), each with `file:line`, what goes wrong and when, and the fix. Mark how sure you are when it's not certain.
   - Open questions, if any.
8. Don't change any code. Offer to fix the findings and wait for me to say which.
