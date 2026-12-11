import { adventureRounds, type AdventureConfig, type AdventureType } from '../adventureGames';
import type { StorybookConfig } from '../storybook';
import type { HwQuestion } from './types';

export function adventureBoard(type: AdventureType, rounds: HwQuestion[]) {
  const config: AdventureConfig = {
    version:1, words:[], sentences:[], cases:[], places:[], clues:[], missions:[],
    count:rounds.length, choices:4, speed:'slow', seconds:0, sound:true, shuffle:false,
    listening:false, detectiveMode:'choice', caseSensitive:true, punctuationSensitive:true, simpleClaw:false,
  };
  for (const q of rounds) {
    const words=q.word.trim().split(/\s+/);
    config.words.push({id:q.id,word:q.word,meaning:q.card?.meaning ?? q.prompt,tags:[]});
    config.sentences.push({id:q.id,text:q.word,tokens:words});
    if (type==='grammardetective') {
      const wrong=q.prompt.split(' ');
      const i=wrong.findIndex((w,j)=>w!==words[j]);
      const start=wrong.slice(0,i).join(' ').length+(i>0?1:0);
      const original=wrong.slice(i,i+2).join(' '), replacement=words.slice(i,i+2).join(' ');
      config.cases.push({id:q.id, incorrect:q.prompt,correct:q.word,accepted:[],explanation:q.card?.meaning ?? '',
        errors:[{id:q.id,start,end:start+original.length,replacement,choices:[original,replacement]}]});
    }
  }
  return {config, rounds:adventureRounds(type,config)};
}

function alternatives(answer:string, options:string[]) {
  const seen=new Set([answer.toLowerCase()]);
  return options.filter(value=>{
    const key=value.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0,3);
}

export function storyBoard(game:'monster'|'bridge'|'tower', rounds:HwQuestion[], index:number):StorybookConfig {
  const config:StorybookConfig={mode: game==='monster'?'vocabulary':'sentence', questions:[], start:'', steps:[],
    count:rounds.length, shuffle:false, seconds:0,sound:true,hints:false};
  if (game==='tower') {
    const tokens=rounds[index].word.trim().split(/\s+/);
    config.start=tokens[0];
    config.steps=tokens.slice(1).map((phrase,i)=>({id:String(i),phrase,sentence:tokens.slice(0,i+2).join(' '),
      position:tokens.slice(0,i+1).join(' ').length, wrong:alternatives(phrase,tokens)}));
  } else {
    config.questions=rounds.map(q=>{
      if (game==='monster') return {id:q.id,prompt:q.card?.meaning ?? q.prompt,answer:q.word,wrong:alternatives(q.word,q.choices ?? [])};
      const words=q.word.trim().split(/\s+/), answer=words[1];
      return {id:q.id,prompt:[words[0],'___',...words.slice(2)].join(' '),answer,wrong:alternatives(answer,words)};
    });
  }
  return config;
}
