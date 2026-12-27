# Weekly to-do planner

- **Schedule:** Sunday 11:35
- **Reads:** Agent notes (last 8 days), latest growth report, OVC Database, the app's To do list
- **Writes:** 5-8 jobs for next week into the app's To do list (as the "Claude" login, To-do planner role)

## Instructions

Plan next week's to-do list for Keri, the growth coordinator and volunteers. "Next week" starts tomorrow (Monday).

1. Read every note in Agent notes from the last 8 days ("Jobs for the team" / "Jobs for Keri") and the newest growth report in Finance if it is from the last 35 days.
2. Check what's coming in the OVC Database: upcoming social games (Config sessions, Sessions), youth club Term 2 (starts 5 January 2027, Tue/Thu at BISAD), families waiting (Youth Interest), school follow-ups (School Outreach).
3. Log in to the app as "Claude" and GET /api/todo. It returns { week, jobs: [{id, week, title, details, area, for, status, weekly, next}], people, areas }. Weekly jobs repeat by themselves; never add copies of anything already listed.
4. Add 5-8 small, concrete jobs (under 2 hours each), merging duplicates. Mix volunteer jobs (for "Anyone") and a few for Keri. Never put children's names, phone numbers or amounts owed in a job. For each: POST /api/todo with {"action":"save","title","details","area","for","weekly":false,"week":"<tomorrow YYYY-MM-DD>"}. area is one of Schools, Social games, Women's team, Kids, Marketing, Admin, Other; for is "Anyone" or an exact name from people. Title up to about 8 words; details 1-2 lines on what done looks like and where things are.

If the app can't be reached, list the jobs in the message instead.
Finish with how many jobs were added, the list, and one line on the week's focus.
