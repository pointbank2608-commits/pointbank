import PlainTeachingVideo from '../PlainTeachingVideo';
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { HwItem } from "../../lib/homework/types";
import { useHomeworkRecording } from "./useHomeworkRecording";
import HomeworkMicrophone from "./HomeworkMicrophone";
import {SpeakingControls} from './SpeechFeedback';
import { useSpeechChoice } from './useSpeechChoice';
import MaterialStudyCard from "./MaterialStudyCard";
import {
  extractYoutubeId,
  loadYoutubeIframeApi,
  type YoutubePlayer,
} from "../../lib/youtube";
import { playLessonAudio } from './listeningAudio';
import type { SensorAction } from "../../lib/learningSensors/core";
import type { RunnerApi } from "./runnerTypes";

const btn =
  "min-h-14 rounded-2xl bg-[#3b5bdb] px-5 py-3 text-lg font-bold text-white disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-white";
type Props = {
  navigation?:import('./WordNavigation').WordNavigation;
  item: HwItem; api: RunnerApi; preview: boolean; previewHidden?: boolean;
  onSensor?: (action: SensorAction) => void;
  onDone: (meta: Record<string, unknown>) => Promise<void>;
};

export default function BlockActivity(props: Props) {
  if (props.item.config.block?.method?.startsWith("material:")) return <MaterialStudyCard {...props} />;
  return <LegacyBlockActivity {...props} />;
}
function LegacyBlockActivity({
  item,
  api,
  preview,
  previewHidden = false,
  onDone,
  onSensor,
}: Props) {
  const { i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const l = useCallback(
    (ko: string, english: string) => (en ? english : ko),
    [en],
  );
  const storedBlock = item.config.block!;
  const b = storedBlock.practiceSpeaking ? { ...storedBlock, type: "speak" as const } : storedBlock;
  const cache = api.cacheScope ? `${api.cacheScope}:${item.id}` : "";
  const [recovery] = useState(() => {
    try {
      return cache && !preview
        ? JSON.parse(localStorage.getItem(`hw.block.${cache}`) || "{}")
        : {};
    } catch {
      return {};
    }
  });
  const [response, setResponse] = useState<string>(
    typeof recovery.response === "string" ? recovery.response : "",
  );
  const [hints, setHints] = useState<number>(Number(recovery.hints) || 0);
  const [listens, setListens] = useState<number>(Number(recovery.listens) || 0);
  const [stage, setStage] = useState<number>(
    preview&&previewHidden&&b.stages.includes("hidden") ? b.stages.indexOf("hidden") : Math.min(Number(recovery.stage) || 0, b.stages.length),
  );
  const [repeated, setRepeated] = useState<number>(
    Number(recovery.repeated) || 0,
  );
  const [showHint, setShowHint] = useState(false);
  const [watched, setWatched] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const canGrade=b.type==='speak' && b.completion==='recording' && b.autoSpeech!==false;
  const compact = b.type === 'speak' && b.completion === 'recording' && !b.videoUrl;
  const modelAudio = useRef<AbortController|null>(null);
  const [playing, setPlaying] = useState(false);
  const stopPlayback = useCallback(() => {
    modelAudio.current?.abort();
    modelAudio.current = null;
    setPlaying(false);
  }, []);
  useEffect(()=>stopPlayback,[stopPlayback]);
  const recording = useHomeworkRecording(preview ? '' : cache, canGrade ? b.text : '', 120, setError, undefined, b.acceptedSpeech,
    compact ? (b.text.trim().includes(' ') ? 'sentence' : 'word') : undefined);
  const speech = useSpeechChoice(api,canGrade,allow=>{
    if (modelAudio.current) return;
    void recording.start(undefined,allow);
  });
  const blob = recording.take?.blob;
  const url = recording.url;
  const duration = recording.take?.duration ?? 0;
  useEffect(() => {
    if (cache && !preview) {
      try {
        localStorage.setItem(
          `hw.block.${cache}`,
          JSON.stringify({ response, hints, listens, stage, repeated }),
        );
      } catch {
        setError(
          l(
            "자동 저장 실패. 이 화면을 닫지 말고 재시도하세요.",
            "Autosave failed. Stay here and retry.",
          ),
        );
      }
    }
  }, [cache, preview, response, hints, listens, stage, repeated, l]);
  async function finish() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const uploaded = b.completion === "recording" ? await recording.upload(api, item.id, preview) : null;
      const path = uploaded?.uploadedPath;
      await onDone({
        response: response.trim(),
        recording: path, speech:uploaded?.speech, submission:uploaded?.submission,
        duration,
        hints,
        listens,
        watched,
        confirmed: b.completion === "confirm",
        stages: b.stages,
        repeats: repeated,
      });
      if (cache && !preview) {
        localStorage.removeItem(`hw.block.${cache}`);
        recording.clear();
      }
    } catch {
      setError(
        l(
          "제출 또는 업로드에 실패했습니다. 녹음과 답변을 보관했으니 다시 제출하세요.",
          "Submission or upload failed. Your recording and response are kept. Retry submission.",
        ),
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  if (
    b.schemaVersion !== 1 ||
    !["study", "speak", "sentence", "video"].includes(b.type)
  )
    return (
      <p role="alert" className="p-6">
        {l(
          "지원하지 않는 블록 버전 또는 손상된 자료입니다. 선생님에게 알려 주세요.",
          "Unsupported or damaged activity. Contact your teacher.",
        )}
      </p>
    );
  const finalSpeaking = b.type === "speak" && b.method === "guided-final:speak";
  const currentStage = b.stages[stage];
  const speakingReady = finalSpeaking || b.type !== "speak" || stage >= b.stages.length;
  const guidedSpeaking = b.type === "speak" && b.guidedPractice === true;
  // 안내형 말하기: 문장을 가린 단계에서 바로 녹음할 수 있다(힌트로 문장을 열 수 있음)
  const originalRecording = b.type==='speak' && !!b.videoUrl && b.end>b.start;
  const recordReady = originalRecording || speakingReady || (guidedSpeaking && currentStage === "hidden");
  const allowed =
    (b.type !== "video" || watched) &&
    recordReady &&
    (b.completion !== "review" || !!response.trim()) &&
    (b.completion !== "recording" || !!blob);
  return (
    <div className="flex flex-1 flex-col gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {preview && (
        <p className="rounded-xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-2">
          {l(
            "미리보기 · 기록·포인트·알림 없음",
            "Preview · No records, points or notifications",
          )}
        </p>
      )}
      {b.imageUrl && (
        <img
          className="mx-auto max-h-56 max-w-full rounded-xl object-contain"
          src={b.imageUrl}
          alt={l("활동 그림", "Activity illustration")}
          onError={() =>
            setError(l("그림을 불러올 수 없습니다.", "Image unavailable."))
          }
        />
      )}
      {b.type === "speak" && !recordReady && (
        <p className="text-lg text-[#3b5bdb]">
          {stage + 1} / {b.stages.length} ·{" "}
          {l(
            currentStage === "model"
              ? "보고 따라 말해요"
              : currentStage === "hidden"
                ? "빈칸을 기억해서 말해요"
                : "그림만 보고 말해요",
            currentStage === "model"
              ? "Listen and repeat"
              : currentStage === "hidden"
                ? "Recall the hidden words"
                : "Speak from the picture",
          )}
        </p>
      )}
      {(finalSpeaking || b.type !== "speak" ||
        (currentStage !== "picture" && !speakingReady) ||
        showHint) && (
        <p className="text-center text-2xl leading-relaxed">
          {b.type === "speak" && currentStage === "hidden" && !showHint
            ? b.text
                .split(/\s+/)
                .map((w, i) => (b.hiddenWords.includes(i) ? "____" : w))
                .join(" ")
            : b.text}
        </p>
      )}
      {b.translation &&
        (finalSpeaking || guidedSpeaking || b.type !== "speak" || currentStage === "model" || showHint) && (
          <p className="text-center text-lg">{b.translation}</p>
        )}
      {b.type !== "video" && !finalSpeaking && (
        <div className="flex flex-wrap gap-2">
          {!(b.type==='speak'&&b.videoUrl) && (!guidedSpeaking || currentStage==="model" || showHint) && <button
            className={btn}
            disabled={busy || playing || recording.phase!=='idle'}
            onClick={async () => {
              if (modelAudio.current) return;
              const request = new AbortController();
              modelAudio.current = request;
              setPlaying(true);
              onSensor?.('audio');
              const played = await playLessonAudio(b.text, b.audioUrl, request.signal).catch(() => false);
              if (request.signal.aborted) return;
              modelAudio.current = null;
              setPlaying(false);
              if (played) setListens(n => n + 1);
              else setError(l("음성을 재생할 수 없습니다.", "Audio playback unavailable."));
            }}
          >
            {l("다시 듣기", "Listen again")}
          </button>}
          {b.type === "speak" && (
            <button
              className={btn}
              onClick={() => {
                if (!showHint) onSensor?.('hint');
                setHints((n) => n + 1);
                setShowHint(!showHint);
              }}
            >
              {l("힌트 보기", "Show hint")}
            </button>
          )}
        </div>
      )}
      {b.type === "speak" && !recordReady && (
        <button
          className={btn}
          onClick={() => {
            const n = repeated + 1;
            if (n >= b.repeats) {
              setStage(stage + 1);
              setRepeated(0);
              setShowHint(false);
            } else setRepeated(n);
          }}
        >
          {l("말해 봤어요", "I practised")} · {repeated + 1}/{b.repeats}
        </button>
      )}
      {originalRecording&&<div className="min-h-[320px]"><PlainTeachingVideo videoUrl={b.videoUrl} title={b.text} start={b.start} end={b.end} simple/></div>}
      {b.type === "video" && (
        <VideoSegment
          url={b.videoUrl}
          start={b.start}
          end={b.end}
          onWatched={() => setWatched(true)}
          onError={() =>
            setError(
              l(
                "영상 재생 실패 또는 접근 불가. 연결을 확인하고 다시 열거나 선생님에게 알려 주세요.",
                "Video unavailable. Check connection, reopen or contact your teacher.",
              ),
            )
          }
        />
      )}
      {b.question && <p className="text-xl font-bold">{b.question}</p>}
      {b.completion === "review" && (
        <label className="text-lg">
          {l("내 답변 · 선생님이 확인해요", "My response · Teacher review")}
          <textarea
            className="mt-2 min-h-32 w-full rounded-xl bg-white p-3 text-xl text-deep-navy"
            maxLength={2000}
            value={response}
            onChange={(e) => setResponse(e.target.value)}
          />
        </label>
      )}
      {b.completion === "recording" && recordReady && (
        <div className="relative flex flex-col gap-3 rounded-xl bg-white shadow-sm ring-1 ring-[#eadfc5] p-4">
          {compact ? <SpeakingControls recording={recording} show={canGrade && b.showSpeech!==false}
            disabled={busy || playing} autoAdvance={!playing && !speech.prompting && !error && allowed}
            onStart={speech.start} onNext={finish} onPlay={stopPlayback}/>
          : <>
            <p className={speech.settings ? "pr-9" : undefined}>{l("이 문항의 녹음은 선생님이 확인합니다. 최대 2분 · 8MB.","Submit one recording · Up to 2 minutes / 8 MB.")}</p>
            <HomeworkMicrophone recording={recording} disabled={busy || playing} onStart={speech.start} onStop={recording.stop} />
            {url && recording.phase==='idle' && <audio key={url} className="w-full" preload="metadata" src={url} controls />}
          </>}
          {!busy && recording.phase==='idle' && (!recording.take || speech.prompting) && speech.settings}
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-rose-950 p-3 text-white">
          {error}
        </p>
      )}
      {recordReady && !compact && (
        <button
          className={`${btn} mt-auto`}
          disabled={!allowed || busy || playing || recording.phase !== "idle"}
          onClick={() => void finish()}
        >
          {busy
            ? l("업로드·저장 중…", "Uploading / saving…")
            : b.completion === "watch"
              ? l("시청 완료 제출", "Submit viewing completion")
              : b.completion === "confirm"
                ? l("학습 내용을 확인했어요", "I reviewed the content")
                : l("제출하고 다음으로", "Submit and continue")}
        </button>
      )}
      {b.type === "video" && !watched && (
        <p>
          {l(
            "지정 구간을 시청한 뒤 제출할 수 있어요.",
            "Watch the selected segment before submitting.",
          )}
        </p>
      )}
    </div>
  );
}

function VideoSegment({
  url,
  start,
  end,
  onWatched,
  onError,
}: {
  url: string;
  start: number;
  end: number;
  onWatched: () => void;
  onError: () => void;
}) {
  const id = useRef(`hw-video-${crypto.randomUUID()}`);
  const callbacks = useRef({ onWatched, onError });
  callbacks.current = { onWatched, onError };
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let player: YoutubePlayer | undefined;
    let cancelled = false;
    let playing = false;
    let last = start;
    let elapsed = 0;
    let done = false;
    const seen = new Set<number>();
    const guard = setTimeout(() => {
      if (!player) callbacks.current.onError();
    }, 15000);
    void loadYoutubeIframeApi()
      .then(() => {
        if (cancelled || !window.YT) return;
        player = new window.YT.Player(id.current, {
          videoId: extractYoutubeId(url),
          playerVars: { start, end, playsinline: 1, rel: 0 },
          events: {
            onReady: () => clearTimeout(guard),
            onError: () => callbacks.current.onError(),
            onStateChange: (e: { data: number }) => {
              playing = e.data === 1;
            },
          },
        });
      })
      .catch(() => callbacks.current.onError());
    const poll = setInterval(() => {
      if (!playing || !player || done) return;
      const now = player.getCurrentTime();
      const delta = now - last;
      if (delta > 0 && delta <= 1.8 && now >= start && now <= end + 1) {
        elapsed += Math.min(delta, 1);
        seen.add(Math.floor(now));
      }
      last = now;
      // Seeking to the end cannot satisfy continuous segment coverage.
      if (
        elapsed >= (end - start) * 0.85 &&
        seen.size >= Math.max(1, Math.floor((end - start) * 0.8))
      ) {
        done = true;
        callbacks.current.onWatched();
      }
    }, 500);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearTimeout(guard);
      player?.destroy();
    };
  }, [url, start, end, retry]);
  return (
    <div>
      <div key={retry} className="aspect-video w-full" id={id.current} />
      <button
        type="button"
        className="min-h-11 underline"
        onClick={() => setRetry((v) => v + 1)}
      >
        영상 다시 연결 / Reload video
      </button>
    </div>
  );
}
