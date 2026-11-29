import { useState } from 'react';
import { studentBooks, type ReadingLevel } from '../../data/studentBooks';

const shelves: { level: ReadingLevel; en: string }[] = [
  { level: '파닉스', en: 'Phonics' },
  { level: '첫 그림책', en: 'First picture books' },
  { level: '혼자 읽기', en: 'Independent reading' },
  { level: '중등 리딩', en: 'Middle school reading' },
];

export default function StudentBookshelf({ en }: { en: boolean }) {
  const [level, setLevel] = useState<ReadingLevel>('파닉스');
  const books = studentBooks.filter(book => book.level === level);
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-2">
      {shelves.map(shelf => <button type="button" key={shelf.level} aria-pressed={level === shelf.level}
        className="min-h-12 rounded-xl border border-sky-200 bg-white font-bold aria-pressed:bg-blue-700 aria-pressed:text-white"
        onClick={() => setLevel(shelf.level)}>{en ? shelf.en : shelf.level}</button>)}
    </div>
    {books.length ? <ul className="grid grid-cols-2 gap-3">{books.map(book => <li key={book.readPath}>
      <a href={book.readPath} className="block rounded-xl border border-sky-200 p-2"><img src={book.cover} alt="" className="w-full" /><strong>{book.title}</strong></a>
    </li>)}</ul> : <p role="status" className="rounded-xl bg-sky-50 p-5">{en ? 'Books for this shelf are being prepared.' : '이 레벨의 영어책을 준비하고 있어요.'}</p>}
  </div>;
}
