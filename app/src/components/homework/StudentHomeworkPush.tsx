import { useEffect, useState } from 'react';
import { applicationServerKey, iosNeedsInstall } from '../../lib/parentPortal';
import { supabase } from '../../lib/supabase';

export default function StudentHomeworkPush({ token, en }: { token: string; en: boolean }) {
  const [device, setDevice] = useState<{ reg: ServiceWorkerRegistration; key: string; enabled: boolean }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const install = iosNeedsInstall();
  const supported = !install && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  useEffect(() => {
    if (!supported) return;
    let active = true;
    setDevice(undefined);
    setFailed(false);
    async function load() {
      const reg = await navigator.serviceWorker.register('/student-homework-sw.js', { scope: '/s' });
      if (!reg.active) await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      const { data, error } = await supabase.rpc('student_homework_push_state', { p_token: token, p_endpoint: sub?.endpoint ?? null });
      if (error || !data?.key) throw new Error('push_setup');
      if (active) setDevice({ reg, key: data.key, enabled: !!data.enabled });
    }
    void load().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [token, supported, retry]);

  async function toggle() {
    if (!device || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (!device.enabled && await Notification.requestPermission() !== 'granted') throw new Error('permission');
      let sub = await device.reg.pushManager.getSubscription();
      if (!sub && !device.enabled) sub = await device.reg.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: applicationServerKey(device.key),
      });
      if (sub) {
        const keys = sub.toJSON().keys;
        const { error } = await supabase.rpc('student_set_homework_push', { p_token: token, p_endpoint: sub.endpoint,
          p_enabled: !device.enabled, p_p256dh: keys?.p256dh, p_auth: keys?.auth, p_lang: en ? 'en' : 'ko' });
        if (error) throw error;
      }
      setDevice({ ...device, enabled: !device.enabled });
    } catch { setFailed(true); } finally { setBusy(false); }
  }

  return <section className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-2 rounded-2xl bg-white px-5 py-3">
    <span className="font-bold">{en ? 'Missing and reissued homework alerts' : '숙제 미완료·재발행 알림'}</span>
    {device && <button type="button" disabled={busy} onClick={toggle} className="min-h-11 rounded-full border px-4 text-sm font-bold">
      {device.enabled ? (en ? 'Turn off push' : '푸시 끄기') : (en ? 'Turn on push' : '푸시 켜기')}
    </button>}
    {install && <p className="text-sm">{en ? 'Open from your Home Screen to enable push.' : '홈 화면에 추가한 학생용 앱에서 푸시를 켜세요.'}</p>}
    {!supported && !install && <p className="text-sm">{en ? 'This browser does not support push.' : '이 브라우저에서는 푸시를 지원하지 않아요.'}</p>}
    {failed && <div role="status" className="text-sm">{en ? 'Check notification permissions and try again.' : '알림 권한과 연결 상태를 확인해 주세요.'}
      {!device && <button className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>{en ? 'Retry' : '다시 시도'}</button>}</div>}
  </section>;
}
