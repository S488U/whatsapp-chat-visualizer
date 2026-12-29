import { Mic, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useMediaUrl } from '../hooks/useMediaUrl';
import type { MediaStore } from '../lib/types';
import { formatVoiceDuration, voicePlayerStore } from '../lib/voicePlayerStore';
import { DoubleTick, getInitials } from './WhatsAppGlyphs';

const BAR_COUNT = 34;

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

function deterministicPeaks(seed: string): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const rand = (Math.abs(h) % 1000) / 1000;
    const envelope = Math.sin((i / (BAR_COUNT - 1)) * Math.PI) * 0.4 + 0.6;
    bars.push(Math.max(0.18, Math.min(1, (0.2 + rand * 0.8) * envelope)));
  }
  return bars;
}

async function decodePeaks(
  mediaStore: MediaStore,
  zipPath: string,
): Promise<{ peaks: number[]; duration: number } | null> {
  const cached = mediaStore.waveformCache.get(zipPath);
  if (cached) return cached;
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    const buffer = await mediaStore.getArrayBuffer(zipPath);
    if (!buffer) return null;
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    const channel = decoded.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channel.length / BAR_COUNT));
    const rawPeaks: number[] = [];
    let maxVal = 0.01;
    for (let i = 0; i < BAR_COUNT; i++) {
      let sum = 0;
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      for (let j = start; j < end; j++) {
        const amp = Math.abs(channel[j]);
        if (amp > sum) sum = amp;
      }
      rawPeaks.push(sum);
      if (sum > maxVal) maxVal = sum;
    }
    const peaks = rawPeaks.map((p) => Math.max(0.16, p / maxVal));
    const result = { peaks, duration: decoded.duration };
    mediaStore.waveformCache.set(zipPath, result);
    return result;
  } catch {
    return null;
  }
}

interface VoiceNoteBubbleProps {
  chatId: string;
  messageId: number;
  mediaStore: MediaStore;
  zipPath: string;
  filename: string;
  senderName: string;
  senderColor: string;
  isOutgoing: boolean;
  timeLabel: string;
}

export function VoiceNoteBubble({
  chatId,
  messageId,
  mediaStore,
  zipPath,
  filename,
  senderName,
  senderColor,
  isOutgoing,
  timeLabel,
}: VoiceNoteBubbleProps) {
  const { url, loading } = useMediaUrl(mediaStore, zipPath);
  const track = useSyncExternalStore(voicePlayerStore.subscribe, voicePlayerStore.getTrack);

  const isCurrent = Boolean(
    track && track.chatId === chatId && track.messageId === messageId,
  );
  const playing = isCurrent && Boolean(track?.playing);
  const active = isCurrent && Boolean(track?.active);
  const speed = isCurrent ? (track?.speed ?? 1) : 1;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const fallbackPeaks = useMemo(() => deterministicPeaks(filename), [filename]);

  const [peaks, setPeaks] = useState<number[]>(
    () => mediaStore.waveformCache.get(zipPath)?.peaks ?? fallbackPeaks,
  );
  const [duration, setDuration] = useState<number>(
    () => mediaStore.waveformCache.get(zipPath)?.duration ?? 0,
  );
  const [displaySec, setDisplaySec] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);

  const paintProgress = useCallback((ratio: number) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    trackRef.current?.style.setProperty('--wa-progress', `${clamped * 100}%`);
  }, []);

  // Decode waveform + duration gently on idle
  useEffect(() => {
    let mounted = true;
    const cached = mediaStore.waveformCache.get(zipPath);
    if (cached) {
      setPeaks(cached.peaks);
      setDuration(cached.duration);
      return;
    }
    const timer = window.setTimeout(() => {
      decodePeaks(mediaStore, zipPath).then((res) => {
        if (mounted && res) {
          setPeaks(res.peaks);
          setDuration((prev) => prev || res.duration);
        }
      });
    }, 60);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, [mediaStore, zipPath]);

  // Keep 60fps clipped waveform perfectly synced with the persistent voicePlayerStore
  useEffect(() => {
    if (!isCurrent || !active) {
      if (!draggingRef.current) {
        paintProgress(0);
        setDisplaySec(0);
      }
      return;
    }

    let rafId: number | null = null;
    const sync = () => {
      if (!draggingRef.current) {
        const cur = voicePlayerStore.getCurrentTime();
        const dur = voicePlayerStore.getDuration() || duration;
        if (dur > 0) {
          paintProgress(cur / dur);
          const sec = Math.floor(cur);
          setDisplaySec((prev) => (prev === sec ? prev : sec));
        }
      }
      if (playing) {
        rafId = requestAnimationFrame(sync);
      }
    };
    sync();
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isCurrent, active, playing, duration, paintProgress]);

  const handleTogglePlay = () => {
    if (!url) return;
    voicePlayerStore.toggleTrack({
      chatId,
      messageId,
      zipPath,
      senderName,
      senderColor,
      url,
      duration,
    });
  };

  const ratioFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const commitSeek = (ratio: number) => {
    if (!url) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    paintProgress(clamped);
    const dur = (isCurrent ? voicePlayerStore.getDuration() : 0) || duration;
    if (dur > 0) setDisplaySec(Math.floor(clamped * dur));
    voicePlayerStore.seekToRatio(clamped, {
      chatId,
      messageId,
      zipPath,
      senderName,
      senderColor,
      url,
      duration,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!url) return;
    e.preventDefault();
    draggingRef.current = true;
    setScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    commitSeek(ratioFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    commitSeek(ratioFromClientX(e.clientX));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setScrubbing(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const effectiveDuration = (isCurrent && track?.duration) || duration;

  const avatarSlot = !active ? (
    <div className="relative shrink-0">
      <div
        className="w-11 h-11 rounded-full flex items-center justify-center text-white text-sm font-semibold shadow-xs"
        style={{ backgroundColor: senderColor }}
      >
        {getInitials(senderName)}
      </div>
      <span
        className="absolute -bottom-0.5 -left-0.5 w-[18px] h-[18px] rounded-full flex items-center justify-center"
        style={{
          backgroundColor: isOutgoing ? 'var(--wa-bubble-out)' : 'var(--wa-bubble-in)',
          color: 'var(--wa-voice-mic)',
        }}
      >
        <Mic className="w-3 h-3 stroke-[2.4]" />
      </span>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => voicePlayerStore.cycleSpeed()}
      className="shrink-0 w-11 h-7 rounded-full text-[11.5px] font-bold tracking-tight transition-colors cursor-pointer"
      style={{
        backgroundColor: isOutgoing ? 'var(--wa-bubble-out-inner)' : 'var(--wa-bubble-in-inner)',
        color: 'var(--wa-text-primary)',
      }}
      title="Change playback speed"
      aria-label={`Playback speed ${speed}x`}
    >
      {speed}x
    </button>
  );

  const barHeights = useMemo(() => peaks.map((h) => `${Math.round(h * 22)}px`), [peaks]);

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 w-[min(272px,74vw)] sm:w-[306px] py-1 px-0.5 sm:px-1 select-none">
      {isOutgoing && avatarSlot}

      <button
        type="button"
        onClick={handleTogglePlay}
        disabled={!url || loading}
        className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full transition-opacity hover:opacity-80 disabled:opacity-40 cursor-pointer"
        style={{ color: isOutgoing ? 'var(--wa-text-meta-out)' : 'var(--wa-text-secondary)' }}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? (
          <Pause className="w-[22px] h-[22px] fill-current" />
        ) : (
          <Play className="w-[22px] h-[22px] fill-current translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div
          ref={trackRef}
          className="relative h-7 cursor-pointer touch-none flex items-center"
          style={{ '--wa-progress': '0%' } as React.CSSProperties}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="slider"
          aria-label="Voice message progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={displaySec}
          tabIndex={0}
          onKeyDown={(e) => {
            if (!effectiveDuration) return;
            const cur = isCurrent
              ? voicePlayerStore.getCurrentTime() / effectiveDuration
              : displaySec / effectiveDuration;
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              commitSeek(cur + 0.08);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              commitSeek(cur - 0.08);
            }
          }}
        >
          <div className="w-full flex items-center gap-[2px] pointer-events-none">
            {barHeights.map((height, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full"
                style={{
                  height,
                  backgroundColor: isOutgoing
                    ? 'var(--wa-voice-bar-unplayed-out)'
                    : 'var(--wa-voice-bar-unplayed)',
                }}
              />
            ))}
          </div>

          <div
            className="absolute inset-0 flex items-center gap-[2px] pointer-events-none will-change-[clip-path]"
            style={{
              clipPath: 'inset(0 calc(100% - var(--wa-progress, 0%)) 0 0)',
            }}
          >
            {barHeights.map((height, idx) => (
              <span
                key={idx}
                className="flex-1 rounded-full"
                style={{
                  height,
                  backgroundColor: 'var(--wa-voice-bar-played)',
                }}
              />
            ))}
          </div>

          <span
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full pointer-events-none shadow-sm transition-transform duration-100 will-change-[left] ${
              scrubbing ? 'w-[14px] h-[14px] scale-110' : 'w-[11px] h-[11px]'
            }`}
            style={{
              left: 'var(--wa-progress, 0%)',
              backgroundColor: 'var(--wa-voice-dot)',
            }}
          />
        </div>

        <div
          className="flex items-center justify-between text-[11px] leading-none"
          style={{ color: isOutgoing ? 'var(--wa-text-meta-out)' : 'var(--wa-text-meta)' }}
        >
          <span className="tabular-nums">
            {active ? formatVoiceDuration(displaySec) : formatVoiceDuration(effectiveDuration)}
          </span>
          <span className="flex items-center gap-1 tabular-nums">
            {timeLabel}
            {isOutgoing && <DoubleTick className="w-[15px] h-[10px]" />}
          </span>
        </div>
      </div>

      {!isOutgoing && avatarSlot}
    </div>
  );
}
