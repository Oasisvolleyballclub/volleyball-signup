// The club's agents (scheduled Claude tasks on Keri's account). Shown on the Agents page.
// Keep in step with agents/*.md and the scheduled tasks. Times are Abu Dhabi time.
export const AGENTS = [
  { id: 'daily-brief', icon: 'sessions', name: 'Daily brief', area: 'Admin', when: 'Every day 7:14',
    does: "Morning summary: today's games and sessions, money this month, and what needs you.", gives: 'A message on your phone' },
  { id: 'families', icon: 'youth', name: 'Families follow-up', area: 'Youth', when: 'Every day 8:37',
    does: 'Finds families waiting for a reply and writes the WhatsApp messages. Give it families to add (also ones where our time or place does not work) and it puts them on the list.',
    gives: 'Message drafts, families added to the list' },
  { id: 'social-game-check', icon: 'ball', name: 'Social game check', area: 'Social', when: 'Every day 19:44',
    does: "Checks tomorrow's game and lists who still has to pay.", gives: 'A WhatsApp message to paste in the group' },
  { id: 'game-announcement', icon: 'image', name: 'Game announcement', area: 'Social', when: 'Every day 12:17 and 19:17',
    does: 'When you publish a new game, makes a "sign-ups are open" story and post.', gives: 'Story to post from Metricool, post draft' },
  { id: 'group-photo-story', icon: 'users', name: 'Group photo story', area: 'Social', when: 'Every day 23:15 (and 11:15)',
    does: 'Turns the game\'s group photo into a Game Night story.', gives: 'Story to post from Metricool' },
  { id: 'social-media-plan', icon: 'calendar', name: 'Social media plan', area: 'Marketing', when: 'Sundays 7:38',
    does: 'Looks at Instagram numbers and makes 3 posts for the week, plus 2 reel ideas.', gives: '3 drafts in Metricool' },
  { id: 'todo-planner', icon: 'check', name: 'Weekly to-do planner', area: 'Admin', when: 'Sundays 11:35',
    does: "Reads the other agents' notes and puts next week's jobs in the app.", gives: 'Jobs in the To do list' },
  { id: 'lapsed-players', icon: 'person', name: 'Lapsed players', area: 'Social', when: '1st and 15th, 10:41',
    does: 'Finds social players who stopped coming and writes we-miss-you messages.', gives: 'Message drafts' },
  { id: 'money-chaser', icon: 'wallet', name: 'Money chaser', area: 'Money', when: '28th of the month, 9:42',
    does: 'Lists money still owed to the club and writes friendly reminders.', gives: 'Reminder drafts' },
  { id: 'growth-report', icon: 'chart', name: 'Monthly growth report', area: 'Money', when: '1st of the month, 8:34',
    does: 'Profit against the 20,000 goal, players, costs and 3 focus points.', gives: 'A report in Drive' },
];
// Club colour code (from the KPI calendar): social green, women pink, ASA turquoise, youth academy navy,
// goals yellow, ads/marketing blue. [border, background, text]
export const AREA_COLORS = { Social: ['#2f9e5f', '#dcf1e4', '#134a29'], Youth: ['#0d1b5e', '#d6dcf6', '#0d1b5e'], Women: ['#d6408f', '#f9cde2', '#701541'],
  Marketing: ['#3d5afe', '#e8ecff', '#22319a'], Money: ['#dfbd52', '#fcf3d3', '#5c4500'], Admin: ['#8e8e93', '#ececf1', '#3a3a3c'] };
export const AREAS = ['Social', 'Youth', 'Marketing', 'Money', 'Admin'];
