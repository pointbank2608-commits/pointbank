import Icon from './DiscoveryIcon';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFeature } from '../lib/features';
import { findActive, STAFF_NAV_GROUPS, visibleGroups } from '../lib/navGroups';
import { FREE_BLOCKED_PATHS } from '../lib/planLimits';

interface Props {
  /** 링크를 누르면(모바일 서랍 닫기 등) 부른다 */
  onNavigate?: () => void;
  onTutorial: () => void;
}

const ROW = 'flex items-center gap-3.5 px-4 py-3 rounded-[14px] font-label-md text-[17px] font-semibold transition-all';
const OFF = 'text-white/85 hover:bg-white/10';
const ON = 'bg-primary text-white shadow-[0_6px_16px_rgb(8_102_255/35%)]';

/** 선생님 메뉴(네이비 사이드바용): 묶음 5개 행 + 지금 화면이 속한 묶음만 펼친 항목 목록. NavLink 대신 Link 를 써서 같은 주소가 겹쳐 선택돼 보이지 않게 한다. */
export default function StaffNav({ onNavigate, onTutorial }: Props) {
  const { t, i18n } = useTranslation();
  const { pathname, search } = useLocation();
  const [showTutorial, setShowTutorial] = useState(false);
  useEffect(() => { setShowTutorial(false); }, [pathname, search]);
  const { hasFullAccess, profile } = useAuth();
  const groupOpen = useFeature('group');
  const homeworkOpen = useFeature('homework');

  const allGroups = visibleGroups(STAFF_NAV_GROUPS, { group: groupOpen, homework: homeworkOpen }, profile?.role === 'owner');
  const groups = hasFullAccess ? allGroups : allGroups.filter(group => ['games', 'wordlists', 'more'].includes(group.id)).map(group => ({ ...group, children: group.children.filter(child => !FREE_BLOCKED_PATHS.includes(child.to)) }));
  const active = findActive(groups, pathname+(search.includes('tab=course')?'?tab=course':''));
  const lockedPath = (to: string) => !hasFullAccess && FREE_BLOCKED_PATHS.includes(to);
  const lock = (
    <span className="material-symbols-outlined shrink-0 text-[16px]" title={t('nav.premiumPageBadge')}>
      lock
    </span>
  );

  return (
    <ul className="flex flex-1 flex-col gap-1.5 px-4">
      {groups.map((g) => {
        const isActive = active?.group.id === g.id;
        const expanded = isActive || (g.id === 'more' && showTutorial);
        const single = g.children.length === 1;
        return (
          <li key={g.id}>
            <Link
              data-tour={g.id}
              to={g.home ?? g.children[0].to}
              onClick={g.id === 'more' ? e => {
                // Reveal the tutorial in place so following the final hint preserves unsaved work.
                if (!isActive && (showTutorial || e.currentTarget.hasAttribute('data-tour-highlight'))) {
                  e.preventDefault();
                  setShowTutorial(!showTutorial);
                } else setShowTutorial(false);
              } : onNavigate}
              aria-expanded={single ? undefined : expanded}
              aria-current={single && isActive ? 'page' : undefined}
              className={`${ROW} ${isActive ? ON : OFF}`}
            >
              <Icon name={g.id} size={23} />
              <span className="flex-1 truncate">{t(g.labelKey)}</span>
              {single && lockedPath(g.children[0].to) && lock}
              {expanded && (
                <Icon name={single ? "right" : "down"} size={18} />
              )}
            </Link>
            {!single && expanded && (
              <ul className="mb-1 mt-1.5 flex flex-col gap-0.5">
                {g.id === 'more' && <li>
                  <button type="button" data-tour="tutorial" onClick={() => { setShowTutorial(false); onTutorial(); }} aria-haspopup="dialog"
                    className="flex min-h-11 w-full items-center gap-2.5 rounded-xl py-2.5 pl-12 pr-4 text-[15px] font-semibold text-white/85 hover:bg-white/10 hover:text-white">
                    <span className="material-symbols-outlined text-[19px]" aria-hidden>explore</span>
                    {i18n.language.startsWith('en') ? 'Tutorial' : '튜토리얼'}
                  </button>
                </li>}
                {pathname === '/homework' && g.id === 'class' && <li>
                  <Link className="flex items-center gap-2.5 rounded-lg py-2.5 pl-12 pr-4 text-[15px] font-semibold" to="/board" state={{openClassManagement:true}} onClick={onNavigate}>
                    <span className="material-symbols-outlined text-[19px]" aria-hidden>groups</span>{t('settings.classManageTitle')}
                  </Link>
                </li>}
                {g.children.map((c) => {
                  const on = active?.child.to === c.to;
                  return (
                    <li key={c.to}>
                      <Link
                        to={c.to}
                        state={pathname === '/homework' && c.to === '/results' ? { initialView: 'stats' } : undefined}
                        onClick={onNavigate}
                        aria-current={on ? 'page' : undefined}
                        className={`flex items-center gap-2.5 rounded-[12px] py-2.5 pl-12 pr-4 font-label-md text-[15px] font-semibold transition-all ${
                          on ? 'bg-white/15 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[19px]">{c.icon}</span>
                        <span className="flex-1 truncate">{pathname === '/homework' && c.to === '/attendance'
                          ? (i18n.language.startsWith('en') ? 'Students' : '학생 관리')
                          : pathname === '/homework' && c.to === '/results' ? (i18n.language.startsWith('en') ? 'Learning reports' : '학습 리포트') : t(c.labelKey)}</span>
                        {lockedPath(c.to) && lock}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
      {hasFullAccess && <>
        <li className="mt-3 border-t border-white/15 pt-3">
          <Link to="/games" state={{gameView:'recent'}} onClick={onNavigate} className={ROW + ' ' + OFF}>
            <Icon name="clock" />{i18n.resolvedLanguage?.startsWith('en') ? 'Recently played' : '최근 게임'}
          </Link>
        </li>
        <li><Link to="/games" state={{gameView:'favorites'}} onClick={onNavigate} className={ROW + ' ' + OFF}>
          <Icon name="star" />{i18n.resolvedLanguage?.startsWith('en') ? 'Favorites' : '즐겨찾기'}
        </Link></li>
      </>}
    </ul>
  );
}
