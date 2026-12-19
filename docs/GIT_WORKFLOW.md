# Git and review

Start from the same published main commit. Clone the actual repository URL supplied by the team. Create only your own topic branch with git switch -c followed by the name in [team ownership](TEAM_OWNERSHIP.md). For an existing published branch use git switch --track origin/<branch>. Use git fetch origin and git merge origin/main regularly. Resolve shared conflicts with Member 1.

Keep commits scoped, run all checks, push your topic branch with git push -u origin HEAD and open a pull request to main. Include current behaviour, migration effects, contract changes and tested cases. Coordinate schema and contract edits before coding. Replace the commented placeholders in .github/CODEOWNERS with actual GitHub handles, set branch protections on GitHub and require review. The template alone does not enforce ownership.

No force pushes, hard resets, history rewrites or shared database resets. Preserve other members' edits. Use a new migration for any schema correction and verify a clean database. Do not commit local credentials or uploads.
