import { trialSignupLink, type TrialGame } from '../lib/trialGame';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import PortalLinks from '../components/PortalLinks';
import LanguageToggle from '../components/LanguageToggle';
import GameTrial, { TrialCallout } from '../components/landing/GameTrial';
import LandingDemo from '../components/landing/LandingDemo';
import WorksheetCollage from '../components/landing/WorksheetCollage';
import { GAME_CATALOG } from '../lib/gameCatalog';
import { useTrafficVisit, type LandingEntry } from '../lib/traffic';
import FreeMaterialsDialog from '../components/landing/FreeMaterialsDialog';

/** `**강조**` 표기를 진한 블루 글자로 */
function rich(text: string): ReactNode {
  return text.split('**').map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-extrabold text-[var(--lp-blue)]">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

/** 줄 배열: 데스크톱에서는 줄바꿈, 모바일에서는 자연스럽게 이어 붙인다 */
function Lines({ lines, className = '' }: { lines: string[]; className?: string }) {
  return (
    <>
      {lines.map((l, i) => (
        <span key={i} className={`md:block ${className}`}>
          {rich(l)}
          {i < lines.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  );
}

function CheckCircle({ size = 'md', solid = false }: { size?: 'sm' | 'md'; solid?: boolean }) {
  const box = size === 'md' ? 'h-14 w-14' : 'h-10 w-10';
  const tone = solid ? 'bg-[var(--lp-blue)] text-white' : 'bg-[var(--lp-sky)] text-[var(--lp-blue)]';
  return (
    <span className={`inline-flex ${box} shrink-0 items-center justify-center rounded-full ${tone}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className={size === 'md' ? 'h-7 w-7' : 'h-5 w-5'} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

const iconTones = ['bg-[#e3eeff]', 'bg-[#fff1bd]', 'bg-[#ebe6ff]', 'bg-[#ffe6d6]', 'bg-[#ebe6ff]', 'bg-[#e3eeff]', 'bg-[#fff1bd]', 'bg-[#ffe6d6]'];
const featureIcons = ['i-lesson', 'i-game', 'i-contest', 'i-print', 'i-book', 'i-video', 'i-online', 'i-class'];
export default function LandingPage({entry, game, freeSlug}: {entry?:LandingEntry; game?:'wheel'|'matchup'|'quiz'; freeSlug?:string} = {}) {
  // 무료 수업자료 팝업 — /free/:slug 로 들어오면 그 자료가 바로 열린다(인스타 DM·고정 댓글 링크)
  const [lastGame, setLastGame] = useState<TrialGame>();
  const [freeOpen, setFreeOpen] = useState(freeSlug !== undefined);
  const closeFree = useCallback(() => { setFreeOpen(false); if (location.pathname.startsWith('/free')) history.replaceState(null, '', '/'); }, []);
  useTrafficVisit('landing',undefined,undefined,entry);
  useEffect(()=>{ if(game) document.getElementById('post-demo')?.scrollIntoView(); },[game]);
  const { t } = useTranslation();
  const gameCount = GAME_CATALOG.length;
  const list = <T,>(key: string): T => t(key, { returnObjects: true }) as T;

  const featureCards = list<{ title: string; desc: string[] }[]>('landing2.features.cards');
  const compareRows = list<{ label: string; us: string; old: string }[]>('landing2.compare.rows');
  const plans = [
    {
      name: t('landing.pricingFreeName'),
      price: t('landing.pricingFreePrice'),
      sub: '',
      paid: false,
      features: [t('landing.pricingFreeF1'), t('landing.pricingFreeF2'), t('landing.pricingFreeF3')],
    },
    ...(['standard','pro'] as const).map(tier => ({
      name: t('landing.'+tier),
      price: t('landing.tierRate',{amount:tier==='pro'?'14,900':'9,900'}),
      sub: t('landing.tierSeats',{amount:tier==='pro'?'14,900':'9,900'}),
      paid: true,
      features: [t('landing.tierPages',{count:tier==='pro'?200:20}),t('landing.pricingPaidF1'),t('landing.pricingPaidF2'),t('landing.pricingPaidF3')],
    })),
  ];

  const focus = 'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-[var(--lp-navy)]';
  const section = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';

  return (
    <div className="landing antialiased">
      <a href="#main" className="sr-only z-[100] rounded-lg bg-white px-4 py-3 font-bold text-[var(--lp-navy)] focus:not-sr-only focus:absolute focus:left-4 focus:top-4">
        {t('landing2.skip')}
      </a>

      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-[4vw] py-2 md:px-8">
          <Link to="/" className={`mr-auto flex items-center ${focus}`}>
            <BrandLogo className="h-9 w-auto max-w-[44vw] object-contain sm:h-12" />
          </Link>
          <div className="hidden items-center gap-4 lg:flex">
            <PortalLinks header />
            <button type="button" onClick={() => setFreeOpen(true)} className="font-bold">{t('freeMaterials.button')}</button>
            <LanguageToggle className="bg-[#f0f2f6]" />
          </div>
          <Link to="/login" className={`py-2 font-bold text-[var(--lp-navy)] ${focus}`}>{t('landing.teacherLogin')}</Link>
        </div>
      </header>

      <main id="main">
        <GameTrial onPlay={setLastGame} />
        <div className="bg-[#f6faff] px-[4vw] pb-6"><TrialCallout game={lastGame} /></div>
        {game && (
          <section id="post-demo" className={`${section} scroll-mt-24 py-12`}>
            <LandingDemo initialTab={game} />
            <div className="mt-6 text-center"><Link to={trialSignupLink(lastGame)} className="font-bold text-primary">{t('landing2.demo.createOwn')}</Link></div>
          </section>
        )}
        <div className="mx-auto max-w-xl px-5 text-center lg:hidden">
          <PortalLinks />
          <button type="button" onClick={() => setFreeOpen(true)} className="min-h-12 font-bold text-primary">{t('freeMaterials.button')}</button>
        </div>

        {/* E. 워크시트·워크북 */}
        <section className="overflow-hidden bg-white">
          <div className="grid items-stretch lg:grid-cols-[0.9fr_1.1fr]">
            <div className="px-6 py-16 sm:px-8 md:py-24 lg:py-28 lg:pl-[max(2rem,calc((100vw-1240px)/2))] lg:pr-6">
              <p className="text-[clamp(18px,1.9vw,22px)] font-extrabold text-[var(--lp-blue)]">{t('landing2.sheets.eyebrow')}</p>
              <h2 className="lp-h mt-4 text-[clamp(38px,4.8vw,66px)]">
                <Lines lines={list<string[]>('landing2.sheets.title')} />
              </h2>
              <p className="lp-p mt-7 text-[clamp(18px,1.8vw,22px)] font-medium text-[var(--lp-ink)]">
                <Lines lines={list<string[]>('landing2.sheets.p1')} />
              </p>
              <p className="lp-p mt-6 text-[clamp(18px,1.8vw,22px)] font-medium text-[var(--lp-ink)]">
                <Lines lines={list<string[]>('landing2.sheets.p2')} />
              </p>
              <span className="mt-9 inline-flex min-h-16 items-center gap-3 rounded-full bg-[var(--lp-blue)] px-7 text-[clamp(18px,1.9vw,22px)] font-extrabold text-white shadow-[0_16px_30px_-14px_rgba(29,99,240,.7)]">
                <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 9V3h10v6M6 18H4a1 1 0 01-1-1v-6a2 2 0 012-2h14a2 2 0 012 2v6a1 1 0 01-1 1h-2M7 14h10v7H7z" />
                </svg>
                {t('landing2.sheets.badge')}
              </span>
            </div>
            <WorksheetCollage />
          </div>
        </section>

        {/* H. 전체 기능 */}
        <section className="bg-[var(--lp-soft)]">
          <div className={`${section} py-20 md:py-28`}>
            <div className="mx-auto mb-14 max-w-[900px] text-center">
              <h2 className="lp-h text-[clamp(34px,4.6vw,62px)]">
                {t('landing2.features.title')} <span className="text-[var(--lp-blue)]">{t('landing2.features.brand')}</span>
              </h2>
              <p className="lp-p mt-5 text-[clamp(17px,1.8vw,22px)] text-[var(--lp-muted)]">{t('landing2.features.desc')}</p>
            </div>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {featureCards.map((f, i) => (
                <li key={i} className="lp-card flex items-center gap-5 p-5 sm:flex-col sm:gap-0 sm:px-6 sm:pb-9 sm:pt-8 sm:text-center">
                  <span className={`flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-[150px] sm:w-[150px] ${iconTones[i]}`}>
                    <img src={`/landing2/${featureIcons[i]}.webp`} alt="" loading="lazy" className="h-[72%] w-[72%] object-contain" />
                  </span>
                  <div className="min-w-0 sm:mt-6">
                    <h3 className="break-keep text-[clamp(20px,1.9vw,25px)] font-black leading-snug text-[var(--lp-navy)]">{t(f.title, { count: gameCount })}</h3>
                    <p className="lp-p mt-2 text-[clamp(16px,1.4vw,18px)] text-[var(--lp-muted)]">
                      <Lines lines={f.desc} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* I. 교실 수업의 가치 */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#0a3a9c] via-[#0a2f84] to-[#0b2872] text-white">
          <div className={`${section} relative z-10 pb-6 pt-20 text-center md:pt-24`}>
            <p className="text-[clamp(18px,1.9vw,22px)] font-extrabold text-[#7fd0ff]">{t('landing2.classroom.eyebrow')}</p>
            <h2 className="lp-h mt-4 !text-white text-[clamp(38px,5.4vw,72px)]">{t('landing2.classroom.title')}</h2>
            <p className="lp-p mx-auto mt-7 max-w-[760px] text-[clamp(17px,1.8vw,22px)] text-white/90">
              <Lines lines={list<string[]>('landing2.classroom.desc')} />
            </p>
          </div>
          <div className="relative">
            <img
              src="/landing2/classroom.webp"
              alt={t('landing2.classroom.alt')}
              loading="lazy"
              width={1376}
              height={768}
              className="block w-full [mask-image:linear-gradient(to_bottom,transparent_0%,#000_22%)]"
            />
          </div>
        </section>

        {/* J. 비교표 */}
        <section className="bg-white">
          <div className={`${section} py-20 md:py-28`}>
            <h2 className="lp-h mx-auto max-w-[900px] text-center text-[clamp(34px,4.6vw,62px)]">
              <span className="md:block">{list<string[]>('landing2.compare.title')[0]} </span>
              <span className="text-[var(--lp-blue)] md:block">{list<string[]>('landing2.compare.title')[1]}</span>
            </h2>

            {/* 데스크톱·태블릿: 표 */}
            <div className="mx-auto mt-14 hidden max-w-[1100px] md:block">
              <table className="w-full border-separate border-spacing-0 overflow-visible rounded-3xl border border-[#e3e8f2] bg-white shadow-[0_22px_54px_-34px_rgba(25,60,140,.35)]">
                <thead>
                  <tr>
                    <th scope="col" className="w-[20%] rounded-tl-3xl bg-[#f0f2f6] px-6 py-7 text-center text-[21px] font-extrabold text-[var(--lp-navy)]">{t('landing2.compare.colItem')}</th>
                    <th scope="col" className="relative w-[42%] bg-[var(--lp-blue)] px-6 py-8 text-center text-[clamp(24px,2.4vw,30px)] font-black text-white [box-shadow:0_-14px_0_0_var(--lp-blue)] rounded-t-2xl">{t('landing2.compare.colUs')}</th>
                    <th scope="col" className="w-[38%] rounded-tr-3xl bg-[#f0f2f6] px-6 py-7 text-center text-[21px] font-extrabold text-[var(--lp-navy)]">{t('landing2.compare.colOld')}</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((r, i) => {
                    const last = i === compareRows.length - 1;
                    return (
                      <tr key={r.label}>
                        <th scope="row" className={`px-8 py-6 text-left text-[clamp(18px,1.8vw,22px)] font-extrabold text-[var(--lp-navy)] ${last ? '' : 'border-b border-[#e8ecf4]'}`}>{r.label}</th>
                        <td className={`bg-[#eaf2ff] px-6 py-6 ${last ? 'rounded-b-2xl' : 'border-b border-[#d3e1fb]'} border-x-2 border-x-[var(--lp-blue)] ${last ? 'border-b-2 border-b-[var(--lp-blue)]' : ''}`}>
                          <span className="flex items-center gap-4 text-[clamp(18px,1.8vw,22px)] font-extrabold text-[var(--lp-navy)]">
                            <CheckCircle size="sm" solid />
                            {r.us}
                          </span>
                        </td>
                        <td className={`px-8 py-6 text-[clamp(17px,1.7vw,21px)] font-normal text-[#6a7590] ${last ? '' : 'border-b border-[#e8ecf4]'}`}>{r.old}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 모바일: 항목별 카드 (클래스뱅크를 먼저) */}
            <div className="mx-auto mt-10 grid max-w-[560px] gap-5 md:hidden">
              {compareRows.map((r) => (
                <div key={r.label} className="overflow-hidden rounded-3xl border border-[#dfe6f3] bg-white shadow-sm">
                  <div className="px-5 pt-5 text-[20px] font-black text-[var(--lp-navy)]">{r.label}</div>
                  <div className="m-3 flex items-start gap-3 rounded-2xl border-2 border-[var(--lp-blue)] bg-[#eaf2ff] p-4">
                    <CheckCircle size="sm" solid />
                    <div>
                      <div className="text-[14px] font-extrabold text-[var(--lp-blue)]">{t('landing2.compare.colUs')}</div>
                      <div className="mt-1 text-[19px] font-extrabold leading-snug text-[var(--lp-navy)]">{r.us}</div>
                    </div>
                  </div>
                  <div className="mx-3 mb-4 rounded-2xl bg-[#f3f5f8] p-4">
                    <div className="text-[14px] font-bold text-[#7b869e]">{t('landing2.compare.colOld')}</div>
                    <div className="mt-1 text-[17px] leading-snug text-[#6a7590]">{r.old}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* K. 요금제 */}
        <section id="pricing" className="bg-[var(--lp-soft)]">
          <div className={`${section} py-20 md:py-28`}>
            <p className="text-center text-[clamp(18px,1.9vw,22px)] font-extrabold text-[var(--lp-blue)]">{t('landing.pricingEyebrow')}</p>
            <h2 className="lp-h mx-auto mt-3 max-w-[900px] text-center text-[clamp(32px,4.2vw,54px)]">{t('landing.pricingTitle')}</h2>
            <p className="lp-p mx-auto mt-5 max-w-[760px] text-center text-[clamp(17px,1.7vw,21px)] text-[var(--lp-muted)]">{t('landing.pricingDesc')}</p>
            <div className="mx-auto mt-12 grid max-w-[1200px] gap-6 lg:grid-cols-3">
              {plans.map((p) => (
                <div key={p.name} className={`rounded-[32px] p-8 md:p-10 ${p.paid ? 'bg-[var(--lp-navy)] text-white shadow-[0_30px_60px_-30px_rgba(11,31,77,.8)]' : 'lp-card text-[var(--lp-ink)]'}`}>
                  <div className={`text-[20px] font-extrabold ${p.paid ? 'text-[#ffd54f]' : 'text-[var(--lp-blue)]'}`}>{p.name}</div>
                  <div className="lp-h mt-2 !text-inherit text-[clamp(38px,4vw,50px)]" style={{ color: p.paid ? '#fff' : undefined }}>{p.price}</div>
                  <div className={`mb-7 mt-1 min-h-[26px] text-[16px] ${p.paid ? 'text-white/75' : 'text-[var(--lp-muted)]'}`}>{p.sub}</div>
                  <ul className="space-y-3.5 text-[clamp(17px,1.6vw,19px)] leading-7">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-3">
                        <span aria-hidden className={`font-black ${p.paid ? 'text-[#ffd54f]' : 'text-[var(--lp-blue)]'}`}>✓</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mx-auto mt-8 max-w-[900px] text-[15px] leading-7 text-[#6a7590]">{t('landing.pricingNote')}</p>
            <Link to="/products/homework-seat" className="lp-card mx-auto mt-6 flex max-w-[980px] flex-wrap items-center justify-between gap-4 rounded-3xl p-7 text-[var(--lp-navy)] hover:underline">
              <span><strong className="block text-xl">{t('seatProduct.name')}</strong><span>{t('seatProduct.rate')}</span></span>
              <span className="font-bold">{t('seatProduct.details')} →</span>
            </Link>
          </div>
        </section>

        <div className="bg-[var(--lp-soft)] px-[4vw] pb-10"><TrialCallout game={lastGame} /></div>
      </main>

      <footer className="border-t border-[#e8ecf4] bg-white py-12 text-center text-[15px] leading-6 text-[#6a7590]">
        <div className="mb-4 flex justify-center">
          <LanguageToggle className="bg-[#f0f2f6]" />
        </div>
        <p className="mb-4">{t('landing.footer')}</p>
        <div className="mb-5 flex items-center justify-center gap-5">
          <Link to="/terms" className="underline hover:text-[var(--lp-navy)]">
            {t('landing.termsLink')}
          </Link>
          <Link to="/privacy" className="underline hover:text-[var(--lp-navy)]">
            {t('landing.privacyLink')}
          </Link>
          <Link to="/refund-policy" className="underline hover:text-[var(--lp-navy)]">
            {t('landing.refundLink')}
          </Link>
        </div>
        <div className="mx-auto max-w-md space-y-1 px-5">
          <p className="text-[16px] font-bold text-[var(--lp-navy)]">{t('landing.bizName')}</p>
          <p>{t('landing.bizOwner')}</p>
          <p>{t('landing.bizNumber')}</p>
          <p>{t('landing.bizMailOrder')}</p>
          <p>{t('landing.bizAddress')}</p>
          <p>{t('landing.bizContact')}</p>
          <p className="pt-2">{t('landing.bizCopyright')}</p>
        </div>
      </footer>
      {freeOpen && <FreeMaterialsDialog initialSlug={freeSlug || undefined} onClose={closeFree} />}
    </div>
  );
}
