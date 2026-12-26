import React from 'react'
import {Buddy,Serpent} from './art'

export default function Thumb({memory}){
 return <svg viewBox="0 0 300 100" width="100%" height="100%" aria-hidden="true">
  {memory?<g>
   <path d="M0 76Q68 40 171 81T300 60V100H0Z" fill="#315ee7" opacity=".24"/>
   {[[12,42,6],[87,19,4],[196,25,8],[282,66,7],[291,50,3]].map(([x,y,r])=>
    <circle key={x} cx={x} cy={y} r={r} fill="white" fillOpacity=".18" stroke="white" strokeWidth="2"/>)}
   {[0,2,1].map(i=><svg key={i} x={6+91*i} y={i===1?0:14} width={i===1?112:96} height={i===1?100:86}><Buddy i={i}/></svg>)}
  </g>:<g>
   <g transform="translate(74 6) rotate(31)" fill="none" strokeLinecap="round">
    {['#a8561b','#ffd35b'].map((stroke,i)=><path key={stroke} d="M0 0v98M28 0v98M0 11h28M0 30h28M0 49h28M0 68h28M0 87h28" stroke={stroke} strokeWidth={i?6:10}/>)}
   </g>
   <Serpent path="M125 31C182 3 217 34 178 46S96 74 188 81" x={125} y={31}/>
   <g transform="translate(215 26) rotate(-13 30 30)">
    <rect width="60" height="65" rx="13" fill="#a4c3eb"/><rect width="60" height="59" rx="13" fill="white"/>
    {[[14,14],[46,14],[30,30],[14,46],[46,46]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="5.5" fill="#253662"/>)}
   </g>
  </g>}
 </svg>
}
