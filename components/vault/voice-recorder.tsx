"use client";

import { useEffect, useRef, useState } from "react";
import { Microphone2, StopCircle, Refresh2 } from "@/components/icons";

const MAX_SECONDS = 120;
const QUEUE_KEY = "voice-queue-v1";

type State = { kind: "idle" } | { kind: "recording"; seconds: number } | { kind: "sending" } | { kind: "queued" } | { kind: "error"; message: string };

/**
 * Records one answer (up to 2 minutes, about 120KB a minute) and sends it for
 * transcription. Offline, the recording waits on this phone and goes when the
 * connection is back. Audio is never stored on our side.
 */
export type SpokenMeta = { spoken: string; polished: boolean };

/** With `polish`, what they say about an achievement comes back tidied into a clear line (D-125), with their exact words alongside. */
export function VoiceRecorder({ onText, disabled, compact = false, polish, onMicBlocked }: { onText: (text: string, meta?: SpokenMeta) => void; disabled?: boolean; compact?: boolean; polish?: { roleId?: string; role?: string }; onMicBlocked?: () => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [levels, setLevels] = useState<number[]>(Array(24).fill(0.1));
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const raf = useRef(0);
  const pending = useRef<Blob | null>(null);

  async function upload(blob: Blob) {
    setState({ kind: "sending" });
    const body = new FormData();
    body.append("audio", blob, "answer.webm");
    if (polish) {
      body.append("polish", "achievement");
      if (polish.roleId) body.append("role_id", polish.roleId);
      if (polish.role) body.append("role", polish.role);
    }
    try {
      const res = await fetch("/api/speech/transcribe", { method: "POST", body });
      const data = (await res.json()) as { ok: boolean; text?: string; spoken?: string; polished?: boolean; error?: string };
      if (!data.ok || !data.text) {
        setState({ kind: "error", message: data.error ?? "We didn't catch any words in that recording. Check the right microphone is picked, then try again, or type your answer." });
        return;
      }
      pending.current = null;
      try {
        sessionStorage.removeItem(QUEUE_KEY);
      } catch {}
      onText(data.text, data.spoken ? { spoken: data.spoken, polished: Boolean(data.polished) } : undefined);
      setState({ kind: "idle" });
    } catch {
      // Offline: keep the recording and send it when the network returns.
      pending.current = blob;
      try {
        sessionStorage.setItem(QUEUE_KEY, "1");
      } catch {}
      setState({ kind: "queued" });
    }
  }

  useEffect(() => {
    const retry = () => {
      if (pending.current) void upload(pending.current);
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      // 16kbps opus keeps a whole mock interview inside the 1.5MB session budget; speech stays clear at this rate.
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 16_000 } : { audioBitsPerSecond: 16_000 });
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        cancelAnimationFrame(raf.current);
        if (timer.current) clearInterval(timer.current);
        void upload(new Blob(chunks.current, { type: r.mimeType || "audio/webm" }));
      };
      // Live level bars so people can see the phone hears them.
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        setLevels(Array.from({ length: 24 }, (_, i) => Math.max(0.08, (data[i % data.length] ?? 0) / 255)));
        raf.current = requestAnimationFrame(tick);
      };
      tick();
      r.start();
      rec.current = r;
      let seconds = 0;
      setState({ kind: "recording", seconds });
      timer.current = setInterval(() => {
        seconds++;
        setState({ kind: "recording", seconds });
        if (seconds >= MAX_SECONDS) r.stop();
      }, 1000);
    } catch {
      setState({ kind: "error", message: "We couldn't use your microphone. Allow it in your browser settings, or type your answer." });
      onMicBlocked?.();
    }
  }

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  if (compact) {
    // A small "Say it" control that sits next to a text box; what you say lands in the box to edit.
    if (state.kind === "recording") {
      return (
        <span className="inline-flex items-center gap-2" aria-live="polite">
          <span className="size-2.5 animate-pulse rounded-full bg-flag-600" aria-hidden="true" />
          <span className="flex h-6 w-16 items-center gap-[2px]" aria-hidden="true">
            {levels.slice(0, 10).map((l, i) => (
              <span key={i} className="w-full rounded-full bg-flag-600/70" style={{ height: `${Math.round(l * 100)}%` }} />
            ))}
          </span>
          <span className="text-sm font-semibold tabular-nums text-flag-700">{mmss(state.seconds)}</span>
          <button type="button" onClick={() => rec.current?.stop()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-flag-600 px-3.5 text-sm font-semibold text-white shadow-raised transition-transform active:scale-95">
            <StopCircle size={20} variant="bulk" />
            Stop and send
          </button>
        </span>
      );
    }
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={start}
          disabled={disabled || state.kind === "sending"}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-brand-600 bg-white px-3.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-progress disabled:opacity-70"
        >
          {state.kind === "sending" ? <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : <Microphone2 size={18} variant="bulk" />}
          {state.kind === "sending" ? (polish ? "Writing it up from what you said" : "Writing down what you said") : "Say it instead"}
        </button>
        {state.kind === "error" ? (
          <span className="text-[0.8125rem] text-flag-700" role="alert">
            {state.message}
          </span>
        ) : state.kind === "queued" ? (
          <span className="text-[0.8125rem] text-care-700" role="status">
            Offline. It will send when you&apos;re back.
          </span>
        ) : null}
      </span>
    );
  }

  if (state.kind === "recording") {
    return (
      <div className="space-y-1.5" aria-live="polite">
        <div className="flex items-center gap-3 rounded-2xl bg-flag-50 p-2 pl-4">
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-flag-600" aria-hidden="true" />
          <div className="flex h-10 min-w-0 flex-1 items-center gap-[3px]" aria-hidden="true">
            {levels.map((l, i) => (
              <span key={i} className="w-full rounded-full bg-flag-600/70 transition-[height] duration-75" style={{ height: `${Math.round(l * 100)}%` }} />
            ))}
          </div>
          <span className="shrink-0 tabular-nums text-sm font-semibold text-flag-700">
            {mmss(state.seconds)} <span className="font-normal text-flag-700/70">/ 2:00</span>
          </span>
          <button
            type="button"
            onClick={() => rec.current?.stop()}
            className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-flag-600 px-4 text-sm font-semibold text-white shadow-raised transition-transform active:scale-95"
          >
            <StopCircle size={22} variant="bulk" />
            Stop and send
          </button>
        </div>
        <p className="px-1 text-xs text-ink-500">Recording. Tap Stop and send when you finish your answer.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={start}
        disabled={disabled || state.kind === "sending"}
        className="group flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/60 px-4 font-semibold text-brand-800 transition-colors hover:border-brand-400 hover:bg-brand-50 disabled:cursor-not-allowed disabled:border-ink-150 disabled:bg-ink-75 disabled:text-ink-400"
      >
        <span className="relative grid size-10 place-items-center rounded-full bg-brand-600 text-white group-disabled:bg-ink-300">
          <Microphone2 size={22} variant="bulk" />
        </span>
        {state.kind === "sending" ? "Writing down what you said" : "Tap to answer by voice"}
      </button>
      {state.kind === "queued" ? (
        <p className="flex items-center gap-2 text-[0.8125rem] text-care-700" role="status">
          <Refresh2 size={16} />
          You&apos;re offline. Your answer is saved on this phone and will send when you&apos;re back.
        </p>
      ) : null}
      {state.kind === "error" ? (
        <p className="text-[0.8125rem] text-flag-700" role="alert">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
