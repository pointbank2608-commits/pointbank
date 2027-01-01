import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { createWordList } from '../lib/api';
import { historyKey } from '../lib/gameDiscovery';
import { selectMaterial } from '../lib/teacherWords';
import type { QuickActivitySource } from '../lib/quickActivity';
import type { WordList } from '../lib/types';
import './word-actions.css';

export default function WordActions({source, onSaved, onEdit}: {
  source:QuickActivitySource; onSaved?:(list:WordList)=>void; onEdit?:()=>void;
}) {
  const en = useTranslation().i18n.language.startsWith('en');
  const {session, academy, hasFullAccess} = useAuth();
  const owner = session?.user.id;
  const [editing,setEditing] = useState(false);
  const [name,setName] = useState('');
  const [busy,setBusy] = useState(false);
  const [saved,setSaved] = useState('');
  const [error,setError] = useState(false);
  const submitting = useRef(false);
  if (!owner || !academy || source.kind !== 'word' || !source.cards.length) return null;
  const temporary = (source.id === 'temporary' || source.id === 'composition') && !source.cards.every(card=>card.id.startsWith('sample-'));
  const sheet = source.cards.every(card=>card.meaning?.trim());
  if (!hasFullAccess && !onEdit && !temporary) return null;
  return <div className="word-actions">
    {onEdit && <button type="button" onClick={onEdit}>{en ? 'Use my words' : '내 단어 넣기'}</button>}
    {temporary && !saved && !editing && <button type="button" onClick={()=>setEditing(true)}>{en ? 'Save word list' : '단어장에 저장'}</button>}
    {hasFullAccess && !editing && <Link to="/materials/worksheet" state={{ materialsOwnerId:owner, materialsAcademyId:academy.id,
      materialsWords:source.cards, materialsKind:source.kind, materialsSourceName:saved || source.name, materialsTab:sheet?'writtenTest':'list' }}>
      {en ? 'Make worksheet' : '워크시트 만들기'}</Link>}
    {editing && <form onSubmit={async e=>{
      e.preventDefault();
      if (submitting.current || !name.trim()) return;
      submitting.current=true;
      setBusy(true);
      setError(false);
      try {
        const list = await createWordList({academyId:academy.id,teacherId:owner,classId:null,name:name.trim(),kind:'word',
          items:source.cards.map(c=>({id:crypto.randomUUID(),word:c.word,meaning:c.meaning,image_url:c.imageUrl,
            category:c.category??null,partOfSpeech:c.partOfSpeech,patternMarked:c.patternMarked}))});
        selectMaterial(historyKey(owner,academy.id),list.id);
        setSaved(list.name);
        setEditing(false);
        onSaved?.(list);
      } catch { setError(true); }
      finally { submitting.current=false; setBusy(false); }
    }}>
      <label>{en ? 'New word list name' : '새 단어장 이름'}<input autoFocus required maxLength={100} value={name} onChange={e=>setName(e.target.value)} /></label>
      <small>{en ? 'Saved to shared academy materials.' : '수업 공간의 공용 자료로 저장돼요.'}</small>
      <button disabled={busy || !name.trim()} type="submit">{en ? 'Save' : '저장'}</button>
      <button disabled={busy} type="button" onClick={()=>setEditing(false)}>{en ? 'Cancel' : '취소'}</button>
      {error && <p role="alert">{en ? 'Could not save. Try again.' : '저장하지 못했어요. 다시 시도해 주세요.'}</p>}
    </form>}
    {saved && <p role="status">{saved} · {en?'Saved':'저장 완료'}</p>}
  </div>;
}
