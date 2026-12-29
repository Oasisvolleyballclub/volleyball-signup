'use client';
// Stamp card on the sign-up form: 15 paid games, the 16th is free.
export default function LoyaltyCard({ card, useFree, setUseFree, usePackGame, setUsePackGame, gamesOnly }) {
  const { stamps = 0, perFree = 15, available = 0, start, pack } = card;
  const started = new Date().toISOString().slice(0, 10) >= start;
  const dots = Array.from({ length: perFree + 1 }, (_, i) => i);
  return (
    <div style={{ background: '#0d1b5e', color: '#fff', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <div style={{ fontWeight: 800, fontSize: 15 }}>Your loyalty card</div>
        <div style={{ fontSize: 13, color: '#9fe9e2' }}>Every 16th game free</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(perFree + 1, 8)}, 1fr)`, gap: 5 }}>
        {dots.map(i => {
          const last = i === perFree, on = available > 0 || i < stamps;
          return (
            <div key={i} style={{
              aspectRatio: '1', borderRadius: '50%', display: 'grid', placeItems: 'center',
              fontSize: last ? 9 : 11, fontWeight: 800,
              background: on ? '#12cdbd' : 'rgba(255,255,255,.12)',
              color: on ? '#0d1b5e' : 'rgba(255,255,255,.55)',
              border: last ? '2px dashed #12cdbd' : 'none',
            }}>{last ? 'FREE' : on ? '✓' : i + 1}</div>
          );
        })}
      </div>
      <div style={{ fontSize: 13, color: '#c9d2f2', marginTop: 10 }}>
        {!started ? 'Starts 1 January: every paid game gets a stamp. Stamps last 6 months.'
          : available > 0 ? 'You earned a free game!'
          : `${stamps} of ${perFree} stamps. ${perFree - stamps} more paid game${perFree - stamps === 1 ? '' : 's'} until a free one.${card.nextExpiry ? ` Stamps last 6 months: your first one expires ${new Date(card.nextExpiry + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.` : ''}`}
      </div>
      {pack && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,.15)', fontSize: 14 }}>
          <b>Game pack:</b> {pack.left} game{pack.left === 1 ? '' : 's'} left, until {new Date(pack.until + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
          {gamesOnly && !(available > 0 && useFree) && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontWeight: 700, cursor: 'pointer' }}>
              <input type="checkbox" checked={usePackGame} onChange={e => setUsePackGame(e.target.checked)} style={{ width: 18, height: 18 }} />
              Pay for this game from my pack
            </label>)}
        </div>
      )}
      {available > 0 && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <input type="checkbox" checked={useFree} onChange={e => setUseFree(e.target.checked)} style={{ width: 18, height: 18 }} />
          Use my free game for this one
        </label>
      )}
    </div>
  );
}
