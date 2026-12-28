'use client';
// "Upload group photo" card on the game night screen.
import { useState, useEffect, useRef } from 'react';

// Shrink the photo on the phone before sending (max 1600 px, JPEG).
function shrink(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('Could not read photo'))), 'image/jpeg', 0.88);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Could not read photo'));
    img.src = URL.createObjectURL(file);
  });
}

export default function GroupPhoto({ date }) {
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const pick = useRef(null);

  useEffect(() => {
    if (!date) return;
    fetch(`/api/photo?date=${date}`).then(r => r.json()).then(d => setPhotos(d.photos || [])).catch(() => {});
  }, [date]);

  const upload = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true); setMsg('');
    try {
      const fd = new FormData();
      fd.append('date', date);
      fd.append('photo', await shrink(file), 'group.jpg');
      const r = await fetch('/api/photo', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Upload failed');
      setPhotos(d.photos || []);
      setMsg('Uploaded. It goes on the Instagram story tonight.');
    } catch (err) { setMsg(err.message); }
    setBusy(false);
  };

  const last = photos[photos.length - 1];
  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Group photo</div>
      <div style={{ fontSize: 14, color: '#6e6e73', marginBottom: 12 }}>
        Take one group photo at the end of the game. It goes on the club's Instagram story automatically.
      </div>
      {last && (
        <img src={last.url} alt="Group photo for tonight's story"
          style={{ width: '100%', borderRadius: 10, marginBottom: 10, display: 'block' }} />
      )}
      <input ref={pick} type="file" accept="image/*" onChange={upload} style={{ display: 'none' }} />
      <button className="btn-outline" style={{ width: '100%' }} disabled={busy} onClick={() => pick.current?.click()}>
        {busy ? 'Uploading…' : last ? 'Change photo' : 'Upload group photo'}
      </button>
      {msg && <div style={{ fontSize: 13, color: '#6e6e73', marginTop: 8 }}>{msg}</div>}
    </div>
  );
}
