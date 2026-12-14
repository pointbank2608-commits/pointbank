import { useTranslation } from 'react-i18next';
import { useToast } from '../context/ToastContext';
import { createClass } from '../lib/api';
import type { useClasses } from '../lib/useClasses';
import ClassChipRow from './ClassChipRow';

type Props = Pick<ReturnType<typeof useClasses>, 'classes' | 'selectedId' | 'select' | 'reload' | 'reorder'> & {academyId?:string};

export default function AttendanceClassPicker({academyId, classes, selectedId, select, reload:reloadClasses, reorder}: Props) {
  const {t} = useTranslation();
  const {run} = useToast();
  async function handleAddClass() {
    if (!academyId) return;
    const name = prompt(t('attendance.addClassPrompt'));
    if (!name?.trim()) return;
    const ok = await run(async () => {
      await createClass(academyId, name.trim(), classes.length);
    }, t('settings.classAddedToast'));
    if (ok) await reloadClasses();
  }
  return (
      <div className="flex flex-wrap items-center gap-2">
        <ClassChipRow classes={classes} selectedId={selectedId} onSelect={select} onReorder={reorder} />
        <button
          data-tour="add-class" onClick={() => void handleAddClass()}
          className="flex min-h-11 items-center gap-1 rounded-full border border-dashed border-primary/60 bg-white px-5 font-label-md text-[15px] font-bold text-primary transition-colors hover:bg-primary-fixed disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          {t('settings.addClass')}
        </button>
      </div>
  );
}
