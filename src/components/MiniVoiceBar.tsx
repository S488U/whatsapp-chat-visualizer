import { CornerDownRight, Pause, Play, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { formatVoiceDuration, voicePlayerStore } from '../lib/voicePlayerStore';

interface MiniVoiceBarProps {
  chatId: string;
  contactAliases?: Record<string, string>;
  onJumpToMessage: (messageId: number) => void;
}

/**
 * Authentic WhatsApp pinned voice message player bar shown right below
 * the chat header whenever a voice note is active (playing or paused).
 * Click anywhere on the info area to jump straight back to that voice note.
 */
export function MiniVoiceBar({ chatId, contactAliases, onJumpToMessage }: MiniVoiceBarProps) {
  const track = useSyncExternalStore(voicePlayerStore.subscribe, voicePlayerStore.getTrack);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const isVisible = Boolean(track && track.active && track.chatId === chatId);

  useEffect(() => {
    if (!isVisible || !track) return;
    let rafId: number | null = null;

    const update = () => {
      const cur = voicePlayerStore.getCurrentTime();
      const dur = voicePlayerStore.getDuration() || track.duration;
      const pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;
      barRef.current?.style.setProperty('--wa-mini-progress', `${pct}%`);
      const sec = Math.floor(cur);
      setElapsedSec((prev) => (prev === sec ? prev : sec));

      if (track.playing) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isVisible, track]);

  if (!isVisible || !track) return null;

  return (
    <div
      ref={barRef}
      className="relative h-[46px] px-2.5 sm:px-4 flex items-center gap-2 border-b shrink-0 z-10 select-none"
      style={{
        backgroundColor: 'var(--wa-subheader-bg)',
        borderColor: 'var(--wa-border)',
        '--wa-mini-progress': '0%',
      } as React.CSSProperties}
      role="region"
      aria-label={`Playing voice message from ${track.senderName}`}
    >
      {/* Play / Pause */}
      <button
        type="button"
        onClick={() => voicePlayerStore.toggleCurrentPlayPause()}
        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 hover:bg-black/10 transition-colors cursor-pointer"
        style={{ color: 'var(--wa-text-primary)' }}
        aria-label={track.playing ? 'Pause voice message' : 'Resume voice message'}
        title={track.playing ? 'Pause' : 'Play'}
      >
        {track.playing ? (
          <Pause className="w-[18px] h-[18px] fill-current" />
        ) : (
          <Play className="w-[18px] h-[18px] fill-current translate-x-[1px]" />
        )}
      </button>

      {/* Clickable Jump Area */}
      <button
        type="button"
        onClick={() => onJumpToMessage(track.messageId)}
        className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left py-1 px-1.5 rounded-md hover:bg-black/5 transition-colors cursor-pointer group"
        title="Jump to this voice message"
      >
        <div className="min-w-0">
          <div className="text-[13px] font-medium truncate leading-tight flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: track.senderColor }}
            />
            <span className="truncate">
              {contactAliases?.[track.senderName]?.trim() || track.senderName}
            </span>
            <span className="text-[11px] font-normal opacity-65 shrink-0 hidden sm:inline">
              • Voice message
            </span>
          </div>
          <div
            className="text-[11px] tabular-nums leading-tight mt-0.5 flex items-center gap-1"
            style={{ color: 'var(--wa-text-secondary)' }}
          >
            <span>{formatVoiceDuration(elapsedSec)}</span>
            {track.duration > 0 && (
              <>
                <span>/</span>
                <span>{formatVoiceDuration(track.duration)}</span>
              </>
            )}
          </div>
        </div>

        <span
          className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0 opacity-75 group-hover:opacity-100"
          style={{ color: 'var(--wa-teal)' }}
        >
          <CornerDownRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Jump</span>
        </span>
      </button>

      {/* Speed Toggle */}
      <button
        type="button"
        onClick={() => voicePlayerStore.cycleSpeed()}
        className="px-2 h-6 rounded-full text-[11px] font-bold tracking-tight shrink-0 transition-colors cursor-pointer"
        style={{
          backgroundColor: 'var(--wa-input-bg)',
          color: 'var(--wa-text-primary)',
        }}
        title="Change playback speed"
        aria-label={`Playback speed ${track.speed}x`}
      >
        {track.speed}x
      </button>

      {/* Dismiss / Stop */}
      <button
        type="button"
        onClick={() => voicePlayerStore.stop()}
        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:bg-black/10 transition-colors cursor-pointer"
        style={{ color: 'var(--wa-text-secondary)' }}
        aria-label="Stop and close voice player"
        title="Close player"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Ultra-thin smooth 60fps progress rail */}
      <span
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] will-change-[width]"
        style={{
          width: 'var(--wa-mini-progress, 0%)',
          backgroundColor: 'var(--wa-voice-dot)',
        }}
      />
    </div>
  );
}
