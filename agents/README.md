# OVC agents

Each file is one Claude scheduled task: when it runs, what it may touch, and its full instructions.
**This folder is the source of truth.** To change an agent, edit its file here (or ask Claude to), then update the scheduled task to match.

Shared facts every agent uses:
- Data: Google Sheet "OVC Database", file id `1UEGQiJb1JY3xIlruNpcAhZE6zDiWuOniDr6V26hGCbI`. Read it with the Google Drive connector (`download_file_content`, export as xlsx) and Python/openpyxl. Never write to it.
- Noticeboard: Drive folder "Agent notes", id `1lFV4UzsHifNzCp83_CMXrSV5xIA3kYki`.
- Media: Drive folder "OVC > Media", id `1xlgy3nuItWh5qemW-UMBTgJLIjQKLLHc`. Finance reports: `1m1QpDEt23dQPvn9WPl_Oqp9d-iS75aoH`.
- App API (for agents that write): log in at `https://volleyball-signup.vercel.app/api/auth` with a role-limited login. Passwords are not stored here.
- Metricool brand id: `9312863` (Instagram @oasisvolleyballclub).
- Time zone: Asia/Dubai.
- Group photo story: drop one photo per social game in Drive "Story photo – drop the group photo here"; see group-photo-story.md.
- Game announcement: when a new game is published in the app, a "sign-ups are open" story and post for Keri to approve; see game-announcement.md.
