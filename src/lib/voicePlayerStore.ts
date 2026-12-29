export interface ActiveVoiceTrack {
  chatId: string;
  messageId: number;
  zipPath: string;
  senderName: string;
  senderColor: string;
  url: string;
  duration: number;
  playing: boolean;
  speed: 1 | 1.5 | 2;
  /** True once audio has started/seeked so the mini bar & speed pill stay visible while paused */
  active: boolean;
}

const SPEEDS: ReadonlyArray<1 | 1.5 | 2> = [1, 1.5, 2];

type Listener = () => void;
type NextTrackResolver = (
  current: ActiveVoiceTrack,
) => Promise<{
  chatId: string;
  messageId: number;
  zipPath: string;
  senderName: string;
  senderColor: string;
  url: string;
  duration?: number;
} | null>;

class VoicePlayerStore {
  private audio: HTMLAudioElement | null = null;
  private track: ActiveVoiceTrack | null = null;
  private listeners = new Set<Listener>();
  private nextTrackResolver: NextTrackResolver | null = null;

  setNextTrackResolver(resolver: NextTrackResolver | null) {
    this.nextTrackResolver = resolver;
  }

  private ensureAudio(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';

      el.addEventListener('loadedmetadata', () => {
        if (this.track && Number.isFinite(el.duration) && el.duration > 0) {
          this.track = { ...this.track, duration: el.duration };
          this.emit();
        }
      });

      el.addEventListener('play', () => {
        if (this.track) {
          this.track = { ...this.track, playing: true, active: true };
          this.emit();
        }
      });

      el.addEventListener('pause', () => {
        if (this.track) {
          this.track = { ...this.track, playing: false };
          this.emit();
        }
      });

      el.addEventListener('ended', () => {
        const finished = this.track;
        if (!finished) return;

        // WhatsApp-style continuous sequential playback of adjacent voice notes
        if (this.nextTrackResolver) {
          this.nextTrackResolver(finished)
            .then((next) => {
              // Bail out if user stopped or switched tracks while resolving
              if (this.track?.messageId !== finished.messageId || this.track?.chatId !== finished.chatId) {
                return;
              }
              if (next) {
                this.toggleTrack(next);
              } else {
                this.track = { ...finished, playing: false, active: false };
                this.emit();
              }
            })
            .catch(() => {
              if (this.track?.messageId === finished.messageId && this.track?.chatId === finished.chatId) {
                this.track = { ...finished, playing: false, active: false };
                this.emit();
              }
            });
          return;
        }

        this.track = { ...finished, playing: false, active: false };
        this.emit();
      });

      this.audio = el;
    }
    return this.audio;
  }

  private emit() {
    for (const l of this.listeners) l();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getTrack = (): ActiveVoiceTrack | null => this.track;

  getCurrentTime(): number {
    return this.audio?.currentTime ?? 0;
  }

  getDuration(): number {
    const elDur = this.audio?.duration;
    if (elDur && Number.isFinite(elDur) && elDur > 0) return elDur;
    return this.track?.duration ?? 0;
  }

  isTrackFor(chatId: string, messageId: number): boolean {
    return this.track?.chatId === chatId && this.track?.messageId === messageId;
  }

  async toggleTrack(params: {
    chatId: string;
    messageId: number;
    zipPath: string;
    senderName: string;
    senderColor: string;
    url: string;
    duration?: number;
  }) {
    const el = this.ensureAudio();
    const isSame = this.isTrackFor(params.chatId, params.messageId);

    if (isSame) {
      if (el.paused) {
        try {
          el.playbackRate = this.track?.speed ?? 1;
          await el.play();
        } catch {
          if (this.track) {
            this.track = { ...this.track, playing: false };
            this.emit();
          }
        }
      } else {
        el.pause();
      }
      return;
    }

    const speed = this.track?.speed ?? 1;
    el.pause();
    el.src = params.url;
    el.currentTime = 0;
    el.playbackRate = speed;

    this.track = {
      chatId: params.chatId,
      messageId: params.messageId,
      zipPath: params.zipPath,
      senderName: params.senderName,
      senderColor: params.senderColor,
      url: params.url,
      duration: params.duration ?? 0,
      playing: false,
      speed,
      active: true,
    };
    this.emit();

    try {
      await el.play();
    } catch {
      if (this.track) {
        this.track = { ...this.track, playing: false };
        this.emit();
      }
    }
  }

  toggleCurrentPlayPause() {
    if (!this.track || !this.audio) return;
    if (this.audio.paused) {
      this.audio.playbackRate = this.track.speed;
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
  }

  seekToRatio(
    ratio: number,
    fallbackMeta?: {
      chatId: string;
      messageId: number;
      zipPath: string;
      senderName: string;
      senderColor: string;
      url: string;
      duration: number;
    },
  ) {
    const clamped = Math.max(0, Math.min(1, ratio));
    const el = this.ensureAudio();

    if (fallbackMeta && !this.isTrackFor(fallbackMeta.chatId, fallbackMeta.messageId)) {
      const speed = this.track?.speed ?? 1;
      el.pause();
      el.src = fallbackMeta.url;
      el.playbackRate = speed;
      this.track = {
        chatId: fallbackMeta.chatId,
        messageId: fallbackMeta.messageId,
        zipPath: fallbackMeta.zipPath,
        senderName: fallbackMeta.senderName,
        senderColor: fallbackMeta.senderColor,
        url: fallbackMeta.url,
        duration: fallbackMeta.duration,
        playing: false,
        speed,
        active: clamped > 0.002,
      };
      this.emit();
    }

    const dur = this.getDuration() || fallbackMeta?.duration || 0;
    if (dur > 0) {
      try {
        el.currentTime = clamped * dur;
      } catch {
        // Ignore if media isn't yet seekable
      }
    }
    this.emit();
  }

  cycleSpeed() {
    if (!this.track) return;
    const idx = SPEEDS.indexOf(this.track.speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    this.track = { ...this.track, speed: next };
    if (this.audio) this.audio.playbackRate = next;
    this.emit();
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    if (this.track !== null) {
      this.track = null;
      this.emit();
    }
  }
}

export const voicePlayerStore = new VoicePlayerStore();

export function formatVoiceDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
