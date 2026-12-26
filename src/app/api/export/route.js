import ExcelJS from 'exceljs';
import { getSheets, logActivity, SHEET, sheetTitles, rng } from '@/lib/sheets';
import { getMe, can } from '@/lib/auth';
import { computeTraining, isoToday, SEASON_END } from '@/lib/training';
import { readAll } from '@/lib/trainingData';
import { buildGames, summarise, SEASON_START } from '@/lib/money';
import { readKids } from '@/lib/kidsData';
import { kidsMoney } from '@/lib/kids';

export const dynamic = 'force-dynamic';

// Tabs that never leave the app: logins (password hashes) and app settings
const PRIVATE = new Set(['Admin Users', 'Config']);

// "Export all data": one Excel file with a money summary first, then every tab of the club's sheet.
export async function GET(req) {
  const s = getSheets();
  const me = await getMe(s, req);
  if (!can(me, 'growth')) return new Response('Please log in', { status: 401 });
  const today = isoToday();

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Oasis Volleyball Club app';
  const bold = row => { row.font = { bold: true }; };

  // 1. Money summary, month by month this season
  try {
    const [data, kidsData] = await Promise.all([readAll(s, { money: true }), readKids(s).catch(() => null)]);
    const t = computeTraining(data, today);
    const sum = summarise({
      games: buildGames(data.signups, data.gameMoney, today), expenses: data.expenses,
      training: { payments: data.payments.map(p => ({ date: p.date, amount: Number(p.amount) || 0 })), sessions: t.sessions.filter(x => x.held).map(x => ({ date: x.date, cost: x.cost })), owed: t.totals.owed, credits: t.totals.credits, prepaidSessionsLeft: t.totals.prepaidSessionsLeft },
      kids: kidsData ? kidsMoney(kidsData, today) : { payments: [], sessions: [], owed: 0 },
      from: SEASON_START, to: SEASON_END, today,
    });
    const ws = wb.addWorksheet('Money summary');
    ws.addRow([`Oasis Volleyball Club · money this season (from ${SEASON_START}) · exported ${today}`]).font = { bold: true, size: 13 };
    ws.addRow([]);
    bold(ws.addRow(['Month', 'Social games in', 'Social games out', 'Ladies training in', 'Ladies training out', 'Kids in', 'Kids out', 'Other costs', 'Money in', 'Money out', 'Profit']));
    for (const r of sum.months) ws.addRow([r.month, r.socialIn, r.socialOut, r.trainIn, r.trainOut, r.kidsIn || 0, r.kidsOut || 0, r.otherOut, r.in, r.out, r.net]);
    bold(ws.addRow(['Season total', sum.social.in, sum.social.out, sum.train.in, sum.train.out, sum.kids.in, sum.kids.out, sum.other.out, sum.moneyIn, sum.moneyOut, sum.net]));
    ws.addRow([]);
    ws.addRow(['Owed to the club (kids fees)', sum.owedKids]);
    ws.addRow(['Owed to the club (ladies training)', sum.owedTraining]);
    ws.addRow(['Unpaid social games', sum.unpaidSocial]);
    ws.columns.forEach((c, i) => { c.width = i === 0 ? 34 : 16; });
  } catch (e) { wb.addWorksheet('Money summary').addRow(['Could not build the summary: ' + e.message]); }

  // 2. Every tab of the sheet, as it is
  const titles = [...(await sheetTitles(s, true))].filter(t => !PRIVATE.has(t));
  const res = await s.spreadsheets.values.batchGet({ spreadsheetId: SHEET, ranges: titles.map(t => rng(t, 'A1:AZ')), valueRenderOption: 'FORMATTED_VALUE' });
  titles.forEach((t, i) => {
    const ws = wb.addWorksheet(t.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    const rows = res.data.valueRanges[i].values || [];
    rows.forEach((r, j) => { const row = ws.addRow(r); if (j === 0) bold(row); });
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.columns.forEach(c => { c.width = 18; });
  });

  await logActivity(s, me, 'Exported all data', `${titles.length} tabs`);
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="OVC-data-${today}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
