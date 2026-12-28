'use client';
// "Group photo" card on the game night screen: a link to the Drive folder
// the group photo story agent posts from.
const FOLDER = 'https://drive.google.com/drive/folders/1c7UbQQ-Ou54vzvrx-3Bil3-m8ULjaHEf';

export default function GroupPhoto() {
  return (
    <div className="card" style={{ marginTop: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Group photo</div>
      <div style={{ fontSize: 14, color: '#6e6e73', marginBottom: 12 }}>
        Take one group photo at the end of the game and add it to this folder (tap + then Upload).
        It goes on the club's Instagram story automatically.
      </div>
      <a href={FOLDER} target="_blank" rel="noopener noreferrer" className="btn-outline"
        style={{ width: '100%', display: 'flex', justifyContent: 'center', textDecoration: 'none' }}>
        Open the group photo folder
      </a>
    </div>
  );
}
