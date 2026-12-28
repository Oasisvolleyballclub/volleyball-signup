# How OVC runs

One club, one system. Everything below lives in one of four places.
If you build something new (an agent, a sheet, a dashboard), it connects to these.
It does not get its own copy of the data.

| What | Where | Who can change it |
|---|---|---|
| **The app** (sign-ups, money, kids, stats, schools, to-do, dashboard) | This repo, deployed on Vercel at https://volleyball-signup.vercel.app (pushes to `main` go live in about a minute) | Keri, collaborators |
| **The data** | Google Sheet "OVC Database" (file id `1UEGQiJb1JY3xIlruNpcAhZE6zDiWuOniDr6V26hGCbI`), owned by info@oasisvolleyballclub.com. The app reads and writes it. Agents only read it. | Only the app writes it. |
| **Files and media** | Google Drive folder "OVC" (Media: Raw clips and Photos, each split into Women's team & training / Social games / Youth club / Sponsors, plus Ready to post, Logos & brand; Files: Contracts, Finance, Schools, Sponsors, Policies & insurance, Agent notes) | Keri, Inès |
| **Agents** (Claude scheduled tasks) | Instructions in [`agents/`](agents/) in this repo. They run in Keri's Claude account. | Change the file here first, then the scheduled task. |

## Rules

1. **One source of truth.** Numbers come from the OVC Database sheet (or the app's Export all data button). No separate trackers that drift.
2. **Agents read; people approve.** Agents draft messages, posts and plans. A person approves anything that goes out, except payment reminders and welcome messages, which Keri allows to send automatically once WhatsApp sending is set up.
3. **Agents talk through the noticeboard.** Each agent writes a short note to Drive > OVC > Files > Agent notes, starting with "Jobs for the team". The Sunday to-do planner turns those notes into jobs in the app's To do list.
4. **Agents that write to the app use a login with only the rights they need.** The "Claude" login has the To-do planner role: it can add and edit to-do jobs and nothing else. Passwords are never written in this repo.
5. **No personal data in shared notes.** No children's names, phone numbers or amounts owed in Agent notes or to-do jobs.

## The agents

| Agent | When (Abu Dhabi time) | What it does | Writes to |
|---|---|---|---|
| [Daily brief](agents/daily-brief.md) | Every day 7:14 | Today's sessions, what needs Keri, profit vs 20K | Keri (notification) |
| [Families follow-up](agents/families-follow-up.md) | Every day 8:37 | Families waiting for a reply, with WhatsApp drafts | Keri; Agent notes on Saturdays |
| [Social game check](agents/social-game-check.md) | Sun & Thu 10:38 | Tomorrow's game: sign-ups, unpaid, fill-up post | Keri; Agent notes |
| [Social media plan](agents/social-media-plan.md) | Sun 7:38 | Instagram stats, 3 Canva posts as Metricool drafts, 2 reel ideas | Metricool drafts; Agent notes |
| [Weekly to-do planner](agents/weekly-todo-planner.md) | Sun 11:35 | Reads all notes, adds next week's jobs to the app | App To do list |
| [Lapsed players](agents/lapsed-players.md) | 1st & 15th, 10:41 | Social players who stopped coming, with messages | Keri; Agent notes |
| [Money chaser](agents/money-chaser.md) | 28th, 9:42 | Everyone who owes, with reminders | Keri; Agent notes |
| [Monthly growth report](agents/monthly-growth-report.md) | 1st, 8:34 | Profit by area, players, projections, 3 focus points | Drive > Files > Finance |

## The app, for builders

- Next.js 15 (app router) in `src/app`, API routes in `src/app/api`, logic in `src/lib`.
- Google Sheets is the database (`src/lib/sheets.js`). Each feature owns its tabs (for example `src/lib/todoData.js` owns "To Do"). New tabs are created automatically with headers.
- Logins and roles: `src/lib/auth.js` (`ROLES`) and `src/app/StaffAuth.js` (`ROLE_TABS`). Roles: admin, host, ladies, kids, growth, schools, volunteer, planner.
- Money logic: `src/lib/money.js` (`summarise`), used by the Money tab, the dashboard and the export.
- Program management: `/manage` (admin and growth coordinator). Left menu with the big-screen dashboard, weekly agenda, team, responsibilities, finances, marketing, workflow links and club material. The weekly agenda is built in `src/lib/agenda.js` from the Weekly Plan, Plan Changes and Competitions tabs, plus what the app recorded on past dates. Its own tabs are in `src/lib/manageData.js`.
- Big-screen dashboard: `/dashboard`. Export of all data: `/api/export`.
- Secrets (Google service account, session secret, later the WhatsApp and Anthropic keys) live in Vercel environment variables, never in the repo.

## Planned next

- **Marketing tab** in the app: Inès's content agents put planned posts (Drive file, caption, platform, time) into the app; Keri approves or rejects there; approved posts go to the publishing tool (Metricool or similar). Agents use a "marketing" role login.
- **WhatsApp sending** (Meta WhatsApp Business API): instant welcome messages and payment reminders from the app.
- **Noor** on the website as a real AI assistant (needs an Anthropic API key in Vercel).

## Calendar

The big-screen dashboard (/dashboard) has a year-at-a-glance calendar. Programme days come from the app by themselves (social games set up in the app, women's team Tuesday/Thursday to the end of the season, kids groups by term). Tournaments, school breaks and one-off events live in the "Calendar Events" tab and can be added from the dashboard. Colours: pink women's training, deep pink tournaments, money green social games, turquoise ASA (ECAs), deep blue teen academy, grey breaks.
