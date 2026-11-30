import { useState } from 'react';
import { extractYoutubeId } from '../../../lib/youtube';
import type { Material } from '../../../lib/homework/materialPlan';

export function YoutubeHomeworkVideo({ url, name, number, en, onSave, onRemove }: {
  url: string; name: string; number: number; en: boolean; onSave: (url: string) => void; onRemove: () => void;
}) {
  const [editing,setEditing] = useState(false);
  const [address,setAddress] = useState(url);
  const [invalid,setInvalid] = useState(false);
  function save() {
    const id = extractYoutubeId(address.trim());
    if (!id) { setInvalid(true); return; }
    setEditing(false);
    onSave('https://www.youtube.com/watch?v=' + id);
  }
  return <li>
    <div className="hw-youtube-actions">
      <a href={url} target="_blank" rel="noreferrer">{en ? 'Check video' : '영상 확인'} {number}</a>
      {!editing && <>
        <button type="button" aria-label={en ? `Edit video ${number}` : `${number}번 영상 수정`}
          onClick={()=>{ setAddress(url); setInvalid(false); setEditing(true); }}>{en ? 'Edit' : '수정'}</button>
        <button type="button" aria-label={en ? `Remove video ${number}` : `${number}번 영상 삭제`} onClick={onRemove}>{en ? 'Remove' : '삭제'}</button>
      </>}
    </div>
    {editing && <div className="hw-youtube-actions">
      <input aria-label={en ? `URL for video ${number}` : `${number}번 영상 주소`} autoFocus value={address} maxLength={2000}
        onChange={event=>{setAddress(event.target.value);setInvalid(false);}}
        onKeyDown={event=>{ if(event.key==='Enter'){ event.preventDefault(); save(); } else if(event.key==='Escape'){event.stopPropagation();setEditing(false);} }}/>
      <button type="button" onClick={save}>{en ? 'Save' : '저장'}</button>
      <button type="button" onClick={()=>setEditing(false)}>{en ? 'Cancel' : '취소'}</button>
      {invalid && <p role="alert">{en ? 'Enter a YouTube video URL.' : '유튜브 영상 주소를 입력해 주세요.'}</p>}
    </div>}
    <iframe title={name+' '+number} src={'https://www.youtube-nocookie.com/embed/'+extractYoutubeId(url)} loading="lazy" allowFullScreen/>
  </li>;
}

export default function YoutubeHomeworkSource({ en, onAdd }: { en: boolean; onAdd: (material: Material) => void }) {
  const [addresses, setAddresses] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const l = (ko: string, english: string) => en ? english : ko;
  function add() {
    const urls = addresses.split(/\r?\n/).map(url => url.trim()).filter(Boolean);
    const ids = urls.map(extractYoutubeId);
    if (!urls.length || ids.some(id => !id)) {
      setError(l('한 줄에 유튜브 영상 주소를 하나씩 입력해 주세요.', 'Enter one YouTube video URL per line.')); return;
    }
    if (urls.length > 20) {
      setError(l('한 번에 영상 20개까지 추가할 수 있어요.', 'Add up to 20 videos at a time.')); return;
    }
    onAdd({ id: `youtube:${crypto.randomUUID()}`, kind: 'scene', name: title.trim() || l('유튜브 영상 시청', 'Watch YouTube videos'), cards: [],
      youtubeVideos: ids.map(id => `https://www.youtube.com/watch?v=${id}`) });
    setError(''); setAddresses(''); setTitle('');
  }
  return <section className="hw-youtube-source" aria-label={l('유튜브 영상으로 숙제 내기', 'Assign a YouTube video')}>
    <h2>{l('유튜브 영상으로 숙제 내기', 'Assign a YouTube video')}</h2>
    <p>{l('주소를 한 줄에 하나씩 넣어 주세요. 첫 영상을 시작하면 입력한 순서대로 이어 재생해요. 모두 보면 숙제 완료 도장이 찍혀요.', 'Enter one URL per line. After starting the first video, videos play in order. Finish all videos to earn a homework stamp.')}</p>
    <label>{l('유튜브 영상 주소', 'YouTube video URLs')}<textarea rows={3} maxLength={10000} value={addresses} onChange={e => setAddresses(e.target.value)} placeholder={'https://www.youtube.com/watch?v=…\nhttps://youtu.be/…'} /></label>
    <label>{l('숙제 자료 이름 (선택)', 'Material name (optional)')}<input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <button type="button" className="hw-forward" onClick={add}>{l('숙제 자료에 추가', 'Add to homework materials')}</button>
  </section>;
}
