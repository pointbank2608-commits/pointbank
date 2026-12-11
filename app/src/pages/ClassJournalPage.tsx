import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import ClassroomHeader from '../components/ClassroomHeader';
import AttendanceClassPicker from '../components/AttendanceClassPicker';
import { TeacherClassPosts, type PostKind } from '../components/ClassPosts';
import { useAuth } from '../context/AuthContext';
import { useClasses } from '../lib/useClasses';

export default function ClassJournalPage() {
  const { academy, profile } = useAuth();
  const roster = useClasses(academy?.id);
  const [kind, setKind] = useState<PostKind>('lesson');
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith('en');
  return <div className="space-y-5">
    <ClassroomHeader />
    <AttendanceClassPicker {...roster} academyId={academy?.id} />
    {roster.loading ? <p role="status">{en ? 'Loading classes…' : '반 목록을 불러오는 중이에요…'}</p>
      : roster.error ? <p role="alert">{roster.error} <button onClick={roster.reload}>{en ? 'Retry' : '다시 시도'}</button></p>
      : !roster.selected ? <p>{en ? 'Add a class to use the journal.' : '반을 추가하면 알림장을 사용할 수 있어요.'}</p>
      : profile && ['owner','teacher'].includes(profile.role) && <TeacherClassPosts key={profile.id+'/'+roster.selected.id}
        classId={roster.selected.id} classes={roster.classes} userId={profile.id} kind={kind} onKind={setKind} />}
  </div>;
}
