import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import BackButton from '../BackButton';
import { useAuth } from '../../context/AuthContext';
import { handoffFromLocationState, wordsFromLocationState, type WordListSheet } from '../../lib/materialsHandoff';
import { blankOutWord, chunk, makeRng, shuffled } from '../../lib/worksheetGenerators';
import { useWorksheetExamples } from '../../lib/worksheetExamples';
import type { FullCardItem } from '../../lib/types';
import './word-list-print.css';

type Direction = 'meaning' | 'spelling' | 'mixed';
const REVIEW_SIZE = 6;

function sentenceClue(card: FullCardItem) {
  const clue = blankOutWord(card.example, card.word);
  // A repeated occurrence would give away the answer.
  return clue && !blankOutWord(clue, card.word) ? clue : null;
}

export default function WordListPrintSheet({ format }: { format: WordListSheet }) {
  const { t } = useTranslation();
  const tr = (key: string) => t(`wordLists.paper.${key}`);
  const { state } = useLocation();
  const { session, academy } = useAuth();
  const source = handoffFromLocationState(state);
  const allowed = !!session?.user.id && !!academy?.id
    && source.materialsOwnerId === session.user.id && source.materialsAcademyId === academy.id;
  const cards = useMemo(() => wordsFromLocationState(allowed ? state : null), [allowed, state]);
  const fold = format === 'foldStudy';
  const review = format === 'quickReview';
  const [direction, setDirection] = useState<Direction>('meaning');
  const [pictures, setPictures] = useState(false);
  const [answerKey, setAnswerKey] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 0x100000000));
  const fillExamples = useWorksheetExamples();
  const usable = useMemo(() => cards.filter(w => w.word.trim() && w.meaning?.trim()), [cards]);
  const ordered = useMemo(() => {
    if (fold) return usable;
    const shuffledCards = shuffled(usable, makeRng(seed));
    if (!review) return shuffledCards;
    const pool = fillExamples(shuffledCards);
    const picked = pool.slice(0, REVIEW_SIZE);
    if (picked.length && !picked.some(sentenceClue)) {
      const withExample = pool.slice(REVIEW_SIZE).find(sentenceClue);
      if (withExample) picked[picked.length - 1] = withExample;
    }
    return picked;
  }, [usable, fold, review, seed, fillExamples]);
  const exampleCard = review ? ordered.find(sentenceClue) : undefined;
  const rows = ordered.map((card, index) => {
    const writeMeaning = !fold && !review && (direction === 'meaning' || (direction === 'mixed' && index % 2 === 0));
    return { card, number: index + 1, label: writeMeaning ? 'meaning' : 'spelling',
      prompt: writeMeaning ? card.word : card.meaning, answer: writeMeaning ? card.meaning : card.word,
      sentence: card === exampleCard ? sentenceClue(card) : null };
  });
  const instruction = tr(fold ? 'foldInstruction' : review ? 'reviewInstruction' : 'testInstruction');
  const sectionTitle = tr(format);
  const control = 'min-h-11 rounded-full border border-outline-variant px-4 font-label-md text-label-md';

  return <div className="word-list-print">
    <div className="no-print mb-5 space-y-3">
      <BackButton path="/wordlists" to={t('wordLists.title')} />
      <h2 className="text-2xl font-bold">{sectionTitle}</h2>
      {format === 'writtenTest' && <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 font-bold">{tr('direction')}</legend>
        {(['meaning', 'spelling', 'mixed'] as const).map(value => <label key={value}
          className={`${control} inline-flex cursor-pointer items-center gap-2 ${direction === value ? 'border-primary text-primary' : ''}`}>
          <input type="radio" name="answer-direction" checked={direction === value} onChange={() => setDirection(value)} />
          {tr(value)}
        </label>)}
      </fieldset>}
      {review && <p>{tr('reviewCount')}</p>}
      {fold && usable.some(w => w.imageUrl) && <label className="flex items-center gap-2">
        <input type="checkbox" checked={pictures} onChange={e => setPictures(e.target.checked)} />{tr('picture')}
      </label>}
      {!fold && rows.length > 0 && <label className="flex items-center gap-2">
        <input type="checkbox" checked={answerKey} onChange={e => setAnswerKey(e.target.checked)} />{tr('includeKey')}
      </label>}
      {cards.length > usable.length && <p>{t('wordLists.paper.omitted', { count: cards.length - usable.length })}</p>}
      {!rows.length && <p>{tr('empty')}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!rows.length} onClick={() => window.print()}
          className={`${control} bg-primary text-on-primary disabled:opacity-50`}>{t('materials.printButton')}</button>
        {!fold && usable.length > 1 && <button type="button" className={control} onClick={() => setSeed(n => n + 1)}>{tr('shuffle')}</button>}
      </div>
    </div>
    <div className="print-sheet mx-auto">
      {(answerKey && !fold ? [false, true] : [false]).map(keyPage =>
        chunk(rows, fold ? 8 : 10).map((group, page) => <section key={`${keyPage}-${page}`} className="vocab-paper print-board">
          <header>
            <div className="vocab-paper-meta"><span>{allowed && source.materialsSourceName}</span><span>{t('wordLists.paper.count', { count: rows.length })}</span></div>
            <h3>{sectionTitle}{keyPage && ` · ${tr('key')}`}</h3>
            {!keyPage && <><p>{instruction}</p><div className="vocab-name">{t('materials.worksheet.sheet.name')} __________________</div></>}
          </header>
          {fold ? <>
            <div className="vocab-fold">
              <div className="vocab-fold-row vocab-fold-head"><div>{tr('study')}</div><div>{tr('fold')} · {tr('recall')}</div></div>
              {group.map(({ card, number }) => <div className="vocab-fold-row print-card" key={number}>
                <div><strong>{card.word}</strong><span>{card.meaning}</span></div>
                <div>{pictures && card.imageUrl ? <img src={card.imageUrl} alt={card.meaning}
                  onError={e => { e.currentTarget.hidden = true; }} /> : null}
                  <span className={pictures && card.imageUrl ? 'picture-fallback' : ''}>{card.meaning}</span>
                  <span className="vocab-write-line" /></div>
              </div>)}
            </div>
            <p className="vocab-revisit">{tr('again')} <span className="vocab-write-line" /></p>
          </> : <ol className="vocab-questions">
            {group.map(row => <li key={row.number} className="print-card">
              <span className="vocab-number">{row.number}.</span>
              <div><small>{tr(row.label)}</small><strong>{row.prompt}</strong>{row.sentence && <p>{row.sentence}</p>}</div>
              {keyPage ? <strong>{row.answer}</strong> : <span className="vocab-write-line" />}
            </li>)}
          </ol>}
        </section>))}
    </div>
  </div>;
}
