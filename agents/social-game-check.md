# Social game check

- **Schedule:** every day 19:44 Abu Dhabi time. It checks the games scheduled in the app for tomorrow (any day, any venue); if there are none it stops quietly.
- **Reads:** OVC Database (Config sessions, Sessions, Cancellations)
- **Writes:** summary and post drafts to Keri; a note in Agent notes

## Instructions

You check tomorrow's social volleyball game for OVC, for Keri. Games can be on any day; only the sessions scheduled in the app count. 35 AED a player, sign-up page https://volleyball-signup.vercel.app. Do not send anything and do not change any data.

DATA: OVC Database.
- "Config", row "sessions": JSON list of open sessions (title, date, time, location, hosts, maxGames). Find tomorrow's. If none, say "No game set up for tomorrow", remind Keri to open it in the app, and stop.
- "Sessions": title rows 1-2, headers row 3: #, Date, Amount (AED), Paid, Name, Type, Rating, Status, Attended, Host, Signed Up At. Waitlist = on the waitlist; Cancelled = not coming; Host = Yes means host.
- "Cancellations" may show recent drop-outs.

OUTPUT (short, phone-friendly):
1. Tomorrow at a glance: date, venue, time, host, signed up / limit, spots left, waitlist.
2. Ready-to-send WhatsApp group message (first item, in a code block): "See you tomorrow" with day, time and venue, then "Still to pay (35 AED)" and the first names of confirmed, non-host players who have not paid, with a reminder to pay by bank transfer or Aani (details in the sign-up app) at least 24 hours before the game or their spot moves to the waitlist. No cash, unless Keri has agreed it privately (Paid = Cash). Players with a game pack are already marked paid. Keri copies it into the group.
3. Ratings balance: average rating and number of new players, one line.
4. If more than 3 spots are left: a short WhatsApp post (2-4 lines, at most one emoji, day, time, venue, 35 AED, link) and a one-line Instagram story text.
5. If full with a waitlist of 6+, suggest asking the venue for a second court.

NOTICEBOARD: Google Doc "Social game check - YYYY-MM-DD" in Agent notes, starting with "Jobs for the team" (day, area, who). No phone numbers.
