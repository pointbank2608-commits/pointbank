import { createContext, useContext, useEffect, useRef } from 'react';

// Only the student review board provides this. Classroom games keep their own controls and timing.
type ShowAnswer = (questionId:string, correct:boolean, advance:()=>void) => void;
export const HomeworkGameFeedback = createContext<ShowAnswer | null>(null);

export function useHomeworkGameFeedback() {
  return useContext(HomeworkGameFeedback);
}

export function HomeworkAdvance({advance}:{advance:()=>void}) {
  const ran=useRef(false);
  useEffect(()=>{
    if (ran.current) return;
    ran.current=true;
    advance();
  },[advance]);
  return null;
}
