import HomeDiscovery from '../components/HomeDiscovery';
import {LESSON_CHANGED} from '../lib/lessonChanges';
import {effectiveSlides} from '../lib/lessonSlides';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PENDING_SHARE_KEY } from './SharedLessonPage';
import { fetchAllWordLists, fetchAllCurriculumLessons, fetchClasses } from '../lib/api';
import { wordListToCards } from '../lib/gameFromWords';
import { useFeature } from '../lib/features';
import { classesToday, shortTime } from '../lib/classSchedule';
import { recentSourceUses } from '../lib/quickActivity';
import '../styles/home-dashboard.css';
import AddActivityToLesson from '../components/AddActivityToLesson';
import type { WordList, CurriculumLesson, ClassRow } from '../lib/types';

const button = 'home-button';
export default function DashboardPage() {
  const { t } = useTranslation();
  const { academy, session, hasFullAccess } = useAuth();
  const navigate = useNavigate();
  const groupOpen = useFeature('group');
  const [lists, setLists] = useState<WordList[]>([]);
  const [lessons, setLessons] = useState<CurriculumLesson[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(()=>{const changed=(event:Event)=>{if((event as CustomEvent).detail?.academyId===academy?.id)setRetry(n=>n+1);};window.addEventListener(LESSON_CHANGED,changed);return()=>window.removeEventListener(LESSON_CHANGED,changed);},[academy?.id]);
  const [addList, setAddList] = useState<WordList | null>(null);
  useEffect(() => {
    try { const pending = localStorage.getItem(PENDING_SHARE_KEY); if (pending) { localStorage.removeItem(PENDING_SHARE_KEY); navigate(`/share/${pending}`, { replace: true }); } } catch { /* storage unavailable */ }
  }, [navigate]);
  useEffect(() => {
    let active = true;
    setLists([]); setLessons([]); setClasses([]); setLoading(true); setError(false);
    if (!academy) { setLoading(false); return; }
    Promise.all([fetchAllWordLists(academy.id, 'all'), groupOpen ? fetchAllCurriculumLessons(academy.id) : Promise.resolve([]), fetchClasses(academy.id)])
      .then(([words, units, groups]) => { if (!active) return; const uses = recentSourceUses(session?.user.id, academy.id); setLists([...words].sort((a,b) => (uses[b.id] || 0) - (uses[a.id] || 0) || b.updated_at.localeCompare(a.updated_at))); setLessons(units.slice(0,3)); setClasses(groups); })
      .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [academy, session?.user.id, groupOpen, retry]);
  return <div className="home-dashboard" data-home-dashboard>
    <HomeDiscovery key={session?.user.id + ':' + academy?.id} lists={lists} loading={loading} />
    <div className="home-actions">
      <Link to="/games" className={button}>{t('quick.chooseGame')} <span aria-hidden="true">→</span></Link>
      {hasFullAccess && <Link to="/materials" className={button}>{t('quick.chooseWorksheet')} <span aria-hidden="true">→</span></Link>}
    </div>
    <section className="home-material-start" aria-labelledby="whiteboard-start-title" data-home-whiteboard><div><h2 id="whiteboard-start-title">{t('whiteboard.homeTitle')}</h2><p>{t('whiteboard.homeDesc')}</p></div><div className="home-actions"><Link className={`${button} home-button-primary`} to="/whiteboard">{t('whiteboard.homeOpen')} <span aria-hidden="true">→</span></Link></div></section>
    <section className="home-material-start" aria-labelledby="material-start-title"><div><h2 id="material-start-title">{t('flow.materialTitle')}</h2><p>{t('flow.materialSubtitle')}</p></div><div className="home-actions"><Link className={button} to="/wordlists" state={{createMaterialKind:'word'}}>{t('flow.createWords')}</Link><Link className={button} to="/wordlists" state={{createMaterialKind:'sentence'}}>{t('flow.createSentences')}</Link><Link className={button} to="/wordlists">{t('flow.loadMaterial')}</Link></div></section>
    {error && <div role="alert" className="home-error">{t('quick.failed')} <button className={button} onClick={() => setRetry(n=>n+1)}>{t('quick.retry')}</button></div>}
    <div className={`home-lower-grid ${!groupOpen ? 'home-lower-single' : ''}`}>
      <section className="home-records" aria-labelledby="home-recent-title" aria-busy={loading}><div className="home-section-heading"><div><h2 id="home-recent-title">{t('home.recent')}</h2><p>{t('quick.recentHint')}</p></div><Link to="/wordlists" className="home-text-link">{t('quick.allLists')} <span aria-hidden="true">→</span></Link></div>
        {loading ? <p role="status" className="home-empty">{t('common.loading')}</p> : !error && !lists.length ? <div className="home-empty"><p>{t('quick.emptyLists')}</p><div className="home-actions"><Link to="/games/wheel" className={button}>{t('quick.sample')}</Link><Link to="/wordlists" className={button}>{t('quick.newList')}</Link></div></div> : lists.slice(0,3).map(list => <div key={list.id} className="home-record"><div className="home-record-name"><h3>{list.name}</h3><p>{t(list.kind === 'sentence' ? 'quick.sentences' : 'quick.words')} · {t('quick.items', {count:list.items.length})}</p></div><div className="home-actions">
          <Link to="/games" state={{quickSource:{ownerId:session?.user.id,academyId:academy?.id,cards:wordListToCards(list),kind:list.kind || 'word',name:list.name,id:list.id}}} className={button}>{t('quick.otherGame')}</Link>
          <Link to="/materials/worksheet" state={{materialsOwnerId:session?.user.id,materialsAcademyId:academy?.id,materialsWords:wordListToCards(list),materialsKind:list.kind || 'word',materialsTab:'list'}} className={button}>{t('quick.worksheet')}</Link>
          {groupOpen && <button className={button} onClick={() => setAddList(list)}>{t('quick.addLesson')}</button>}
        </div></div>)}
      </section>
      {groupOpen && <section className="home-records" aria-labelledby="home-lessons-title" aria-busy={loading}><div className="home-section-heading"><div><h2 id="home-lessons-title">{t('quick.lessons')}</h2><p>{t('quick.lessonHint')}</p></div><div className="home-actions"><Link to="/curriculum" className="home-text-link">{t('quick.allLessons')} <span aria-hidden="true">→</span></Link><Link to="/curriculum" state={{openQuick:true}} className={button}>{t('quick.newLesson')}</Link></div></div>
        {loading ? <p role="status" className="home-empty">{t('common.loading')}</p> : !error && !lessons.length ? <p className="home-empty">{t('quick.emptyLessons')}</p> : lessons.map(lesson => <div key={lesson.id} className="home-record"><div className="home-record-name"><h3>{lesson.name}</h3><p>{t('quick.activities',{count:effectiveSlides(lesson).length})}</p></div><Link className={`${button} home-button-primary`} to="/curriculum" state={{focusClassId:lesson.class_id,startLessonId:lesson.id}}>{t('quick.continueLesson')}</Link></div>)}
        {classesToday(classes).map(cls => <p key={cls.id} className="home-schedule">{cls.name} · {shortTime(cls.schedule?.time || '')} <Link to="/curriculum" state={{focusClassId:cls.id}} className="home-text-link">{t('quick.lessons')} <span aria-hidden="true">→</span></Link></p>)}
      </section>}
    </div>
    <section className="home-management"><h2>{t('quick.manage')}</h2><div className="home-actions">{[['/student-management','classroomHeader.tab_management'],['/attendance','nav.attendance'],['/board','nav.board'],['/results','nav.reports'],['/settings','nav.settings']].map(([to,label]) => <Link key={to} to={to} className={button}>{t(label)}</Link>)}</div></section>
    {addList && <AddActivityToLesson source={{cards:wordListToCards(addList),kind:addList.kind || 'word',name:addList.name}} onClose={() => setAddList(null)} />}
  </div>;
}
