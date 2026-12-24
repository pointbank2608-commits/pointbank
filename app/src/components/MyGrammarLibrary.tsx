import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { listMyGrammar, saveMyGrammar, type GrammarPreset, type SavedGrammar } from '../lib/myGrammar';
import {FocusBoard} from './grammar/focus/FocusBoard';
import {FocusEditor} from './grammar/focus/FocusPicker';
import {ChooseFocus} from './grammar/focus/ChooseFocus';
import {resolveFocus,focusPreset} from './grammar/focus/resolve';
import type {FocusPlan} from './grammar/focus/catalog';
import AccessibleDialog from './AccessibleDialog';
import { AiGrammarCreateButton } from './AiGrammarCreator';

export default function MyGrammarLibrary({ onPick, query = '' }: { onPick?: (block: GrammarPreset) => void; query?: string }) {
  const { academy, profile } = useAuth();
  const { t } = useTranslation();
  const [refresh, setRefresh] = useState(0);
  const scope = academy?.id + '/' + profile?.id;
  const [saved, setSaved] = useState('');
  const [rows, setRows] = useState<SavedGrammar[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [choosing,setChoosing]=useState(false);
  const [opened,setOpened]=useState<{plan:FocusPlan;edit:boolean;previous?:SavedGrammar}|null>(null);
  const [saving,setSaving]=useState(false);
  const [failure,setFailure]=useState(false);
  async function store(plan:FocusPlan){
    if(!academy||!profile||saving)return;
    setSaving(true);setFailure(false);
    try{
      await saveMyGrammar(academy.id,profile.id,focusPreset(plan,opened?.previous?.block),opened?.previous);
      setOpened(null);setSaved(scope);setRefresh(n=>n+1);
    }catch{setFailure(true);setOpened(current=>current&&({...current,plan,edit:true}))}
    finally{setSaving(false)}
  }
  useEffect(() => {
    let active = true;
    setRows([]);
    setStatus('loading');
    if (!academy || !profile) { setStatus('error'); return; }
    listMyGrammar(academy.id, profile.id).then(list => {
      if (active) { setRows(list); setStatus('ready'); }
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [academy?.id, profile?.id, refresh]);
  const [libraryQuery, setLibraryQuery] = useState('');
  const search = (onPick ? query : libraryQuery).trim().toLowerCase().split(/\s+/);
  const visible = rows.filter(({ block }) => {
    const point = resolveFocus(block);
    const text = [point?.title, block.content.name, block.content.pattern, block.content.explain,
      ...(block.content.usage ?? []), ...block.content.examples].join(' ').toLowerCase();
    return search.every(term => text.includes(term));
  });
  return <section className="space-y-3">
    {!onPick && <div className="flex flex-wrap items-end gap-2">
      <button type="button" className="rounded-lg border border-primary px-4 py-2 font-bold text-primary" onClick={()=>setChoosing(true)}>{t('myGrammar.create')}</button>
      <AiGrammarCreateButton onSaved={() => { setLibraryQuery(''); setSaved(scope); setRefresh(n => n + 1); }} />
    </div>}
    {!onPick && <input type="search" className="w-full rounded-lg border p-2" value={libraryQuery}
      aria-label={t('grammar.searchPlaceholder')} placeholder={t('grammar.searchPlaceholder')}
      onChange={e => setLibraryQuery(e.target.value)} />}
    {saved === scope && <p role="status">{t('myGrammar.saved')}</p>}
    {status === 'loading' && <p role="status">{t('common.loading')}</p>}
    {status === 'error' && <p role="alert">{t('myGrammar.loadFailed')} <button type="button" className="text-primary underline" onClick={() => setRefresh(n => n+1)}>{t('guide.retry')}</button></p>}
    {status === 'ready' && !visible.length && <p>{t(search[0] ? 'grammar.noResults' : 'myGrammar.empty')}</p>}
    <div className="grid gap-2 sm:grid-cols-2">{visible.map(row => <div key={row.id} className="grid gap-1"><button type="button"
      className="rounded-xl border border-outline-variant bg-white p-3 text-left hover:border-primary"
      onClick={() => {
        const plan=resolveFocus(row.block);
        if(onPick && profile && academy && plan){
          onPick({ ...structuredClone(focusPreset(plan,row.block)), librarySource:{id:row.id,revision:row.revision,owner:profile.id,academy:academy.id} });
          return;
        }
        if(plan){setFailure(false);setOpened({plan,edit:false,previous:row})}
      }}>
      <strong className="block">{row.block.content.name}</strong><span className="text-sm">{row.block.content.pattern.replaceAll('**','')}</span>
    </button></div>)}</div>
    {choosing&&<AccessibleDialog label="문법 선택" onClose={()=>setChoosing(false)}>
      <div className="space-y-3 p-4">
        <button type="button" onClick={()=>setChoosing(false)}>취소</button>
        <ChooseFocus onChoose={plan=>{setChoosing(false);setFailure(false);setOpened({plan,edit:true})}}/>
      </div>
    </AccessibleDialog>}
    {opened&&<AccessibleDialog className="grammar-library-preview" label={t('myGrammar.preview')} onClose={()=>{if(!saving)setOpened(null)}}>
      <fieldset disabled={saving} className="min-w-0 space-y-3 p-4">
        {failure&&<p role="alert">{t('myGrammar.saveFailed')}</p>}
        {opened.edit?<FocusEditor academyId={academy?.id} key={String(failure)+String(saving)} start plan={opened.plan} onSave={store} saveLabel={t('myGrammar.save')} onCancel={()=>setOpened(null)}/>:<>
          <header className="workshop-edit-toolbar">
            <strong>{opened.plan.title}</strong>
            <button type="button" onClick={()=>setOpened(null)}>{t('common.cancel')}</button>
            <button type="button" className="workshop-save" onClick={()=>setOpened({...opened,edit:true})}>{t('myGrammar.startEditing')}</button>
          </header>
          <FocusBoard plan={opened.plan}/>
        </>}
      </fieldset>
    </AccessibleDialog>}
  </section>;
}
