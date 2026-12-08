import { useState } from 'react';
import type { SocialChannel } from '../../lib/postLinks';
import { supabase } from '../../lib/supabase';

// The form explicitly uses Korean wall time regardless of the operator's device timezone.
function koreanInputTime(instant: number) {
  return new Date(instant + 9 * 3600_000).toISOString().slice(0, 16);
}

function relativeTime(instant: number, asOf: string, en: boolean) {
  const seconds = Math.max(0, Math.floor((Date.parse(asOf) - instant) / 1000));
  if (seconds < 60) return en ? 'just now' : '방금 전';
  const periods = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']] as const;
  const [unitSeconds, unit] = periods.find(([duration]) => seconds >= duration)!;
  return new Intl.RelativeTimeFormat(en ? 'en' : 'ko').format(-Math.floor(seconds / unitSeconds), unit);
}

export default function PostPublication({ channel, postKey, publishedAt, asOf, en, onSaved }: {
  channel: SocialChannel; postKey: string; publishedAt: string | null; asOf: string; en: boolean; onSaved: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const instant = publishedAt ? Date.parse(publishedAt) : NaN;
  const known = Number.isFinite(instant);
  const label = en ? 'Publication time (KST)' : '게시 시각 (한국시간)';

  async function save() {
    const time = Date.parse(input + ':00+09:00');
    if (!Number.isFinite(time) || time > Date.now()) {
      setError(en ? 'Enter a past publication time.' : '이미 게시된 시각을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { error: saveError } = await supabase.rpc('admin_set_post_publication', {
        p_channel: channel, p_key: postKey, p_published_at: new Date(time).toISOString(),
      });
      if (saveError) throw saveError;
      setEditing(false);
      onSaved();
    } catch {
      setError(en ? 'Could not save the publication time. Try again.' : '게시 시각을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally { setBusy(false); }
  }

  return <span className="inline-flex flex-wrap items-baseline gap-x-2 text-xs font-normal text-on-surface-variant">
    {known && publishedAt ? <time dateTime={publishedAt}>
      {new Date(instant).toLocaleString(en ? 'en-GB' : 'ko-KR', { timeZone:'Asia/Seoul', year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })}
      {' · '}{relativeTime(instant, asOf, en)}
    </time> : <span>{en ? 'Publication date unknown' : '게시일 미등록'}</span>}
    {!editing && <button type="button" className="text-primary underline" onClick={() => {
      setInput(known ? koreanInputTime(instant) : ''); setError(''); setEditing(true);
    }}>{known ? (en ? 'Edit date' : '날짜 수정') : (en ? 'Add date' : '날짜 입력')}</button>}
    {editing && <span className="inline-flex flex-wrap items-center gap-2">
      <label>{label} <input type="datetime-local" className="rounded border p-1" value={input}
        onChange={e=>setInput(e.target.value)} max={koreanInputTime(Date.now())} disabled={busy}/></label>
      <button type="button" onClick={save} disabled={busy || !input} className="text-primary underline">{en ? 'Save' : '저장'}</button>
      <button type="button" disabled={busy} onClick={()=>setEditing(false)}>{en ? 'Cancel' : '취소'}</button>
      {error && <span role="alert" className="text-error">{error}</span>}
    </span>}
  </span>;
}
