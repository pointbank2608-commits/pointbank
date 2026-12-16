import {useTranslation} from 'react-i18next';
import type {HwItem} from '../../lib/homework/types';

export type WordNavigation = {
  previous?:()=>void;
  review?:{item:HwItem; next:()=>void};
};

export default function WordButtons({navigation, next, busy=false}:{
  navigation:WordNavigation;
  next?:()=>void;
  busy?:boolean;
}) {
  const en=useTranslation().i18n.language?.startsWith('en');
  const button='flex min-h-12 items-center justify-center gap-1 rounded-2xl border px-3 font-bold disabled:opacity-40';
  return <div className="mx-auto grid w-full max-w-sm grid-cols-2 gap-3 pt-2">
    <button type="button" disabled={busy || !navigation.previous} onClick={navigation.previous}
      className={button+' border-outline-variant bg-white text-deep-navy'}>
      <span aria-hidden className="material-symbols-outlined">chevron_left</span>{en?'Previous':'이전'}
    </button>
    <button type="button" disabled={busy || !(navigation.review || next)} onClick={navigation.review?.next ?? next}
      className={button+' border-primary bg-primary text-white'}>
      {en?'Next':'다음'}<span aria-hidden className="material-symbols-outlined">chevron_right</span>
    </button>
  </div>;
}
