import WordEntry from './WordEntry';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { starterCards } from '../lib/quickActivity';
import type { WordList } from '../lib/types';
import Icon from './DiscoveryIcon';

interface Props {
  lists: WordList[];
  draft: typeof starterCards;
  onWords:(cards:typeof starterCards)=>void;
  sampleName: string;
  sample?: typeof starterCards;
  selectedId?: string;
  loading: boolean;
  onSelect: (id: string) => void;
}

export default function HomeListPicker({ lists, draft, onWords, sample = starterCards, sampleName, selectedId, loading, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const en = i18n.resolvedLanguage?.startsWith('en');
  const title = en ? 'Change list' : '단어장 변경';
  const search = en ? 'Search by list name, word or meaning' : '단어장 이름, 단어 또는 뜻으로 검색';
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing,setEditing] = useState(false);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const date = new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { dateStyle: 'short', timeStyle: 'short' });
    return [
      ...(draft.length?[{id:'temporary',name:en?'My words (temporary)':'내 단어 (임시 보관)',items:draft,detail:''}]:[]),
      { id: 'sample', name: sampleName, items: sample, detail: '' },
      ...lists.filter(list => list.items.length).map(list => {
        const updated = Date.parse(list.updated_at);
        const detail = [list.group_name, Number.isFinite(updated) && date.format(updated)].filter(Boolean).join(' · ');
        return { id: list.id, name: list.name, items: list.items, detail };
      }),
    ];
  }, [draft, lists, sample, sampleName, en]);

  const matches = (text: string) => text.toLowerCase().includes(term);
  const results = rows.flatMap(row => {
    const { items } = row;
    const match = term ? items.find(item => matches(item.word) || matches(item.meaning || '')) : undefined;
    if (term && !match && !matches(row.name) && !matches(row.detail)) return [];
    // A match beyond the first four entries must also be visible in the preview.
    const preview = items.slice(0, 4).map(item => item.word);
    if (match && !preview.includes(match.word)) preview[3] = match.word;
    return [{ ...row, preview: preview.join(' · ') }];
  });

  return <>
    <button type="button" className="change" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Icon name="swap" size={17} />{title}
    </button>
    <dialog ref={dialog} className="home-list-picker" aria-label={title} onClose={() => {setQuery('');setEditing(false);}}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label={en ? 'Close' : '닫기'} onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </header>
      {editing ? <div className="word-composer"><WordEntry paired={false} label={en?'Use these words':'이 단어로 적용'} onCancel={()=>setEditing(false)}
        onApply={cards=>{onWords(cards); dialog.current?.close();}}/></div> : <>
      <div className="quick-word-choices"><button type="button" onClick={()=>setEditing(true)}>{en?'Type or paste from Excel':'직접 입력 · 엑셀 붙여넣기'}</button></div>
      <label className="hub-search">
        <input type="search" aria-label={search} placeholder={search} value={query} onChange={e => setQuery(e.target.value)} />
        <Icon name="search" />
      </label>
      <div className="home-list-options" key={term}>
        {results.map(row => <button type="button" key={row.id} aria-pressed={row.id === selectedId}
          onClick={() => { onSelect(row.id); dialog.current?.close(); }}>
          <span className="home-list-title"><strong>{row.name}</strong><small>{t('quick.items', { count: row.items.length })}</small>
            {row.id === selectedId && <b>{en ? 'Selected' : '선택 중'}</b>}
          </span>
          <span className="home-list-preview">{row.preview}</span>
          {row.detail && <small>{row.detail}</small>}
        </button>)}
        {loading ? <p role="status">{t('common.loading')}</p> : results.length === 0 &&
          <p role="status">{en ? 'No matching lists.' : '검색 결과가 없어요.'}</p>}
      </div>
      <Link to="/wordlists" state={{createMaterialKind:'word'}}>＋ {en?'Create a saved word list':'새 단어장 만들기'}</Link></>}
    </dialog>
  </>;
}
