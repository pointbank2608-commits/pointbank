/** A visual echo of an accepted input. Never delays the game or intercepts a second touch. */
export function travelInHomework(from: Element | null, to: Element | null, word: string, mode: 'place'|'return'|'link'|'unlink'='place') {
  const board=from?.closest<HTMLElement>('.hw-native-board');
  if (!board || !from || !to || !board.contains(to) || typeof board.animate!=='function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a=from.getBoundingClientRect(), b=to.getBoundingClientRect(), root=board.getBoundingClientRect();
  const line=mode==='link'||mode==='unlink';
  const x=line?a.right:a.left+a.width/2, y=a.top+a.height/2;
  const dx=(line?b.left:b.left+b.width/2)-x, dy=b.top+b.height/2-y;
  const echo=document.createElement('span');
  echo.className=line?'hw-reaction-line':'hw-reaction-word';
  echo.setAttribute('aria-hidden','true');
  echo.style.left=x-root.left+'px'; echo.style.top=y-root.top+'px';
  if (line) {
    echo.style.width=Math.hypot(dx,dy)+'px'; echo.style.rotate=Math.atan2(dy,dx)+'rad';
    if(mode==='unlink') echo.classList.add('broken');
  } else echo.textContent=word;
  board.append(echo);
  if (mode==='place' && to.matches('[data-skin-object="bucket"]')) {
    to.animate([{translate:'0 0'},{translate:'0 4px'},{translate:'0 0'}],{duration:220,delay:190});
  }
  const start={transform:line?'scaleX(0)':'translate(-50%,-50%) scale(.85)'};
  const end={transform:line?'scaleX(1)':`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.9)`};
  const frames=mode==='return'||mode==='unlink'?[start,end,start]:[start,end,{...end,opacity:0}];
  const animation=echo.animate(frames,{duration:mode==='return'?480:380,easing:'ease-out'});
  animation.onfinish=animation.oncancel=()=>echo.remove();
}
