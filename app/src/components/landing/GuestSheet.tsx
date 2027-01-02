import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { GuestRow } from '../../lib/guestWords';
import Icon from '../DiscoveryIcon';

export default function GuestSheet({rows,en}:{rows:GuestRow[];en:boolean}) {
  const [writeEnglish,setWriteEnglish]=useState(false);
  const [key,setKey]=useState(false);
  const labels = en ? ['Write meanings','Write words'] : ['뜻 쓰기','영어 쓰기'];
  const title = labels[Number(writeEnglish)];
  function sheet(answers:boolean) {
    return <article className="guest-page">
      <header><strong>Word Quiz</strong><span>{en?'Name':'이름'} __________________</span></header>
      <h2>{title}{answers && (en?' · Answer key':' · 정답지')}</h2>
      <p>{writeEnglish?(en?'Write the English word for each meaning.':'뜻을 보고 알맞은 영어 단어를 쓰세요.'):(en?'Write the meaning of each word.':'영어 단어를 보고 뜻을 쓰세요.')}</p>
      <ol>{rows.map(({word,meaning},i)=><li key={i}>
        <span>{String(i+1).padStart(2,'0')}</span><b>{writeEnglish?meaning:word}</b>
        <span>{answers && (writeEnglish?word:meaning)}</span>
      </li>)}</ol>
      <footer>수업뚝딱 · classddak.com</footer>
    </article>;
  }
  const pages = <>{sheet(false)}{key && sheet(true)}</>;
  return <>
    <div className="guest-controls">
      <div>{labels.map((label,i)=><button type="button" key={label} aria-pressed={writeEnglish===!!i} onClick={()=>setWriteEnglish(!!i)}>{label}</button>)}</div>
      <label><input type="checkbox" checked={key} onChange={e=>setKey(e.target.checked)}/>{en?'Include key':'정답지 포함'}</label>
      <button type="button" className="guest-print" onClick={()=>window.print()}><Icon name="materials" size={18}/>{en?'Print / PDF':'인쇄 / PDF'}</button>
    </div>
    <div className="guest-pages">{pages}</div>
    {createPortal(<div className="guest-print-only" aria-hidden="true">{pages}</div>,document.body)}
  </>;
}
