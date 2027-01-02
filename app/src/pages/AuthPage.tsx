import { trialGame } from '../lib/trialGame';
import { bindGuestDraft, readGuestDraft } from '../lib/guestWords';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import PortalLinks from '../components/PortalLinks';
import BrandMark from '../components/BrandMark';
import LanguageToggle from '../components/LanguageToggle';
import { useAuth } from '../context/AuthContext';
import { friendlyError, supabase } from '../lib/supabase';
import { signupTrafficVisit } from '../lib/traffic';

type Mode = 'login' | 'signup';

/** 삽화 가장자리를 바탕에 녹인다(위·왼쪽·오른쪽은 흐리게, 아래는 화면 끝까지) */
const SCENE_MASK = {
  maskImage: 'linear-gradient(to right, transparent 0, #000 16%, #000 86%, transparent 100%), linear-gradient(to bottom, transparent 0, #000 22%, #000 100%)',
  WebkitMaskImage: 'linear-gradient(to right, transparent 0, #000 16%, #000 86%, transparent 100%), linear-gradient(to bottom, transparent 0, #000 22%, #000 100%)',
  maskComposite: 'intersect',
  WebkitMaskComposite: 'source-in',
} as const;

const INPUT =
  'w-full rounded-[12px] border border-outline-variant bg-surface-container-lowest px-4 py-4 font-body-md text-[17px] text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/25 outline-none';

/** 로그인·회원가입 — 시안(01_login_selected): 왼쪽 브랜드 문구·삽화, 오른쪽 흰 카드. 인증 흐름은 그대로다. */
export default function AuthPage() {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  const linkCode = useParams().code?.trim().toUpperCase() ?? '';
  const [code,setCode] = useState(linkCode);
  const [verified,setVerified] = useState<boolean | null>(null);
  const [visitor] = useState(() => {
    if (!linkCode) return null;
    const id = crypto.randomUUID();
    try {
      const saved = localStorage.getItem('classddak.referral.visitor');
      if (saved && /^[0-9a-f-]{36}$/.test(saved)) return saved;
      localStorage.setItem('classddak.referral.visitor',id);
    } catch { /* Storage is optional. */ }
    return id;
  });
  const invalid = en ? 'Check your referral code or clear it to continue.' : '추천 코드를 확인하거나 비워 두고 가입해 주세요.';
  useEffect(() => {
    if (!/^[A-F0-9]{10}$/.test(code)) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void supabase.rpc('check_referral',{p_code:code,p_visitor:code===linkCode ? visitor : null})
        .then(({data,error})=>{ if(active && !error) setVerified(data===true); });
    }, code===linkCode ? 0 : 250);
    return () => { active=false; window.clearTimeout(timer); };
  },[code,linkCode,visitor]);
  const { sessionReplaced } = useAuth();
  const [guestCount] = useState(()=>new URLSearchParams(window.location.search).get('draft')==='1' ? readGuestDraft().length : 0);
  const [mode, setMode] = useState<Mode>(() => linkCode || new URLSearchParams(window.location.search).get('from') === 'landing-signup' ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [marketingSms, setMarketingSms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);

    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        // 로그인 성공 시 AuthContext 가 세션을 감지해 화면을 전환한다.
      } else {
        const digits = phone.trim().replace(/[()\s-]/g, '');
        const mobile = digits.startsWith('010') ? '+82' + digits.slice(1) : digits;
        if (!/^\+[1-9]\d{7,14}$/.test(mobile) || (mobile.startsWith('+82') && !/^\+8210\d{8}$/.test(mobile))) {
          setError(t('auth.invalidMobile'));
          return;
        }
        if (code) {
          if (!/^[A-F0-9]{10}$/.test(code)) { setError(invalid); return; }
          const check = await supabase.rpc('check_referral',{p_code:code,p_visitor:code===linkCode ? visitor : null});
          if (check.error) throw check.error;
          if (!check.data) { setError(invalid); return; }
        }
        const visit = signupTrafficVisit();
        // Preserve only the public game choice if email verification opens another tab.
        const game = trialGame(new URLSearchParams(window.location.search).get('game'));
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: {
            ...(game ? { trial_game: game } : {}),
            teacher_contact_v1: { mobile, marketing_sms: marketingSms },
            ...(code ? { referral_code:code, referral_visitor:code===linkCode ? visitor : null } : {}),
            ...(visit ? { traffic_visit: visit } : {}),
          } },
        });
        if (error && code && error.message.includes('Database error')) {
          setError(en ? 'Could not apply this referral. Check your code and use a new phone number, or remove the code.' :
            '추천 가입을 완료하지 못했어요. 코드와 신규 가입용 휴대폰 번호를 확인하거나 추천 코드를 지워 주세요.');
          return;
        }
        if (error) throw error;
        if (guestCount && data.user?.id) bindGuestDraft(data.user.id);
        setPhone('');
        setMarketingSms(false);
        if (!data.session) {
          setInfo(t('auth.signupSentInfo'));
          setMode('login');
        }
      }
    } catch (err) {
      setError(friendlyError(err, t));
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    if (next !== mode) {
      setPhone('');
      setMarketingSms(false);
    }
    setMode(next);
    setError(null);
    setInfo(null);
  }

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => switchMode(m)}
      aria-pressed={mode === m}
      className={`flex-1 rounded-[10px] py-3.5 font-title-md text-[18px] transition-all ${
        mode === m ? 'bg-primary text-on-primary shadow-sm' : 'text-deep-navy hover:bg-primary/5'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#fcfbf7]">
      {/* 은은한 바탕 — 왼쪽은 따뜻한 크림, 오른쪽은 연한 하늘색 */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_20%_30%,#fff6e0_0%,transparent_70%),radial-gradient(50%_60%_at_95%_10%,#e8f3ff_0%,transparent_70%)]"
      />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-5 pb-8 pt-5 sm:px-8 lg:px-[6.2%] lg:pb-0">
        <header className="flex items-center justify-between">
          <BrandLogo className="h-10 w-auto sm:h-12" />
          <LanguageToggle className="!bg-white/80 !p-1 shadow-sm [&_button]:!px-4 [&_button]:!py-1.5 [&_button]:!text-[15px] [&_button]:!font-bold" />
        </header>

        <div className="mt-8 grid flex-1 items-stretch gap-8 lg:mt-6 lg:grid-cols-[1fr_minmax(420px,0.78fr)] lg:gap-10">
          {/* 왼쪽: 브랜드 문구 + 삽화 */}
          <section className="relative order-2 lg:order-1 lg:min-h-[560px] lg:pt-6">
            <h1 className="font-display-lg text-[clamp(2.1rem,5.2vw,4.1rem)] font-black leading-[1.18] tracking-[-0.03em] text-deep-navy [word-break:keep-all]">
              {t('auth.heroLine1')}
              <br />
              <span className="text-primary">{t('auth.heroBrand')}</span>
              {t('auth.heroLine2Rest')}
            </h1>
            <p className="mt-4 font-body-lg text-[clamp(1.05rem,1.6vw,1.45rem)] text-on-surface-variant">{t('auth.heroSub')}</p>
            <img
              src="/ui2/login-scene.webp"
              alt=""
              aria-hidden
              width={1264}
              height={848}
              draggable={false}
              style={SCENE_MASK}
              className="pointer-events-none mt-6 w-full max-w-[860px] select-none object-cover lg:absolute lg:bottom-0 lg:left-[-9%] lg:mt-0 lg:w-[112%] lg:max-w-none"
            />
          </section>

          {/* 오른쪽: 로그인 카드 */}
          <section className="relative z-10 order-1 flex items-start lg:order-2 lg:items-center">
            <div className="mx-auto w-full max-w-[560px] rounded-[26px] border border-primary-fixed/80 bg-white p-6 shadow-[0_18px_60px_rgb(16_43_80/9%)] sm:p-10 lg:ml-auto lg:py-12">
              <div className="mb-9 flex items-center gap-4">
                <BrandMark className="h-10 w-auto shrink-0 sm:h-14" />
                <div className="min-w-0">
                  <h2 className="font-headline-lg-mobile text-[clamp(1.25rem,2vw,1.7rem)] font-extrabold leading-tight text-deep-navy [word-break:keep-all]">
                    {t('auth.welcome')}
                  </h2>
                  <p className="mt-0.5 font-body-md text-body-md text-on-surface-variant [word-break:keep-all]">
                    {mode === 'login' ? t('auth.welcomeSub') : t('auth.welcomeSignup')}
                  </p>
                </div>
              </div>

              <div className="mb-8 flex rounded-[12px] bg-primary-fixed p-1.5">
                {tab('login', t('auth.login'))}
                {tab('signup', t('auth.signup'))}
              </div>

              {guestCount>0 && mode==='signup' && <p className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-deep-navy">
                {en ? `Your ${guestCount} words are on this browser for 30 minutes. After signup, choose Save on your home page.` :
                  `단어 ${guestCount}개를 이 브라우저에 30분간 임시 보관해요. 가입 후 홈에서 ‘단어장에 저장’을 눌러 주세요.`}
              </p>}
              {error && (
                <div role="alert" className="mb-4 rounded-lg bg-error-container px-4 py-3 font-body-md text-sm text-on-error-container">
                  {error}
                </div>
              )}
              {info && (
                <div role="status" className="mb-4 rounded-lg bg-primary-fixed px-4 py-3 font-body-md text-sm text-deep-navy">
                  {info}
                </div>
              )}
              {sessionReplaced && (
                <div role="status" className="mb-4 rounded-lg bg-primary-fixed px-4 py-3 font-body-md text-sm text-deep-navy">
                  {t('auth.sessionReplaced')}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <label htmlFor="email" className="mb-2.5 block font-label-md text-[16px] font-bold text-deep-navy">
                    {t('auth.email')}
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className={INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="password" className="mb-2.5 block font-label-md text-[16px] font-bold text-deep-navy">
                    {t('auth.password')}
                  </label>
                  <input
                    id="password"
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? t('auth.passwordPlaceholderLogin') : t('auth.passwordHint')}
                    className={INPUT}
                  />
                </div>
                {mode === 'signup' && <>
                  <div>
                    <label htmlFor="teacher-phone" className="mb-2 block font-label-md text-[16px] font-bold text-deep-navy">
                      {t('auth.mobile')}
                    </label>
                    <input id="teacher-phone" type="tel" autoComplete="tel" required maxLength={32}
                      value={phone} onChange={e => setPhone(e.target.value)} placeholder="010-1234-5678"
                      aria-describedby="mobile-purpose" className={INPUT} />
                    <p id="mobile-purpose" className="mt-2 text-sm text-on-surface-variant">{t('auth.mobilePurpose')}</p>
                  </div>
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <label htmlFor="referral-code" className="mb-2 block font-bold text-deep-navy">
                      {en ? 'Referral code (optional)' : '추천 코드 (선택)'}
                    </label>
                    <input id="referral-code" type="text" autoComplete="off" maxLength={10} spellCheck={false}
                      value={code} disabled={busy} className={INPUT} aria-describedby="referral-hint"
                      onChange={e=>{setVerified(null);setCode(e.target.value.trim().toUpperCase());}}
                      placeholder={en ? 'Enter a 10-character code' : '선생님에게 받은 10자리 코드'} />
                    <p id="referral-hint" role="status" className="mt-2 text-sm font-bold text-primary">
                      {verified ? (en ? 'Code verified · 21 days free when you create your academy' : '코드 확인 완료 · 새 학원을 만들면 총 21일 무료 체험')
                        : verified===false || code.length>0 && !/^[A-F0-9]{1,10}$/.test(code) ? invalid
                        : en ? 'Get 7 extra days on your 14-day trial.' : '기본 14일에 무료 체험 7일을 더 드려요.'}
                    </p>
                    <p className="mt-1 text-sm text-on-surface-variant">{en ? 'For new academies only. Previously registered phone numbers are ineligible. Your first paid subscription earns the referring academy ₩5,000.' :
                      '새 학원 전용 혜택으로, 이미 가입한 휴대폰 번호로는 받을 수 없어요. 첫 구독료를 결제하면 추천한 학원에 5,000원이 적립돼요.'}</p>
                  </div>
                  <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
                    <label className="flex cursor-pointer items-start gap-3 font-bold text-deep-navy">
                      <input type="checkbox" checked={marketingSms} onChange={e => setMarketingSms(e.target.checked)}
                        aria-describedby="marketing-terms" className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                      {t('auth.smsLabel')}
                    </label>
                    <p id="marketing-terms" className="mt-2 text-sm leading-relaxed text-on-surface-variant">{t('auth.smsTerms')}</p>
                    <Link to="/privacy" target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-primary underline">{t('auth.privacyLink')}</Link>
                  </div>
                </>}
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-2 w-full rounded-[12px] bg-primary py-[1.15rem] font-title-md text-[21px] font-extrabold text-on-primary shadow-[0_8px_20px_rgb(8_102_255/28%)] transition-colors hover:bg-primary-container disabled:opacity-60"
                >
                  {busy ? t('auth.processing') : mode === 'login' ? t('auth.submitLogin') : t('auth.submitSignup')}
                </button>
              </form>
              {mode === 'login' && <PortalLinks />}

              <p className="mt-8 max-w-[30rem] font-body-md text-[16px] leading-relaxed text-deep-navy [word-break:keep-all]">
                {t('auth.footnote')}
              </p>

              <Link to="/" className="mt-9 block text-center font-body-md text-[16px] text-on-surface-variant transition-colors hover:text-primary">
                {t('auth.backToLanding')}
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
