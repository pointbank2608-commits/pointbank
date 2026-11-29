import { Fragment, useMemo } from 'react';
import { echoWordRanges } from '../../lib/homework/echoCaptions';

export default function EchoCaption({text, videoUrl, start, time}: {
  text: string; videoUrl: string; start: number; time: number;
}) {
  const ranges = useMemo(() => echoWordRanges(videoUrl, start, text), [videoUrl, start, text]);
  const tokens = text.trim().split(/\s+/);
  return <p lang="en" className="mt-3 text-center text-2xl font-bold leading-relaxed text-deep-navy">
    {!ranges ? text : tokens.map((word, index) => {
      const [from, to] = ranges[index];
      const percent = Math.max(0, Math.min(100, 100 * (time - from) / (to - from)));
      return <Fragment key={index}>{index > 0 && ' '}<span className="rounded-sm"
        style={{backgroundImage: `linear-gradient(to right, #bae6fd ${percent}%, transparent ${percent}%)`}}>{word}</span></Fragment>;
    })}
  </p>;
}
