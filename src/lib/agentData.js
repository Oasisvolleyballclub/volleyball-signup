// Tasks Keri gives the agents, and a short note each agent leaves when it runs.
import { ensureTabs, rng, SHEET, uaeNow } from '@/lib/sheets';
import { genId } from '@/lib/kidsData';

export const TASKS = { title: 'Agent Tasks', head: ['ID', 'Created (UAE)', 'Agent', 'Task', 'From', 'Status (Open / Done / Cancelled)', 'Reply', 'Done (UAE)'] };
export const RUNS = { title: 'Agent Runs', head: ['Time (UAE)', 'Agent', 'Summary'] };

export async function readAgentData(s) {
  await ensureTabs(s, [TASKS, RUNS]);
  const r = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges: [rng(TASKS.title, 'A2:H'), rng(RUNS.title, 'A2:C')] });
  const [t, u] = r.data.valueRanges.map(v => v.values || []);
  const tasks = t.map((x, i) => ({ row: i + 2, id: x[0] || '', created: x[1] || '', agent: x[2] || '', task: x[3] || '', from: x[4] || '',
    status: x[5] || 'Open', reply: x[6] || '', done: x[7] || '' })).filter(x => x.id);
  const runs = u.map(x => ({ time: x[0] || '', agent: x[1] || '', summary: x[2] || '' })).filter(x => x.agent);
  return { tasks, runs };
}

export async function addTask(s, agent, task, from) {
  await ensureTabs(s, [TASKS]);
  const rec = { id: genId(), created: uaeNow(), agent, task, from, status: 'Open', reply: '', done: '' };
  await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(TASKS.title, 'A:H'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[rec.id, rec.created, agent, task, from, 'Open', '', '']] } });
  return rec;
}

export async function setTask(s, row, status, reply) {
  await s.spreadsheets.values.update({ spreadsheetId: SHEET, range: rng(TASKS.title, `F${row}:H${row}`), valueInputOption: 'RAW',
    requestBody: { values: [[status, reply ?? '', status === 'Open' ? '' : uaeNow()]] } });
}

export async function addRun(s, agent, summary) {
  await ensureTabs(s, [RUNS]);
  await s.spreadsheets.values.append({ spreadsheetId: SHEET, range: rng(RUNS.title, 'A:C'), valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[uaeNow(), agent, summary]] } });
}
