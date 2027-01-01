import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { starterCards } from '../lib/quickActivity';
import type { WordList } from '../lib/types';
import Icon from './DiscoveryIcon';

interface Props {
  lists: WordList[];
  sampleName: string;
  sample?: typeof starterCards;
  selectedId?: string;
  loading: boolean;
  onSelect: (id: string) => void;
}

export default function HomeListPicker({ lists, sample = starterCards, sampleName, selectedId, loading, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const en = i18n.resolvedLanguage?.startsWith('en');
  const title = en ? 'Change list' : '단어장 변경';
  const search = en ? 'Search by list name, word or meaning' : '단어장 이름, 단어 또는 뜻으로 검색';
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const term = query.trim().toLowerCase();
  const rows = useMemo(() => {
    const date = new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { dateStyle: 'short', timeStyle: 'short' });
    return [
      { id: 'sample', name: sampleName, items: sample, detail: '' },
      ...lists.filter(list => list.items.length).map(list => {
        const updated = Date.parse(list.updated_at);
        const detail = [list.group_name, Number.isFinite(updated) && date.format(updated)].filter(Boolean).join(' · ');
        return { id: list.id, name: list.name, items: list.items, detail };
      }),
    ];
  }, [lists, sample, sampleName, en]);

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
    <dialog ref={dialog} className="home-list-picker" aria-label={title} onClose={() => setQuery('')}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label={en ? 'Close' : '닫기'} onClick={() => dialog.current?.close()}><Icon name="close" /></button>
      </header>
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
      <Link to="/wordlists">＋ {t('quick.newList')}</Link>
    </dialog>
  </>;
}
