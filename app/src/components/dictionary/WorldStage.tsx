import {useId,useState} from 'react';
import {useTranslation} from 'react-i18next';
import type {SceneTarget} from '../../lib/dictionaryScenes';
import {motionFor,pieceFor,WORLD_SIZE,type World} from '../../lib/wordWorlds';

export function Reaction({motion,word,item}:{motion:World['motion'];word:string;item?:SceneTarget}){
 const kind=motionFor(word,motion);
 const vehicle=item&&kind==='drive'&&pieceFor(item.entry);
 const labSymbols:Record<string,string>={freeze:'❄',ice:'❄',heat:'♨',temperature:'♨',melt:'◌',boil:'○',bubble:'○',power:'ϟ',electricity:'ϟ',energy:'ϟ',light:'☀',sunlight:'☀',reflect:'☀',gravity:'↓',motion:'➜',accelerate:'➜',rotate:'↻',water:'◉',atom:'⚛',plant:'❀'};
 const symbol=labSymbols[word]??(kind==='music'?'♫':kind==='pulse'?'♥':kind==='drive'?'➜':kind==='breeze'?'❋':kind==='swim'?'○':kind==='party'?'★':kind==='write'?'✎':'✦');
 return <span className="dsg-reaction" data-motion={kind} aria-hidden="true">
  <i>{symbol}</i><i>{symbol}</i><i>{symbol}</i>
  {vehicle&&<span className="dsg-piece dsg-mini" style={vehicle}/>}

  {kind==='fly'&&<svg viewBox="0 0 100 100" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round">
    <path d="M3 39Q10 56 23 59M1 50Q8 63 19 65 M97 39Q90 56 77 59M99 50Q92 63 81 65"/>
  </svg>}
 </span>;
}

const paint=new Map(Object.entries({
 black:'#292839',blue:'#1664e8',brown:'#874624',gold:'#e4a312',gray:'#9699a1',green:'#13a04e',pink:'#ff80b8',
 red:'#e32228',silver:'#c8d7e0',white:'#fff',yellow:'#ffdb0d',purple:'#9134ce',violet:'#7541dd',golden:'#ffc335',
 beige:'#e2cba6',navy:'#13295c','sky blue':'#6aceff','light blue':'#addfff','dark blue':'#123697',
 'light green':'#98ec83','dark green':'#005929',turquoise:'#18d5c5',mint:'#82e7c1',coral:'#ff795f',
 orange:'#ff8c11',peach:'#ffb797',cream:'#fff2cb',grey:'#929599'
}));
const shapes=new Map(Object.entries({
 square:'M14 14H86V86H14Z',rectangle:'M5 23H95V77H5Z',triangle:'M50 8L94 87H6Z',
 oval:'M7 50A43 30 0 1 0 93 50A43 30 0 1 0 7 50',diamond:'M50 5L88 50L50 95L12 50Z',
 pentagon:'M50 6L95 39L78 90H22L5 39Z',hexagon:'M28 12H72L94 50L72 88H28L6 50Z',
 octagon:'M33 9H67L91 33V67L67 91H33L9 67V33Z',dot:'M31 50A19 19 0 1 0 69 50A19 19 0 1 0 31 50',
 arrow:'M8 40H55V18L94 50L55 82V60H8Z',round:'M8 50A42 42 0 1 0 92 50A42 42 0 1 0 8 50',
 heart:'M50 89Q-11 40 15 19Q31 5 50 24Q69 5 85 19Q111 40 50 89Z'
}));
const digits=new Map('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w,i)=>[w,i>20?(i-18)*10:i]));

function ClayShape({path,color}:{path:string;color:string}){
 const key=useId();
 return <svg className="dsg-piece" viewBox="0 0 100 100" aria-hidden="true">
  <defs><linearGradient id={key} x2=".36" y2="1">
   <stop stopColor="white" stopOpacity=".5"/><stop offset=".45" stopColor="white" stopOpacity="0"/>
   <stop offset="1" stopColor="black" stopOpacity=".12"/>
  </linearGradient></defs>
  <g strokeLinejoin="round" strokeWidth="4" stroke={color} fill={color}>
   <path d={path} transform="translate(0 5)" style={{filter:'brightness(.7)'}}/>
   <path d={path}/><path d={path} stroke="none" fill={'url(#'+key+')'}/>
  </g>
 </svg>;
}

function Treasure({item,world}:{item:SceneTarget;world:World}){
 const {entry}=item;
 const [broken,setBroken]=useState(false);
 const ink=world.motif==='paint'&&paint.get(entry.word);
 if(ink)return <ClayShape color={ink} path="M49 8Q54 5 60 18C71 34 87 51 81 69C72 98 27 98 19 68C13 48 37 27 49 8Z"/>;
 const path=world.category==='모양'&&shapes.get(entry.id);
 if(path)return <ClayShape path={path} color={['#f3754a','#17baaa','#627deb','#f9ad22'][entry.id.length%4]}/>;
 const digit=world.category==='숫자/시간'?digits.get(entry.id):undefined;
 if(digit!==undefined)return <span aria-hidden="true" className="dsg-digit">{digit}</span>;
 const piece=pieceFor(entry);
 if(piece)return <span className="dsg-piece" style={piece}/>;
 if(!entry.image_url||broken)return <svg className="dsg-piece" viewBox="0 0 120 104" aria-hidden="true">
  <path fill="#166397" d="M4 17 Q32 7 60 21 Q88 7 116 17 V91 Q88 83 60 99 Q32 83 4 91Z"/>
  <path fill="#fff6dc" d="M9 11 Q34 4 60 17 Q86 4 111 11 V82 Q86 74 60 91 Q34 74 9 82Z"/>
  <path stroke="#ddc29d" fill="none" strokeWidth="3" d="M60 17V90 M18 29Q34 26 50 33 M18 42Q34 39 50 46 M18 55Q34 52 50 59 M70 33Q86 26 102 29 M70 46Q86 39 102 42 M70 59Q86 52 102 55"/>
  <path fill="#ed794a" d="M82 10L94 8V36L88 31L82 38Z"/>
 </svg>;
 const motif=['숙어','표현'].includes(entry.part_of_speech)?'speech':world.motif;
 return <span className={'dsg-holder is-'+motif}>
  <img src={entry.image_url} onError={()=>setBroken(true)} draggable={false} alt=""/>
 </span>;
}

// Local positions keep a partially filled last scene centred. Quiz uses the same
// page, neighbours and coordinates even when practising just the missed entries.
function slot(index:number,count:number){
 const back=count<=3?count:Math.ceil(count/2);
 const front=index>=back;
 const n=front?count-back:back;
 const col=front?index-back:index;
 const step=front?32:29;
 return {left:(50+(col-(n-1)/2)*step+(count<=3?0:front?2:-2))+'%',
  top:((count<=3?62:front?78:43)+(col===1?(front?-1.5:1.5):0))+'%',
  width:(count===1?31:count<=3?25:front?22:20)+'%'};
}

type Props={
 world:World; items:SceneTarget[]; page:number; selected?:SceneTarget;
 visited:Set<string>; quiz:boolean; effect:number; choose:(s:SceneTarget)=>void;
};
export function WorldStage({world,items,page,selected,visited,quiz,effect,choose}:Props){
 const {t,i18n}=useTranslation();
 const start=quiz&&selected?Math.floor(items.indexOf(selected)/WORLD_SIZE)*WORLD_SIZE:page*WORLD_SIZE;
 const group=items.slice(start,start+WORLD_SIZE);
 const name=i18n.language.startsWith('ko')?world.ko:world.en;
 return <div className="dsg-world" style={world.background} role="group" aria-label={name}>
  {group.map((item,index)=>{
   const active=item.id===selected?.id;
   const playing=active&&!quiz&&effect>0;
   const content=<>
    <span className="dsg-shadow"/>
    <span className="dsg-figure" key={playing?effect:0} data-motion={playing?motionFor(item.entry.word,world.motion):undefined}>
     <Treasure item={item} world={world}/>
     {playing&&<Reaction motion={world.motion} word={item.entry.word}/>}
    </span>
    {active&&<span className="dsg-ring" aria-hidden="true"/>}
    {!quiz&&(world.category!=='숫자/시간'||visited.has(item.id))&&<small aria-hidden="true">{visited.has(item.id)?'✓':index+1}</small>}
   </>;
   const props={className:'dsg-treasure'+(active?' is-selected':''),style:slot(index,group.length)};
   return quiz?<div {...props} key={item.id} aria-hidden="true">{content}</div>
    :<button {...props} type="button" key={item.id} data-card={item.entry.id} aria-pressed={active}
      aria-label={t('dictionaryScene.spot',{number:index+1})+' · '+item.entry.meaning}
      onClick={()=>choose(item)}>{content}</button>;
  })}
 </div>;
}
