import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Copy,
  Image as ImageIcon,
  Lock,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, ParsedChat } from '../lib/types';
import { getSenderColor } from '../lib/whatsappParser';
import { clearTextLayoutCache, estimateMessageRowHeight } from '../lib/textLayout';
import { voicePlayerStore } from '../lib/voicePlayerStore';
import { Avatar } from './Avatar';
import { ChatSearchBar, type SearchMediaFilter } from './ChatSearchBar';
import type { DateRangeFilter } from './info/CalendarHeatmapSection';
import { MessageBubble } from './MessageBubble';
import { MessageContextMenu, type ContextMenuState } from './MessageContextMenu';
import { MiniVoiceBar } from './MiniVoiceBar';
import { SharePngDialog } from './SharePngDialog';
import { StickerPreviewDialog } from './StickerPreviewDialog';

interface ChatViewProps {
  chat: ParsedChat;
  displayTitle: string;
  contactAliases: Record<string, string>;
  contactAvatars: Record<string, string>;
  headerAvatarUrl?: string | null;
  starredIds: Set<number>;
  onToggleStar: (messageId: number) => void;
  dateRange: DateRangeFilter;
  onClearDateRange: () => void;
  onRenameContact: (rawName: string, alias: string) => void;
  meSender: string | null;
  onSwapMe: () => void;
  onBackMobile: () => void;
  infoOpen: boolean;
  onToggleInfo: () => void;
  onOpenMedia: (messageId: number) => void;
  onPreviewDoc: (message: ChatMessage) => void;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  showDoodle: boolean;
  externalJumpRequest: { messageId?: number; dateKey?: string; seq: number } | null;
}

export function ChatView({
  chat,
  displayTitle,
  contactAliases,
  headerAvatarUrl,
  starredIds,
  onToggleStar,
  dateRange,
  onClearDateRange,
  onRenameContact,
  meSender,
  onSwapMe,
  onBackMobile,
  infoOpen,
  onToggleInfo,
  onOpenMedia,
  onPreviewDoc,
  resolvedTheme,
  onToggleTheme,
  showDoodle,
  externalJumpRequest,
}: ChatViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(320, window.innerWidth - 360) : 720,
  );

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<SearchMediaFilter>('ALL');
  const [dateJump, setDateJump] = useState('');
  const [senderFilter, setSenderFilter] = useState<string>('ALL');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [flashedMessageId, setFlashedMessageId] = useState<number | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [floatingDateLabel, setFloatingDateLabel] = useState<string | null>(null);
  const [isScrollingDateVisible, setIsScrollingDateVisible] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [sharePngMessages, setSharePngMessages] = useState<ChatMessage[] | null>(null);
  const [stickerPreview, setStickerPreview] = useState<ChatMessage | null>(null);
  const hideDateTimerRef = useRef<number | null>(null);

  const toggleSelectMessage = useCallback((messageId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      return next;
    });
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const handleCopySelected = useCallback(async () => {
    const selected = chat.messages
      .filter((m) => selectedIds.has(m.id))
      .map((m) => `[${m.dateKey} ${m.timeLabel}] ${m.sender ? `${nameOf(m.sender)}: ` : ''}${m.text || (m.attachment ? `[${m.attachment.kind}]` : m.kind)}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(selected);
    } catch {}
    exitSelectionMode();
  }, [chat.messages, selectedIds, exitSelectionMode]);

  const handleExportSelectedPng = useCallback(() => {
    const selected = chat.messages.filter((m) => selectedIds.has(m.id));
    if (selected.length > 0) {
      setSharePngMessages(selected);
    }
  }, [chat.messages, selectedIds]);

  const nameOf = useCallback(
    (raw: string | null | undefined) => {
      if (!raw) return 'Contact';
      return contactAliases[raw]?.trim() || raw;
    },
    [contactAliases],
  );

  const promptRename = useCallback(
    (rawSender: string) => {
      const current = contactAliases[rawSender]?.trim() || rawSender;
      const next = window.prompt(`Display name for "${rawSender}" (leave empty to reset):`, current);
      if (next !== null) {
        onRenameContact(rawSender, next.trim());
      }
    },
    [contactAliases, onRenameContact],
  );

  const senderColorMap = useMemo(() => {
    const map = new Map<string, string>();
    chat.participants.forEach((p, idx) => map.set(p, getSenderColor(p, idx)));
    return map;
  }, [chat.participants]);

  // Apply optional date-range filter to timeline
  const visibleTimeline = useMemo(() => {
    if (!dateRange.from && !dateRange.to) return chat.timeline;
    return chat.timeline.filter((item) => {
      const dk = item.type === 'date' ? item.dateKey : item.message.dateKey;
      if (dateRange.from && dk < dateRange.from) return false;
      if (dateRange.to && dk > dateRange.to) return false;
      return true;
    });
  }, [chat.timeline, dateRange]);

  // Fast map messageId -> visibleTimeline index
  const messageIndexMap = useMemo(() => {
    const map = new Map<number, number>();
    visibleTimeline.forEach((item, idx) => {
      if (item.type === 'message') map.set(item.message.id, idx);
    });
    return map;
  }, [visibleTimeline]);

  // Compile optional regex safely
  const { compiledRegex, regexError } = useMemo(() => {
    if (!useRegex || !searchQuery.trim()) return { compiledRegex: null, regexError: false };
    try {
      return { compiledRegex: new RegExp(searchQuery, 'i'), regexError: false };
    } catch {
      return { compiledRegex: null, regexError: true };
    }
  }, [useRegex, searchQuery]);

  // Compute search matches (supports text, regex, sender filter, and media/type chips)
  const matches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filterSender = senderFilter !== 'ALL' ? senderFilter : null;
    const hasFilter = Boolean(q || filterSender || mediaFilter !== 'ALL');
    if (!hasFilter || regexError) return [];
    const results: Array<{ messageId: number; timelineIndex: number }> = [];
    visibleTimeline.forEach((item, idx) => {
      if (item.type !== 'message') return;
      const m = item.message;
      if (m.kind === 'system') return;
      if (filterSender && m.sender !== filterSender) return;
      if (mediaFilter !== 'ALL') {
        if (mediaFilter === 'links' && m.links.length === 0) return;
        if (mediaFilter === 'deleted' && m.kind !== 'deleted') return;
        if (mediaFilter === 'starred' && !starredIds.has(m.id)) return;
        if (
          (mediaFilter === 'image' ||
            mediaFilter === 'video' ||
            mediaFilter === 'voice' ||
            mediaFilter === 'document') &&
          m.attachment?.kind !== mediaFilter
        ) {
          return;
        }
      }
      if (!q) {
        results.push({ messageId: m.id, timelineIndex: idx });
        return;
      }
      const haystack = `${m.text} ${m.attachment?.displayName ?? ''} ${m.sender ? nameOf(m.sender) : ''}`;
      const matched = compiledRegex ? compiledRegex.test(haystack) : haystack.toLowerCase().includes(q);
      if (matched) {
        results.push({ messageId: m.id, timelineIndex: idx });
      }
    });
    return results;
  }, [visibleTimeline, searchQuery, senderFilter, mediaFilter, regexError, compiledRegex, starredIds, nameOf]);

  // Keep live scroll-container width in sync for accurate Pretext virtualizer heights
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setContainerWidth(el.clientWidth || 720);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setContainerWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [chat.id]);

  // Clear Pretext preparation cache when switching chats to keep memory lean
  useEffect(() => {
    return () => {
      clearTextLayoutCache();
    };
  }, [chat.id]);

  const virtualizer = useVirtualizer({
    count: visibleTimeline.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => {
      const item = visibleTimeline[index];
      if (!item) return 48;
      if (item.type === 'date') return 42;
      const m = item.message;
      const isOut = m.sender !== null && m.sender === meSender;
      return estimateMessageRowHeight(m, containerWidth, chat.isGroup, isOut);
    },
    overscan: 14,
  });

  const flashMessage = useCallback((messageId: number) => {
    setFlashedMessageId(messageId);
    window.setTimeout(() => {
      setFlashedMessageId((cur) => (cur === messageId ? null : cur));
    }, 1700);
  }, []);

  const scrollToTimelineIndex = useCallback(
    (idx: number, align: 'center' | 'start' | 'end' = 'center', messageId?: number) => {
      if (idx < 0 || idx >= visibleTimeline.length) return;
      virtualizer.scrollToIndex(idx, { align, behavior: 'auto' });
      window.setTimeout(() => {
        virtualizer.scrollToIndex(idx, { align, behavior: 'auto' });
        if (messageId !== undefined) flashMessage(messageId);
      }, 60);
    },
    [visibleTimeline.length, virtualizer, flashMessage],
  );

  // Stop playing audio when switching to another chat & register sequential voice auto-play
  useEffect(() => {
    const t = voicePlayerStore.getTrack();
    if (t && t.chatId !== chat.id) {
      voicePlayerStore.stop();
    }

    // WhatsApp continuous sequential voice playback:
    // If the very next non-system message in the chat is also a voice note
    // (whether sender or receiver), automatically resolve and play it!
    voicePlayerStore.setNextTrackResolver(async (current) => {
      if (current.chatId !== chat.id) return null;
      const curIdx = chat.messages.findIndex((m) => m.id === current.messageId);
      if (curIdx < 0) return null;
      for (let i = curIdx + 1; i < chat.messages.length; i++) {
        const candidate = chat.messages[i];
        if (candidate.kind === 'system') continue;
        if (
          candidate.kind === 'media' &&
          candidate.attachment?.kind === 'voice' &&
          candidate.attachment.zipPath
        ) {
          const url = await chat.mediaStore.getUrl(candidate.attachment.zipPath);
          if (!url) return null;
          const cached = chat.mediaStore.waveformCache.get(candidate.attachment.zipPath);
          return {
            chatId: chat.id,
            messageId: candidate.id,
            zipPath: candidate.attachment.zipPath,
            senderName: candidate.sender ?? 'Contact',
            senderColor: senderColorMap.get(candidate.sender ?? '') ?? '#134d37',
            url,
            duration: cached?.duration ?? 0,
          };
        }
        // Stop sequence if the next message is not a voice note
        return null;
      }
      return null;
    });

    return () => {
      voicePlayerStore.setNextTrackResolver(null);
    };
  }, [chat, senderColorMap]);

  // Reset search, selection, and scroll to bottom on chat switch
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setSenderFilter('ALL');
    setActiveMatchIdx(0);
    setSelectionMode(false);
    setSelectedIds(new Set());
    setSharePngMessages(null);
    setStickerPreview(null);
    if (visibleTimeline.length > 0) {
      const lastIdx = visibleTimeline.length - 1;
      virtualizer.scrollToIndex(lastIdx, { align: 'end', behavior: 'auto' });
      const t1 = window.setTimeout(() => {
        virtualizer.scrollToIndex(lastIdx, { align: 'end', behavior: 'auto' });
      }, 50);
      return () => window.clearTimeout(t1);
    }
  }, [chat.id, visibleTimeline.length]);

  // Handle external jump requests (from InfoDrawer media/links/dates/busiest day)
  useEffect(() => {
    if (!externalJumpRequest) return;
    if (externalJumpRequest.messageId !== undefined) {
      const idx = messageIndexMap.get(externalJumpRequest.messageId);
      if (idx !== undefined) {
        scrollToTimelineIndex(idx, 'center', externalJumpRequest.messageId);
      }
    } else if (externalJumpRequest.dateKey) {
      const idx = visibleTimeline.findIndex((t) => {
        const dk = t.type === 'date' ? t.dateKey : t.message.dateKey;
        return dk >= externalJumpRequest.dateKey!;
      });
      if (idx >= 0) {
        scrollToTimelineIndex(idx, 'start');
      }
    }
  }, [externalJumpRequest, messageIndexMap, visibleTimeline, scrollToTimelineIndex]);

  // Keep activeMatchIdx inside range & scroll to match
  useEffect(() => {
    if (matches.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const clamped = Math.min(activeMatchIdx, matches.length - 1);
    if (clamped !== activeMatchIdx) setActiveMatchIdx(clamped);
    const match = matches[clamped];
    if (match) {
      scrollToTimelineIndex(match.timelineIndex, 'center', match.messageId);
    }
  }, [matches.length, searchQuery, senderFilter]);

  // Keyboard shortcuts (Ctrl/Cmd+F opens in-chat search, Esc closes)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
        setSenderFilter('ALL');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  const navigateMatch = (delta: number) => {
    if (matches.length === 0) return;
    const next = (activeMatchIdx + delta + matches.length) % matches.length;
    setActiveMatchIdx(next);
    const m = matches[next];
    scrollToTimelineIndex(m.timelineIndex, 'center', m.messageId);
  };

  // Update floating date pill & scroll-to-bottom FAB on scroll
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 320);

    const vItems = virtualizer.getVirtualItems();
    if (vItems.length > 0) {
      const topItem = visibleTimeline[vItems[0].index];
      if (topItem) {
        const label =
          topItem.type === 'date'
            ? topItem.label
            : topItem.message.timestamp.toLocaleDateString(undefined, {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              });
        setFloatingDateLabel(label);
        setIsScrollingDateVisible(true);
        if (hideDateTimerRef.current !== null) {
          window.clearTimeout(hideDateTimerRef.current);
        }
        hideDateTimerRef.current = window.setTimeout(() => {
          setIsScrollingDateVisible(false);
        }, 1200);
      }
    }
  }, [chat.timeline, virtualizer]);

  useEffect(() => {
    return () => {
      if (hideDateTimerRef.current !== null) {
        window.clearTimeout(hideDateTimerRef.current);
      }
    };
  }, []);

  const handleMentionClick = useCallback(
    (mention: string, beforeMessageId: number) => {
      const needle = mention.replace(/[\s-]/g, '').toLowerCase();
      // Walk backwards from beforeMessageId to find that person's most recent message
      for (let i = chat.messages.length - 1; i >= 0; i--) {
        const m = chat.messages[i];
        if (m.id >= beforeMessageId || !m.sender) continue;
        const senderNorm = m.sender.replace(/[\s-]/g, '').toLowerCase();
        if (senderNorm.includes(needle) || needle.includes(senderNorm)) {
          const idx = messageIndexMap.get(m.id);
          if (idx !== undefined) {
            scrollToTimelineIndex(idx, 'center', m.id);
          }
          break;
        }
      }
    },
    [chat.messages, messageIndexMap, scrollToTimelineIndex],
  );

  const activeMatchMessageId =
    flashedMessageId ?? (matches[activeMatchIdx]?.messageId ?? null);

  const subtitleText = chat.isGroup
    ? chat.participants.map((p) => nameOf(p)).join(', ')
    : `${chat.stats.totalMessages.toLocaleString()} messages • Viewing as ${meSender ? nameOf(meSender) : '—'}`;

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col relative">
      {/* Authentic WhatsApp Chat Header */}
      <header
        className="h-[60px] px-2 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 border-b shrink-0 z-10"
        style={{
          backgroundColor: 'var(--wa-header-bg)',
          borderColor: 'var(--wa-border)',
        }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackMobile}
            className="md:hidden p-1.5 -ml-0.5 rounded-full hover:bg-black/10 transition-colors cursor-pointer shrink-0"
            style={{ color: 'var(--wa-text-secondary)' }}
            aria-label="Back to chat list"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleInfo}
            className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer group"
          >
            <Avatar
              name={displayTitle}
              imageUrl={headerAvatarUrl}
              sizeClass="w-9 h-9 sm:w-10 sm:h-10"
              textClass="text-xs sm:text-sm"
            />
            <div className="min-w-0">
              <div className="text-[14.5px] sm:text-[15.5px] font-medium truncate leading-tight group-hover:underline decoration-1 underline-offset-2">
                {displayTitle}
              </div>
              <div className="text-[11px] sm:text-[12px] truncate leading-tight mt-0.5" style={{ color: 'var(--wa-text-secondary)' }}>
                {subtitleText}
              </div>
            </div>
          </button>
        </div>

        {/* Header Actions — all features remain accessible at every viewport size */}
        <div className="flex items-center gap-0 sm:gap-1 shrink-0" style={{ color: 'var(--wa-text-secondary)' }}>
          {chat.participants.length >= 2 && (
            <button
              type="button"
              onClick={onSwapMe}
              className="inline-flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-full hover:bg-black/10 transition-colors cursor-pointer text-[12px] font-medium"
              title={`Switch perspective (currently viewing as ${meSender})`}
              aria-label="Swap sender perspective"
            >
              <ArrowLeftRight className="w-[18px] h-[18px]" />
              <span className="hidden lg:inline">Swap side</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSearchOpen((open) => {
                const next = !open;
                if (next) window.setTimeout(() => searchInputRef.current?.focus(), 20);
                return next;
              });
            }}
            className="p-1.5 sm:p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
            style={searchOpen ? { backgroundColor: 'var(--wa-teal-soft)', color: 'var(--wa-teal)' } : undefined}
            title="Search messages (Ctrl+F)"
            aria-label="Search messages"
          >
            <Search className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
          </button>
          <button
            type="button"
            onClick={onToggleInfo}
            className="p-1.5 sm:p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
            style={infoOpen ? { backgroundColor: 'var(--wa-teal-soft)', color: 'var(--wa-teal)' } : undefined}
            title="Chat info, media & stats"
            aria-label="Toggle chat info and stats"
          >
            <BarChart3 className="w-[18px] h-[18px] sm:w-[19px] sm:h-[19px]" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="md:hidden p-1.5 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
            title={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="w-[18px] h-[18px]" />
            ) : (
              <Moon className="w-[18px] h-[18px]" />
            )}
          </button>
        </div>
      </header>

      {/* Pinned Mini Voice Player Bar (shown below header while a voice note is active) */}
      <MiniVoiceBar
        chatId={chat.id}
        contactAliases={contactAliases}
        onJumpToMessage={(messageId) => {
          const idx = messageIndexMap.get(messageId);
          if (idx !== undefined) scrollToTimelineIndex(idx, 'center', messageId);
        }}
      />

      {/* Slide-down Enhanced Search Bar */}
      {searchOpen && (
        <ChatSearchBar
          inputRef={searchInputRef}
          searchQuery={searchQuery}
          onChangeQuery={(q) => {
            setSearchQuery(q);
            setActiveMatchIdx(0);
          }}
          useRegex={useRegex}
          onToggleRegex={() => {
            setUseRegex((r) => !r);
            setActiveMatchIdx(0);
          }}
          regexError={regexError}
          senderFilter={senderFilter}
          onChangeSender={(s) => {
            setSenderFilter(s);
            setActiveMatchIdx(0);
          }}
          mediaFilter={mediaFilter}
          onChangeMediaFilter={(f) => {
            setMediaFilter(f);
            setActiveMatchIdx(0);
          }}
          dateJump={dateJump}
          onJumpToDate={(dateKey) => {
            setDateJump(dateKey);
            const idx = visibleTimeline.findIndex((t) => {
              const dk = t.type === 'date' ? t.dateKey : t.message.dateKey;
              return dk >= dateKey;
            });
            if (idx >= 0) scrollToTimelineIndex(idx, 'start');
          }}
          participants={chat.participants}
          nameOf={nameOf}
          matchCount={matches.length}
          activeMatchIdx={activeMatchIdx}
          hasActiveFilter={Boolean(searchQuery || senderFilter !== 'ALL' || mediaFilter !== 'ALL')}
          onNavigate={navigateMatch}
          onClose={() => {
            setSearchOpen(false);
            setSearchQuery('');
            setSenderFilter('ALL');
            setMediaFilter('ALL');
          }}
        />
      )}

      {/* Multi-select action bar */}
      {selectionMode && (
        <div
          className="px-3 sm:px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0 z-10"
          style={{
            backgroundColor: 'var(--wa-brand-fill)',
            borderColor: 'var(--wa-border)',
            color: '#f2f5f7',
          }}
        >
          <span className="text-[13.5px] font-medium tabular-nums">
            {selectedIds.size} selected
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleCopySelected}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[12px] font-medium cursor-pointer disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copy</span>
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={handleExportSelectedPng}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white text-[#134d37] hover:bg-white/90 text-[12px] font-semibold cursor-pointer disabled:opacity-40"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Export PNG
            </button>
            <button
              type="button"
              onClick={exitSelectionMode}
              className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
              aria-label="Cancel selection"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Date Range Filter Banner */}
      {(dateRange.from || dateRange.to) && (
        <div
          className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[12px] shrink-0 z-10"
          style={{
            backgroundColor: 'var(--wa-teal-soft)',
            borderColor: 'var(--wa-border)',
            color: 'var(--wa-teal)',
          }}
        >
          <span className="truncate">
            Filtered: <strong>{dateRange.from || 'start'}</strong> →{' '}
            <strong>{dateRange.to || 'latest'}</strong> ({visibleTimeline.filter((t) => t.type === 'message').length} msgs)
          </span>
          <button
            type="button"
            onClick={onClearDateRange}
            className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        </div>
      )}

      {/* Wallpapered Message Stream + Seamless Floating Footer */}
      <div className={`relative flex-1 min-h-0 flex flex-col wa-wallpaper ${showDoodle ? '' : 'wa-wallpaper-solid'}`}>
        <div className="relative flex-1 min-h-0">
          {/* Floating current-date pill (fades in while scrolling, hides when idle) */}
        {floatingDateLabel && (
          <div
            className={`pointer-events-none absolute top-2.5 inset-x-0 flex justify-center z-10 transition-opacity duration-200 ${
              isScrollingDateVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span
              className="px-3 py-1 rounded-[7.5px] text-[12px] font-medium shadow-md backdrop-blur-xs"
              style={{
                backgroundColor: 'var(--wa-date-pill-bg)',
                color: 'var(--wa-date-pill-text)',
              }}
            >
              {floatingDateLabel}
            </span>
          </div>
        )}

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="relative h-full overflow-y-auto wa-scroll py-4"
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((virtualRow) => {
              const item = visibleTimeline[virtualRow.index];
              return (
                <div
                  key={item.key}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {item.type === 'date' ? (
                    <div className="flex justify-center py-2.5">
                      <span
                        className="px-3 py-1 rounded-[7.5px] text-[12px] font-medium shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]"
                        style={{
                          backgroundColor: 'var(--wa-date-pill-bg)',
                          color: 'var(--wa-date-pill-text)',
                        }}
                      >
                        {item.label}
                      </span>
                    </div>
                  ) : (
                    <MessageBubble
                      chatId={chat.id}
                      message={item.message}
                      mediaStore={chat.mediaStore}
                      isOutgoing={item.message.sender !== null && item.message.sender === meSender}
                      isGroup={chat.isGroup}
                      isStarred={starredIds.has(item.message.id)}
                      selectionMode={selectionMode}
                      isSelected={selectedIds.has(item.message.id)}
                      onToggleSelect={toggleSelectMessage}
                      onOpenSticker={(msg) => setStickerPreview(msg)}
                      senderDisplayName={nameOf(item.message.sender)}
                      senderColor={senderColorMap.get(item.message.sender ?? '') ?? '#134d37'}
                      replySenderDisplayName={
                        item.message.replyTo ? nameOf(item.message.replyTo.sender) : undefined
                      }
                      replyAccentColor={
                        item.message.replyTo
                          ? (senderColorMap.get(item.message.replyTo.sender) ?? 'var(--wa-teal)')
                          : undefined
                      }
                      searchQuery={useRegex ? '' : searchQuery.trim()}
                      isActiveMatch={item.message.id === activeMatchMessageId}
                      onOpenMedia={onOpenMedia}
                      onPreviewDoc={onPreviewDoc}
                      onJumpToMessage={(messageId) => {
                        const idx = messageIndexMap.get(messageId);
                        if (idx !== undefined) scrollToTimelineIndex(idx, 'center', messageId);
                      }}
                      onMentionClick={handleMentionClick}
                      onContextMenu={(e, msg) =>
                        setContextMenu({ message: msg, x: e.clientX, y: e.clientY })
                      }
                      onLongPress={(x, y, msg) =>
                        setContextMenu({ message: msg, x, y })
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Floating Scroll to Bottom button */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToTimelineIndex(visibleTimeline.length - 1, 'end')}
            className="absolute bottom-3 right-3 z-10 w-10 h-10 rounded-full shadow-lg flex items-center justify-center transition-transform hover:scale-105 cursor-pointer border"
            style={{
              backgroundColor: 'var(--wa-panel-bg)',
              borderColor: 'var(--wa-border)',
              color: 'var(--wa-text-secondary)',
            }}
            title="Jump to latest message"
            aria-label="Jump to latest message"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        )}
        </div>

        {/* Modern Floating Pill Read-Only Archive Bar over continuous wallpaper */}
        <footer className="relative z-10 px-2 sm:px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 shrink-0">
          <div
            className="relative flex-1 min-w-0 h-[46px] px-2.5 sm:px-3.5 rounded-full flex items-center justify-between gap-2 shadow-sm border"
            style={{
              backgroundColor: 'var(--wa-composer-bg)',
              borderColor: 'var(--wa-border)',
            }}
            title="All chat parsing and media playback run 100% locally in your browser."
          >
            <button
              type="button"
              onClick={() => scrollToTimelineIndex(0, 'start')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[12px] font-medium hover:bg-black/10 transition-colors cursor-pointer shrink-0"
              style={{ color: 'var(--wa-text-secondary)' }}
              title="Jump to very first message"
            >
              <ArrowUp className="w-4 h-4" />
              <span className="hidden sm:inline">Beginning</span>
            </button>

            <div
              className="flex items-center gap-2 text-[13px] min-w-0"
              style={{ color: 'var(--wa-text-secondary)' }}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--wa-teal)' }} />
              <span className="truncate">Read-only archive • Local only</span>
            </div>

            <div className="w-7 sm:w-[74px] shrink-0" aria-hidden="true" />
          </div>

          {/* Modern WhatsApp signature circular forest-emerald action button */}
          <button
            type="button"
            onClick={() => scrollToTimelineIndex(visibleTimeline.length - 1, 'end')}
            className="relative w-[46px] h-[46px] rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-105 cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--wa-brand-fill)',
              color: '#f2f5f7',
            }}
            title="Jump to latest message"
            aria-label="Jump to latest message"
          >
            <ArrowDown className="w-5 h-5 stroke-[2.3]" />
          </button>
        </footer>
      </div>

      {contextMenu && (
        <MessageContextMenu
          state={contextMenu}
          mediaStore={chat.mediaStore}
          senderDisplayName={nameOf(contextMenu.message.sender)}
          isStarred={starredIds.has(contextMenu.message.id)}
          onToggleStar={onToggleStar}
          onSharePng={(msg) => setSharePngMessages([msg])}
          onStartSelect={(msgId) => {
            setSelectionMode(true);
            setSelectedIds(new Set([msgId]));
          }}
          onClose={() => setContextMenu(null)}
          onOpenMedia={onOpenMedia}
          onPreviewDoc={onPreviewDoc}
          onJumpToMessage={(messageId) => {
            const idx = messageIndexMap.get(messageId);
            if (idx !== undefined) scrollToTimelineIndex(idx, 'center', messageId);
          }}
          onRenameSender={promptRename}
        />
      )}

      <SharePngDialog
        messages={sharePngMessages}
        title={displayTitle}
        isGroup={chat.isGroup}
        meSender={meSender}
        defaultTheme={resolvedTheme}
        nameOf={nameOf}
        getSenderColor={(raw) => senderColorMap.get(raw) ?? '#134d37'}
        mediaStore={chat.mediaStore}
        onClose={() => setSharePngMessages(null)}
      />

      <StickerPreviewDialog
        message={stickerPreview}
        mediaStore={chat.mediaStore}
        senderDisplayName={nameOf(stickerPreview?.sender)}
        onClose={() => setStickerPreview(null)}
      />
    </div>
  );
}
