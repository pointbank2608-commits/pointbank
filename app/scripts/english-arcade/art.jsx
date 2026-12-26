// Original vector scenery and the four members of the reef club.
import React from 'react'
export const colors=['#ff7751','#6752db','#00ac87','#efab12']
export const names=['꽃게','고래','거북','해마']
export function Buddy({i}) {
 const id=React.useId().replace(/[^a-z0-9]/gi,'')
 const coat='url(#'+id+')'
 const face=(x,y,s=1)=><g transform={`translate(${x} ${y}) scale(${s})`}>
  {[-1,1].map(d=><g key={d} transform={`translate(${23*d} 0)`}>
   <ellipse rx="6.8" ry="9.4" fill="#202348"/><circle cx="-2" cy="-3" r="2.6" fill="white"/>
   <ellipse cx={10*d} cy="12" rx="8" ry="4.7" fill="#ff7691" opacity=".8"/>
  </g>)}
  <path d="M-8 7Q0 18 8 7" fill="none" stroke="#292449" strokeWidth="3.6" strokeLinecap="round"/>
 </g>
 return <svg viewBox="0 0 200 180" aria-hidden="true">
  <defs><radialGradient id={id} cx=".38" cy=".2" r=".82">
   <stop stopColor={['#ffbf73','#ae9fff','#b4fa80','#fff58b'][i]}/><stop offset=".59" stopColor={colors[i]}/><stop offset="1" stopColor={['#e63c42','#4436a9','#008373','#fa7320'][i]}/>
  </radialGradient></defs>
  {i===0&&<>
   {[0,1].map(d=><g key={d} transform={d?'translate(200 0) scale(-1 1)':''}>
    <path d="M56 99Q29 109 27 72M60 113Q27 109 24 128M67 124Q38 132 43 146M83 134Q61 142 67 154" strokeWidth="12" strokeLinecap="round" stroke="#db383c" fill="none"/>
    <path fill={coat} d="M35 83C5 84 -3 43 19 33L33 53L39 29C65 39 63 80 35 83Z"/>
    <path d="M14 48Q10 57 18 66" stroke="#ffe0ae" strokeWidth="5" strokeLinecap="round" fill="none"/>
   </g>)}
   <rect x="42" y="58" width="116" height="87" rx="44" fill={coat}/>
   <path d="M73 71Q90 60 113 65" stroke="#ffe9bc" strokeWidth="6" strokeLinecap="round" fill="none"/>
   {face(100,100)}
  </>}
  {i===1&&<>
   <path fill={coat} d="M137 103Q166 112 168 79C145 74 147 54 151 47Q174 48 178 66Q188 55 198 64Q196 85 183 86Q176 139 122 140Z"/>
   <path d="M78 41Q75 15 58 18Q43 25 78 41M83 41Q91 8 108 21Q116 32 83 41" fill="#77eaff"/>
   <ellipse fill={coat} cx="83" cy="99" rx="72" ry="57"/>
   <path fill="#fff5e6" d="M16 120Q55 100 96 121Q125 133 144 128C118 167 40 168 16 120"/>
   <path d="M30 75Q39 59 58 57" stroke="#e1d6ff" strokeWidth="7" strokeLinecap="round" fill="none"/>
   <path fill="#4a3ebe" d="M124 101Q163 117 145 135Q123 139 114 112Z"/>
   {face(71,93,1.12)}
  </>}
  {i===2&&<>
   <ellipse cx="117" cy="99" rx="67" ry="50" fill="#096f69"/>
   <path d="M54 92Q84 16 155 57Q179 71 184 101L120 109Z" fill="#149f79"/>
   <path d="M98 47L132 43 145 64 122 85 98 75ZM149 53L174 74 179 92 133 87 153 66Z" fill="#a2dc51"/>
   <path fill="#ffe088" d="M85 116Q142 124 185 100Q177 145 110 151Z"/>
   <path d="M99 117C126 125 125 177 92 158Q69 147 87 123M151 121Q183 108 192 139Q183 151 147 141Z" fill={coat}/>
   <ellipse fill={coat} cx="67" cy="79" rx="59" ry="53"/>
   <g fill="#ecffb0"><circle cx="47" cy="51" r="6"/><circle cx="62" cy="43" r="5"/><circle cx="75" cy="50" r="4"/></g>
   {face(60,82,1.06)}
  </>}
  {i===3&&<>
   <path d="M84 40L87 5L106 23L125 9L130 36L159 42L143 60L163 77L143 85Q179 126 124 124Z" fill="#ff7661"/>
   <path d="M110 74C49 156 145 189 146 146Q144 121 126 136Q123 145 133 146Q114 161 131 110Q140 80 110 74" fill={coat}/>
   <path d="M106 101Q66 120 107 149" fill="#ffedb4"/>
   <path d="M51 79C33 14 147 8 145 67Q147 113 82 105L46 114Q28 118 28 99Q29 86 51 79" fill={coat}/>
   <path d="M115 97Q145 84 147 109Q144 131 116 115" fill="#ff9853"/>
   <path d="M66 51Q74 39 89 39" stroke="#fff9be" strokeWidth="6" strokeLinecap="round" fill="none"/>
   {face(94,70,.93)}
  </>}
 </svg>
}
function Frond({x,y,r,c,s}) {
 return <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
  <path fill={c} d="M0 0Q-75-90 -25-190Q39-127 0 0"/><path fill="#102e55" opacity=".16" d="M0 0Q-75-90 -25-190Z"/>
  <path d="M-5-45L-13-89L-32-110M-14-94L1-119" stroke="#fff" opacity=".21" strokeWidth="4" fill="none"/>
 </g>
}
export function World({land=false}){
 return <svg className="world" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 {land?<g>
  {[100,370,1150,1400].map((x,i)=><g key={x} fill="white" opacity=".68" transform={`translate(${x} ${110+i%2*90})`}><rect x="-91" width="182" height="34" rx="17"/><circle cx="-23" r="46"/><circle cx="34" r="33"/></g>)}
  <path fill="#68cdae" d="M0 291Q97 165 184 330T521 420L1128 370Q1388 100 1440 260V820H0Z"/>
  <path fill="#359d87" d="M0 363Q180 209 293 518H1139Q1353 259 1440 428V820H0Z"/>
  <path fill="#99d76c" d="M0 487Q194 430 466 552L1440 473V820H0Z"/>
 </g>:<g>
  <path fill="white" opacity=".12" d="M501 0H703L77 804H0V560ZM776 0H851L426 742ZM874 0H1040L812 713Z"/>
  {[-42,-10,17].map((y,i)=><path key={i} transform={`translate(0 ${y})`} fill="#fff" opacity=".14" d="M0 0H1440V67Q1290 118 1045 61T595 78T0 88Z"/>)}
  {Array.from({length:37},(_,i)=><g key={i} fill="white" transform={`translate(${i*137%1440} ${i*235%793})`}>
   <circle r={4+i%6*2} fillOpacity=".11" stroke="white" strokeOpacity=".44" strokeWidth="1.6"/><circle r={2+i%3} cx={-2-i%4} cy={-2-i%4} opacity=".68"/>
  </g>)}
  {[0,1].map(j=><g key={j} transform={j?'translate(1440 60) scale(-1 1)':''}>
   {[0,1,2,3,4].map(i=><path key={i} transform={`translate(${42+i*48} ${200+i%2*56+i*11}) scale(${i%2?.62:.86})`} opacity=".27" fill="#124b8a" d="M0 0L-12-11V11ZM0 0Q23-26 47 0Q23 26 0 0"/>)}
  </g>)}
  <path fill="#145ba3" opacity=".5" d="M0 513Q201 494 342 671T871 719T1440 534V820H0Z"/>
 </g>}
 <path fill={land?'#49b170':'#174c96'} d="M0 625Q282 591 451 782Q655 674 915 751Q1225 592 1440 667V820H0Z"/>
 {[0,1].map(j=><g key={j} transform={j?'translate(1440 0) scale(-1 1)':''}>
  {Array.from({length:18},(_,i)=><Frond key={i} x={i*19} y={804+i%3*63} r={i%2?-29+i*1.4:26+i*1.7} c={(land?['#218463','#55cd60','#a4df43','#148164']:['#13a994','#12d9b8','#1d78c5','#2162ae'])[i%4]} s={(1.8-i*.071)*(i%3?.8:1.32)}/>)}
  {land?<g transform="translate(67 702)" fill="#ffad2c">{[0,72,144,216,288].map(a=><ellipse key={a} cy="-22" rx="16" ry="22" transform={`rotate(${a})`}/>)}<circle r="15" fill="#ffe66a"/></g>:
  <path stroke="#ff796c" strokeWidth="21" fill="none" strokeLinecap="round" d="M115 826L116 730Q97 716 101 654M112 762Q160 756 163 695M106 694Q62 698 61 647M141 749Q191 745 200 726"/>}
 </g>)}
 <path fill={land?'#146c59':'#103d83'} d="M0 776Q120 741 402 792T944 795T1440 763V820H0Z"/>
 </svg>
}
export function Serpent({path,x,y,color='#965ce9',angle=0}){
 return <g>
 <path d={path} stroke="#153b53" strokeOpacity=".24" strokeWidth="26" fill="none" strokeLinecap="round" transform="translate(1 5)"/>
 <path d={path} stroke={color} strokeWidth="23" fill="none" strokeLinecap="round"/>
 <path d={path} stroke="white" strokeWidth="15" strokeDasharray="2 25" strokeOpacity=".34" fill="none" strokeLinecap="round"/>
 <g transform={`translate(${x} ${y}) rotate(${angle})`}>
  <path d="M-22 7h-13l-8-5m8 5-7 6" fill="none" stroke="#e14c66" strokeWidth="4" strokeLinecap="round"/>
  <ellipse rx="29" ry="20" fill={color}/>
  {[-13,7].map(a=><g key={a}><circle cx={a} cy="-10" r="11" fill="white"/><circle cx={a-2} cy="-9" r="6" fill="#172958"/><circle cx={a-4} cy="-12" r="2" fill="white"/></g>)}
  <path d="M-19 6Q-8 16 5 7" fill="none" stroke="#321951" strokeWidth="3" strokeLinecap="round"/>
 </g></g>
}
