# Contributing: team Git workflow

Team: Pin Wei (owner), Marcus, Germaine, Jovan. Read [`AGENTS.md`](AGENTS.md) and [`HANDOVER.md`](HANDOVER.md) §11 (who owns which files) first.

## Branches
- `main` must always run, at least in offline mode. **Nobody pushes directly to `main`.**
- One branch per task: `<name>/<short-task>`, e.g. `marcus/review-screen`, `germaine/rubric`, `jovan/voice-test`.
- Keep branches short-lived (hours, not days), with one task per branch.

## Before starting work (every day)
```bash
git switch main && git pull                 # get the latest main
git switch <name>/<task>                    # your branch, or: git switch -c <name>/<task> for a new one
git merge main                              # pick up teammates' changes
```
Fix conflicts **on your branch**, never on `main`.

## While working
- Make small commits with clear messages: `feat: …`, `fix: …`, `docs: …`, `chore: …`
- Before each commit, run `git status` and check that no `.env`, keys, `.venv/` or `__pycache__/` are included. Stage files by name (`git add path/to/file`) rather than `git add .` when unsure.
- Push your branch: `git push -u origin <name>/<task>`

## Merging (pull requests)
- Open a PR into `main`: `gh pr create --base main --fill`
- The PR description says **what changed**, **how to test it**, and includes **screenshots** if it's UI.
- Before requesting review:
  ```bash
  .venv/bin/python -m py_compile server.py setup_agent.py engine/*.py tools/*.py
  .venv/bin/python server.py                # click through offline mode; no red errors in the browser console
  ```
- At least **1 teammate approves**. Then squash-merge: `gh pr merge --squash --delete-branch`
- If two PRs touch the same file, the second one merges `main` into its branch first and retests.

## Ownership
- Pin Wei owns `main` and does the final merges on hackathon day.
- Tell the group chat **before** editing a file someone else is working on (see HANDOVER §11).
- Follow every rule in `AGENTS.md`: two separate AIs (the character never scores), no invented facts, the rubric lives in `data/rubric.json`, secrets stay server-side, and demo data is labelled as demo.

## Hackathon day (Sat 28 Nov)
- **8:15 pm: freeze `main`.** Bug fixes only, no new features.
- Tag the demo version: `git tag demo-final && git push origin demo-final`
- Keep a backup: the demo running in offline mode, plus a recorded backup video.

## If something goes wrong
- **Merge conflict:** stop and run `git status`. Ask in the group chat, or ask Claude to explain the conflict. **Never force-push to shared branches.**
- **Committed a secret by mistake:** don't push. If it has already been pushed, tell the team immediately and **rotate the key** (create a new one, delete the old one). Deleting the file in a new commit is not enough, because the key stays in history.
- **Never paste API keys** into the group chat, issues, PRs or AI chats. Each person keeps their own keys in `.env`.
