// The club colour code, used across the app, the program management area and the Google Sheet tabs.
// Started on the KPI calendar: social green, women pink, ASA turquoise, youth academy navy,
// goals and money gold, marketing blue, admin grey.
export const C = {
  social:    { main: '#2f9e5f', bg: '#dcf1e4', ink: '#134a29' },
  women:     { main: '#d6408f', bg: '#f9cde2', ink: '#701541' },
  tournament:{ main: '#db2777', bg: '#fce7f3', ink: '#831843' },
  asa:       { main: '#12cdbd', bg: '#cdf4f0', ink: '#07524c' },
  academy:   { main: '#0d1b5e', bg: '#d6dcf6', ink: '#0d1b5e' },
  money:     { main: '#c9a227', bg: '#fcf3d3', ink: '#5c4500' },  // gold (darker than the goal yellow so white icons read on it)
  goal:      { main: '#dfbd52', bg: '#fcf3d3', ink: '#5c4500' },
  marketing: { main: '#3d5afe', bg: '#e8ecff', ink: '#22319a' },
  competition:{ main: '#f6bfd7', bg: '#fef0f6', ink: '#8a2350' },
  admin:     { main: '#8e8e93', bg: '#ececf1', ink: '#3a3a3c' },
};
// Google Sheet tab colour for each tab (by name), so the database matches the app
export function tabColour(title) {
  const t = String(title);
  if (/^(Sessions|Players|Teams|Cancellations|Game Money|Stats |Archive_|Sessions backup)/.test(t)) return C.social.main;
  if (/^Ladies /.test(t)) return C.women.main;
  if (/^(Kids |Youth Interest)/.test(t)) return C.academy.main;
  if (/^School Outreach/.test(t)) return C.asa.main;
  if (/^(Finance|Expenses|Coming Up)/.test(t)) return C.money.main;
  if (/^(Campaigns)/.test(t)) return C.marketing.main;
  if (/^(Competitions)/.test(t)) return C.competition.main;
  if (/^(Weekly Plan|Plan Changes|Calendar Events)/.test(t)) return C.goal.main;
  return C.admin.main;  // Config, logins, logs, To Do, agents, team, material, links, Start here
}
