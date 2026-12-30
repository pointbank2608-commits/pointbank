import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Village from '../components/arcade/Village'

export default function VillagePage(){
  const {i18n}=useTranslation()
  const en=i18n.resolvedLanguage?.startsWith('en')
  return <section>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-deep-navy">
      <h2 className="text-xl font-bold">{en?'English Village Party · Classic':'영어 마을 대작전 · 기본'}</h2>
      <div className="flex gap-2"><Link to="/dashboard" className="rounded-xl border bg-white px-4 py-2 font-semibold">{en?'Home':'홈'}</Link>
      <Link to="/games" className="rounded-xl border bg-white px-4 py-2 font-semibold">{en?'All games':'게임 목록'}</Link></div>
    </div>
    <div className="h-[78dvh] min-h-[420px] overflow-hidden rounded-2xl">
      <Village game="village" standalone/>
    </div>
  </section>
}
