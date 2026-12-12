import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import i18next from 'i18next';
import {I18nextProvider} from 'react-i18next';
import TtukttakVocaPage from '../../src/pages/TtukttakVocaPage';
import {VocaStudyReference} from '../../src/components/voca/VocaWordDetails';
import FrequentWordPanel from '../../src/components/homework/teacher/FrequentWordPanel';
import {frequentMaterials,type CatalogueMaterial} from '../../src/lib/homework/materialSources';
import type {ContentSelection} from '../../src/lib/homework/materialSelection';
import '../../src/tailwind.css';
void i18next.init({lng:'ko',fallbackLng:'ko',resources:{ko:{translation:{}}},interpolation:{escapeValue:false}});
function Panel(){
 const [rows,setRows]=useState<CatalogueMaterial[]>([]),[view,setView]=useState<{school:'elementary'|'middle'|'high';band:string}>({school:'elementary',band:'lv1'}),[selected,setSelected]=useState<Record<string,ContentSelection>>({});
 useEffect(()=>{void fetch('/__bank').then(r=>r.json()).then(bank=>setRows(frequentMaterials(bank)));},[]);
 return <main style={{padding:24}}><FrequentWordPanel rows={rows} view={view} onView={setView} selected={selected} onChoose={row=>setSelected(old=>{const n={...old},key='frequent/'+row.id;if(n[key])delete n[key];else n[key]={};return n;})} next={<button type="button">다음 단계</button>} status={null} en={false}/></main>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nextProvider i18n={i18next}><MemoryRouter>{location.search.includes('panel')?<Panel/>:location.search.includes('reference')?<VocaStudyReference word="about" meaning="~에 대하여"/>:<TtukttakVocaPage/>}</MemoryRouter></I18nextProvider></React.StrictMode>);
