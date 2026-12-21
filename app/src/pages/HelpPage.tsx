import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { useNotices } from '../components/NoticeCenter';
import { AdminAiReplyDraft } from '../components/admin/AdminAi';
import { FAQ, FAQ_CATEGORIES, type FaqCategory, type FaqItem } from '../data/faq';
import { suggestFaq } from '../lib/ticketMatch';
import {
  createTicket,
  fetchFaqEntries,
  fetchMyLessonNames,
  fetchMyTickets,
  fetchTicketMessages,
  markTicketSeen,
  sendTicketMessage,
  setTicketStatus,
  supportAttachmentUrl,
  TICKET_CATEGORIES,
  uploadSupportAttachment,
  type SupportMessage,
  type SupportTicket,
  type TicketCategory,
} from '../lib/support';

/**
 * 도움말·문의(/help, 2026-09-27) — 자주 묻는 질문을 먼저(검색) → 안 풀리면 문의하기 → 내 문의(답변 대화).
 * 문의에는 보던 페이지·브라우저가 자동으로 붙어 오류를 다시 확인하기 쉽다. 캡처는 비공개로 저장.
 */
export default function HelpPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'ko';
  const [params, setParams] = useSearchParams();
  const openTicketId = params.get('ticket');
  const notices = useNotices();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<FaqCategory | null>(null);
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchMyTickets()
      .then(list => { if (active) setTickets(list); })
      .catch(() => { if (active) setTickets([]); });
    return () => { active = false; };
  }, [openTicketId]);

  const q = query.trim().toLowerCase();
  const [extraFaq, setExtraFaq] = useState<FaqItem[]>([]);
  useEffect(() => {
    void fetchFaqEntries().then((list) =>
      setExtraFaq(
        list.map((r) => ({
          id: `db-${r.id}`,
          category: (FAQ_CATEGORIES.includes(r.category as FaqCategory) ? r.category : 'start') as FaqCategory,
          q: { ko: r.q_ko, en: r.q_en ?? r.q_ko },
          a: { ko: r.a_ko, en: r.a_en ?? r.a_ko },
          link: r.link ?? undefined,
        })),
      ),
    );
  }, []);
  const allFaq = useMemo(() => [...extraFaq, ...FAQ], [extraFaq]);

  const faqs = useMemo(
    () => allFaq.filter((f) => (!cat || f.category === cat) && (!q || f.q[lang].toLowerCase().includes(q) || f.a[lang].toLowerCase().includes(q))),
    [allFaq, cat, q, lang],
  );

  const current = tickets?.find((tk) => tk.id === openTicketId) ?? null;
  if (openTicketId && current) {
    return (
      <TicketThread
        key={current.id}
        ticket={current}
        onBack={() => {
          setParams({});
          notices?.refresh();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-headline-lg-mobile md:font-headline-lg text-headline-lg-mobile md:text-headline-lg text-deep-navy">{t('help.title')}</h1>
        <p className="font-body-md text-body-md text-on-surface-variant">{t('help.subtitle')}</p>
      </div>

      {/* 자주 묻는 질문 */}
      <section className="space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
        <div className="relative">
          <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('help.searchPlaceholder')}
            className="w-full rounded-xl border border-outline-variant bg-surface-container-low py-3 pl-10 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setCat(null)} className={chip(!cat)}>
            {t('help.catAll')}
          </button>
          {FAQ_CATEGORIES.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} className={chip(cat === c)}>
              {t(`help.cat_${c}`)}
            </button>
          ))}
        </div>
        <div className="divide-y divide-outline-variant/30">
          {faqs.length === 0 && <p className="py-4 text-center font-body-md text-body-md text-on-surface-variant">{t('help.noFaq')}</p>}
          {faqs.map((f) => {
            const open = openFaq === f.id;
            return (
              <div key={f.id}>
                <button type="button" onClick={() => setOpenFaq(open ? null : f.id)} className="flex w-full items-center gap-2 py-3 text-left">
                  <span className="material-symbols-outlined text-[20px] text-primary">help</span>
                  <span className="min-w-0 flex-1 font-label-md text-label-md text-on-surface">{f.q[lang]}</span>
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">{open ? 'expand_less' : 'expand_more'}</span>
                </button>
                {open && (
                  <div className="space-y-2 pb-4 pl-7">
                    <p className="whitespace-pre-wrap font-body-md text-body-md text-on-surface-variant">{f.a[lang]}</p>
                    {f.link && (
                      <Link to={f.link} className="inline-flex items-center gap-1 font-label-md text-label-md text-primary hover:underline">
                        {t('help.goThere')}
                        <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 문의 */}
      <section className="space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="material-symbols-outlined text-[22px] text-primary">support_agent</span>
          <h2 className="flex-1 font-title-md text-title-md text-deep-navy">{t('help.contactTitle')}</h2>
          {!writing && (
            <button type="button" onClick={() => setWriting(true)} className="rounded-full bg-primary px-4 py-2 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container">
              {t('help.newTicket')}
            </button>
          )}
        </div>
        <p className="font-caption text-caption text-on-surface-variant">{t('help.contactHint')}</p>
        {writing && (
          <TicketForm
            faqs={allFaq}
            onDone={(tk) => {
              setWriting(false);
              if (tk) {
                setParams({ ticket: tk.id });
              }
            }}
          />
        )}
        <div className="space-y-2">
          <div className="font-label-md text-label-md text-on-surface-variant">{t('help.myTickets')}</div>
          {tickets === null && <p className="text-on-surface-variant">{t('common.loading')}</p>}
          {tickets?.length === 0 && <p className="font-caption text-caption text-on-surface-variant">{t('help.noTickets')}</p>}
          {tickets?.map((tk) => (
            <button
              key={tk.id}
              type="button"
              onClick={() => setParams({ ticket: tk.id })}
              className="flex w-full items-center gap-3 rounded-xl border border-outline-variant/40 px-4 py-3 text-left hover:border-primary"
            >
              <StatusPill status={tk.status} conversation={tk.admin_started} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-label-md text-label-md text-on-surface">{tk.subject}</span>
                <span className="block font-caption text-caption text-on-surface-variant">
                  {tk.admin_started ? t('help.teamConversation') : t(`help.category_${tk.category}`)} · {new Date(tk.updated_at).toLocaleString()}
                </span>
              </span>
              {tk.user_unread && <span className="h-2.5 w-2.5 rounded-full bg-error" />}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

const chip = (on: boolean) =>
  `rounded-full px-3 py-1.5 font-label-md text-label-md transition-colors ${on ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'}`;

export function StatusPill({ status, conversation }: { status: SupportTicket['status']; conversation?: boolean }) {
  const { t } = useTranslation();
  const cls = status === 'answered' ? 'bg-secondary-container text-on-secondary-container' : status === 'closed' ? 'bg-surface-container text-on-surface-variant' : 'bg-warm-yellow/40 text-on-surface';
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 font-caption text-caption font-bold ${cls}`}>{conversation && status === 'answered' ? t('help.teamMessage') : t(`help.status_${status}`)}</span>;
}

function TicketForm({ onDone, faqs }: { onDone: (tk: SupportTicket | null) => void; faqs: FaqItem[] }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'ko';
  const [category, setCategory] = useState<TicketCategory>('howto');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lessons, setLessons] = useState<Array<{ id: string; name: string }>>([]);
  const [lessonId, setLessonId] = useState('');
  useEffect(() => {
    void fetchMyLessonNames().then(setLessons);
  }, []);
  const suggestion = useMemo(
    () => (subject.trim().length + body.trim().length < 6 ? null : suggestFaq(`${subject} ${body}`, faqs.map((f) => ({ id: f.id, q: f.q.ko, a: f.a.ko })), 0.35)),
    [subject, body, faqs],
  );
  const suggested = suggestion ? faqs.find((f) => f.id === suggestion.faq.id) ?? null : null;

  async function submit() {
    if (!subject.trim() || !body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const path = file ? await uploadSupportAttachment(file) : null;
      const tk = await createTicket({ category, subject: subject.trim(), body: body.trim(), attachmentPath: path, attachedLessonId: lessonId || null });
      onDone(tk);
    } catch (e) {
      const msg = String((e as { message?: string })?.message ?? e);
      setError(/support_tickets|relation|function/i.test(msg) ? t('help.needSetup') : msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="space-y-3 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4"
      onPaste={(e) => {
        // 캡처(스크린샷)를 바로 붙여넣기
        const img = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
        if (img) setFile(img);
      }}
    >
      <div className="flex flex-wrap gap-1.5">
        {TICKET_CATEGORIES.map((c) => (
          <button key={c} type="button" onClick={() => setCategory(c)} className={chip(category === c)}>
            {t(`help.category_${c}`)}
          </button>
        ))}
      </div>
      <input
        value={subject}
        onChange={(e) => setSubject(e.target.value.slice(0, 120))}
        placeholder={t('help.subjectPlaceholder')}
        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:border-primary"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value.slice(0, 4000))}
        rows={5}
        placeholder={t(category === 'bug' ? 'help.bodyPlaceholderBug' : 'help.bodyPlaceholder')}
        className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:border-primary"
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex cursor-pointer items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 font-label-md text-label-md text-on-surface-variant hover:border-primary">
          <span className="material-symbols-outlined text-[18px]">attach_file</span>
          {file ? file.name.slice(0, 24) : t('help.attach')}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <span className="font-caption text-caption text-on-surface-variant">{t('help.attachHint')}</span>
      </div>
      {suggested && (
        <div className="space-y-1 rounded-lg border border-primary/30 bg-primary-fixed/20 p-3">
          <div className="font-label-md text-label-md font-bold text-deep-navy">{t('help.suggestTitle')}</div>
          <div className="font-body-sm text-body-sm font-bold">{suggested.q[lang]}</div>
          <p className="whitespace-pre-line font-body-sm text-body-sm text-on-surface-variant">{suggested.a[lang]}</p>
          {suggested.link && (
            <Link to={suggested.link} className="font-label-md text-label-md text-primary hover:underline">
              {t('help.suggestGo')}
            </Link>
          )}
        </div>
      )}
      {lessons.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 font-caption text-caption text-on-surface-variant">
          <span className="font-label-md text-label-md">{t('help.attachLesson')}</span>
          <select
            value={lessonId}
            onChange={(ev) => setLessonId(ev.target.value)}
            className="max-w-[260px] rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1 text-sm"
          >
            <option value="">{t('help.attachLessonNone')}</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <span>{t('help.attachLessonHint')}</span>
        </label>
      )}
      {error && <p className="font-caption text-caption text-error">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || !subject.trim() || !body.trim()}
          onClick={() => void submit()}
          className="rounded-full bg-primary px-5 py-2 font-label-md text-label-md text-on-primary shadow-sm disabled:opacity-40"
        >
          {busy ? t('common.loading') : t('help.send')}
        </button>
        <button type="button" onClick={() => onDone(null)} className="rounded-full px-4 py-2 font-label-md text-label-md text-on-surface-variant hover:bg-surface-container">
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

/** 문의 한 건의 대화(선생님·관리자 화면이 같이 쓴다) */
export function TicketThread({ ticket, onBack, side = 'user' }: { ticket: SupportTicket; onBack: () => void; side?: 'user' | 'admin' }) {
  const { t, i18n } = useTranslation();
  const [messages, setMessages] = useState<SupportMessage[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const refreshNotices = useNotices()?.refresh;
  const [reply, setReply] = useState('');
  const [aiRevision, setAiRevision] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(ticket.status);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const latest = messages?.at(-1);

  const load = () =>
    fetchTicketMessages(ticket.id).then(async (list) => {
      setMessages(list);
      const out: Record<string, string> = {};
      for (const m of list) {
        if (m.attachment_path) {
          const u = await supportAttachmentUrl(m.attachment_path);
          if (u) out[m.attachment_path] = u;
        }
      }
      setUrls(out);
    });

  useEffect(() => {
    let active = true;
    void load().then(async () => {
      if (!active) return;
      await markTicketSeen(ticket.id, side);
      if (side === 'user' && active) refreshNotices?.();
    }, () => { if (active) setLoadFailed(true); }).catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket.id, side]);

  async function send() {
    if (!reply.trim()) return;
    setBusy(true);
    setReplyError(null);
    try {
      if (aiRevision) {
        const current = await fetchTicketMessages(ticket.id);
        if (current.at(-1)?.id !== aiRevision) {
          await load();
          setAiRevision(null);
          setReplyError(i18n.language.startsWith('en') ? 'The conversation changed. Review the new message before sending.' : '새 메시지가 있어요. 대화를 확인한 뒤 답변을 다시 검토해 주세요.');
          return;
        }
      }
      await sendTicketMessage(ticket.id, side, reply.trim());
      setReply('');
      setAiRevision(null);
      setStatus(side === 'admin' ? 'answered' : 'open');
      await load();
    } catch {
      setReplyError(i18n.language.startsWith('en') ? 'Could not complete the reply request. Check the conversation before retrying.' : '답변 처리를 완료하지 못했어요. 다시 시도하기 전에 대화를 확인해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    await setTicketStatus(ticket.id, 'closed');
    setStatus('closed');
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 font-label-md text-label-md text-on-surface-variant hover:text-primary">
        <span className="material-symbols-outlined text-[18px]">arrow_back</span>
        {t('help.back')}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={status} conversation={ticket.admin_started || messages?.[0]?.sender==='admin'} />
        <h1 className="min-w-0 flex-1 font-title-md text-title-md font-bold text-deep-navy">{ticket.subject}</h1>
        {status !== 'closed' && (
          <button type="button" onClick={() => void close()} className="rounded-full border border-outline-variant px-3 py-1 font-label-md text-label-md text-on-surface-variant hover:border-primary">
            {side === 'admin' ? t('help.closeAdmin') : t('help.resolved')}
          </button>
        )}
      </div>
      <div className="space-y-3">
        {messages === null && <p className="text-on-surface-variant">{t(loadFailed ? 'help.threadLoadFailed' : 'common.loading')}</p>}
        {messages?.map((m) => {
          const mine = m.sender === side;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 ${mine ? 'bg-primary text-on-primary' : 'bg-surface-container-lowest text-on-surface shadow-sm'}`}>
                <div className="font-caption text-caption opacity-75">
                  {m.sender === 'admin' ? t('help.fromAdmin') : t('help.fromUser')} · {new Date(m.created_at).toLocaleString()}
                </div>
                <p className="whitespace-pre-wrap break-words font-body-md text-body-md">{m.body}</p>
                {m.attachment_path && urls[m.attachment_path] && (
                  <a href={urls[m.attachment_path]} target="_blank" rel="noreferrer">
                    <img src={urls[m.attachment_path]} alt="" className="max-h-64 rounded-lg bg-white" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {status !== 'closed' || side === 'user' ? (
        <div className="space-y-2">
          {side === 'admin' && latest?.sender === 'user' && (
            <AdminAiReplyDraft ticketId={ticket.id} latestUserMessageId={latest.id}
              canApply={!reply.trim() && !busy} onApply={(text) => {
                setReply(text);
                setAiRevision(latest.id);
                setReplyError(null);
              }} />
          )}
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value.slice(0, 4000))}
            rows={3}
            placeholder={side === 'admin' || ticket.admin_started ? t('help.replyPlaceholderAdmin') : t('help.replyPlaceholder')}
            className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:border-primary"
          />
          {replyError && <p role="alert" className="text-sm text-error">{replyError}</p>}
          <button type="button" disabled={busy || !reply.trim()} onClick={() => void send()} className="rounded-full bg-primary px-5 py-2 font-label-md text-label-md text-on-primary disabled:opacity-40">
            {busy ? t('common.loading') : t('help.sendReply')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
