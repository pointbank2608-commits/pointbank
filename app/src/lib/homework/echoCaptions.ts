import { extractYoutubeId } from '../youtube';
import alignedLines from '../../data/homeworkEchoWordRanges.json';

/** The catalogue ranges come from the original episode audio, decoded at 16 kHz
 * and aligned offline using Whisper base word timestamps. Only complete word
 * sequences matching the teaching transcript are included. Each pair is the
 * word's estimated acoustic start and end in seconds on the original video's clock.
 * Require the same recording, cue and transcript before using an acoustic alignment.
 * Older assignments resolve through the same lookup without rewriting their content. */
export function echoWordRanges(videoUrl: string, start: number, text: string): number[][] | undefined {
  const videoId = extractYoutubeId(videoUrl);
  const tokens = text.trim().split(/\s+/);
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const line = alignedLines.find(row => row.videoId === videoId && Math.abs(start - row.start) < .25
    && row.words.length === tokens.length && row.words.every((word, i) => word === normalize(tokens[i])));
  return line?.ranges;
}
