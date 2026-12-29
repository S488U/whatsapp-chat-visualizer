import {
  FileUp,
  Loader2,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Avatar } from './components/Avatar';
import { ChatView } from './components/ChatView';
import { DatabaseChatPickerDialog } from './components/DatabaseChatPickerDialog';
import { EmptyState } from './components/EmptyState';
import type { DateRangeFilter } from './components/info/CalendarHeatmapSection';
import { InfoDrawer } from './components/InfoDrawer';
import { MediaLightbox } from './components/MediaLightbox';
import { WhatsAppLogo } from './components/WhatsAppGlyphs';
import { useTheme } from './hooks/useTheme';
import {
  clearAllSavedChatFiles,
  deleteSavedChatFile,
  listSavedChatFiles,
  saveChatFileToIdb,
} from './lib/indexedDbStore';
import type { DbChatSummary, LoadedMsgstoreDb } from './lib/sqlite/msgstoreParser';
import type { ChatMessage, ParsedChat } from './lib/types';
import { formatFileSize, getSenderColor } from './lib/whatsappParser';
import { voicePlayerStore } from './lib/voicePlayerStore';
import { loadWhatsAppFile, type LoadProgress } from './lib/zipLoader';

function getLastPreview(chat: ParsedChat): string {
  const last = [...chat.messages].reverse().find((m) => m.kind !== 'system');
  if (!last) return 'No messages';
  if (last.kind === 'deleted') return 'This message was deleted';
  if (last.kind === 'omitted') return last.text.replace(/[<>]/g, '');
  if (last.kind === 'view_once') return 'View once media';
  if (last.kind === 'location') return 'Shared location';
  if (last.kind === 'call') return last.callInfo?.missed ? 'Missed call' : 'Call';
  if (last.kind === 'media' && last.attachment) {
    const label = {
      sticker: 'Sticker',
      image: 'Photo',
      video: 'Video',
      voice: 'Voice message',
      document: last.attachment.displayName,
    }[last.attachment.kind];
    return last.text ? `${label}: ${last.text}` : label;
  }
  return last.text.replace(/\s+/g, ' ').trim();
}

const ALIASES_STORAGE_KEY = 'wa-contact-aliases';
const AVATARS_STORAGE_KEY = 'wa-contact-avatars';
const STARRED_STORAGE_KEY = 'wa-starred-msgs';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const { preference, resolved, systemScheme, setPreference, toggleTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [chats, setChats] = useState<ParsedChat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [meSenderByChat, setMeSenderByChat] = useState<Record<string, string | null>>({});
  const [contactAliases, setContactAliases] = useState<Record<string, string>>(() =>
    readJsonStorage(ALIASES_STORAGE_KEY, {}),
  );
  const [contactAvatars, setContactAvatars] = useState<Record<string, string>>(() =>
    readJsonStorage(AVATARS_STORAGE_KEY, {}),
  );
  const [starredBySource, setStarredBySource] = useState<Record<string, number[]>>(() =>
    readJsonStorage(STARRED_STORAGE_KEY, {}),
  );
  const [dateRangeByChat, setDateRangeByChat] = useState<Record<string, DateRangeFilter>>({});
  const [chatIdbKey, setChatIdbKey] = useState<Record<string, string>>({});
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [showDoodle, setShowDoodle] = useState(true);

  const [loading, setLoading] = useState<LoadProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);
  const [loadedDb, setLoadedDb] = useState<LoadedMsgstoreDb | null>(null);

  // Lightbox can display either the chat's media gallery OR a single PDF document preview
  const [lightboxState, setLightboxState] = useState<{
    items: ChatMessage[];
    index: number;
  } | null>(null);

  const [jumpRequest, setJumpRequest] = useState<{
    messageId?: number;
    dateKey?: string;
    seq: number;
  } | null>(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) ?? null,
    [chats, activeChatId],
  );

  const activeMeSender = activeChat
    ? (meSenderByChat[activeChat.id] ?? activeChat.defaultMeSender)
    : null;

  const senderColorMap = useMemo(() => {
    const map = new Map<string, string>();
    if (activeChat) {
      activeChat.participants.forEach((p, idx) => map.set(p, getSenderColor(p, idx)));
    }
    return map;
  }, [activeChat]);

  const handleRenameContact = useCallback((rawName: string, alias: string) => {
    setContactAliases((prev) => {
      const next = { ...prev };
      const cleaned = alias.trim();
      if (!cleaned || cleaned === rawName) {
        delete next[rawName];
      } else {
        next[rawName] = cleaned;
      }
      try {
        localStorage.setItem(ALIASES_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleSetAvatar = useCallback((rawName: string, dataUrl: string | null) => {
    setContactAvatars((prev) => {
      const next = { ...prev };
      if (!dataUrl) delete next[rawName];
      else next[rawName] = dataUrl;
      try {
        localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const handleToggleStar = useCallback(
    (messageId: number) => {
      if (!activeChat) return;
      const sourceKey = activeChat.sourceFilename;
      setStarredBySource((prev) => {
        const cur = new Set(prev[sourceKey] ?? []);
        if (cur.has(messageId)) cur.delete(messageId);
        else cur.add(messageId);
        const next = { ...prev, [sourceKey]: Array.from(cur) };
        try {
          localStorage.setItem(STARRED_STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [activeChat],
  );

  const activeStarredIds = useMemo(
    () => new Set(activeChat ? (starredBySource[activeChat.sourceFilename] ?? []) : []),
    [activeChat, starredBySource],
  );

  const activeDateRange: DateRangeFilter = activeChat
    ? (dateRangeByChat[activeChat.id] ?? { from: '', to: '' })
    : { from: '', to: '' };

  const getChatAvatarUrl = useCallback(
    (chat: ParsedChat): string | null => {
      if (contactAvatars[chat.title]) return contactAvatars[chat.title];
      if (!chat.isGroup && chat.participants.length === 2) {
        const me = meSenderByChat[chat.id] ?? chat.defaultMeSender;
        const other = chat.participants.find((p) => p !== me);
        if (other && contactAvatars[other]) return contactAvatars[other];
      }
      return null;
    },
    [contactAvatars, meSenderByChat],
  );

  const getChatDisplayTitle = useCallback(
    (chat: ParsedChat): string => {
      if (contactAliases[chat.title]?.trim()) {
        return contactAliases[chat.title].trim();
      }
      if (!chat.isGroup && chat.participants.length === 2) {
        const me = meSenderByChat[chat.id] ?? chat.defaultMeSender;
        const other = chat.participants.find((p) => p !== me);
        if (other && contactAliases[other]?.trim()) {
          return contactAliases[other].trim();
        }
      }
      return chat.title;
    },
    [contactAliases, meSenderByChat],
  );

  const filteredChats = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(
      (c) =>
        getChatDisplayTitle(c).toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.participants.some(
          (p) =>
            p.toLowerCase().includes(q) ||
            (contactAliases[p]?.toLowerCase().includes(q) ?? false),
        ),
    );
  }, [chats, sidebarQuery, contactAliases, getChatDisplayTitle]);

  // Clean up object URLs on unmount
  const chatsRef = useRef(chats);
  chatsRef.current = chats;
  // Auto-restore previously uploaded .zip/.txt/.json chats from IndexedDB on load
  useEffect(() => {
    let active = true;
    listSavedChatFiles().then(async (records) => {
      if (!active || records.length === 0) return;
      const restored: ParsedChat[] = [];
      const keys: Record<string, string> = {};
      for (const rec of records) {
        try {
          const file = new File([rec.blob], rec.name, { type: rec.type });
          const parsed = await loadWhatsAppFile(file);
          restored.push(parsed);
          keys[parsed.id] = rec.key;
        } catch {
          await deleteSavedChatFile(rec.key);
        }
      }
      if (active && restored.length > 0) {
        setChats((prev) => {
          const existing = new Set(prev.map((c) => c.sourceFilename));
          return [...prev, ...restored.filter((r) => !existing.has(r.sourceFilename))];
        });
        setChatIdbKey((prev) => ({ ...prev, ...keys }));
        setActiveChatId((cur) => cur ?? restored[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      chatsRef.current.forEach((c) => c.mediaStore.dispose());
    };
  }, []);

  const handleCloseDbPicker = useCallback(() => {
    setLoadedDb((prev) => {
      prev?.dispose();
      return null;
    });
  }, []);

  const handleImportDbChats = useCallback(
    (selected: DbChatSummary[]) => {
      if (!loadedDb || selected.length === 0) return;
      try {
        const extracted = selected.map((c) => loadedDb.extractChat(c));
        setChats((prev) => [...extracted, ...prev]);
        setMeSenderByChat((prev) => {
          const next = { ...prev };
          for (const c of extracted) next[c.id] = c.defaultMeSender;
          return next;
        });
        setActiveChatId(extracted[0].id);
        setInfoOpen(false);
        setLightboxState(null);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to extract chats from database.',
        );
      } finally {
        loadedDb.dispose();
        setLoadedDb(null);
      }
    },
    [loadedDb],
  );

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        lower.endsWith('.zip') ||
        lower.endsWith('.txt') ||
        lower.endsWith('.json') ||
        lower.endsWith('.db') ||
        lower.endsWith('.sqlite') ||
        lower.endsWith('.sqlite3')
      );
    });
    if (files.length === 0) {
      setErrorMsg('Please select a WhatsApp .zip, .txt, .json, or decrypted .db file.');
      return;
    }

    setErrorMsg(null);
    for (const file of files) {
      const lower = file.name.toLowerCase();
      const isDb =
        lower.endsWith('.db') || lower.endsWith('.sqlite') || lower.endsWith('.sqlite3');
      try {
        if (isDb) {
          setLoading({ stage: 'reading', label: `Loading SQLite engine for ${file.name}…` });
          const { openMsgstoreDatabase } = await import('./lib/sqlite/msgstoreParser');
          const opened = await openMsgstoreDatabase(file);
          setLoadedDb((prev) => {
            prev?.dispose();
            return opened;
          });
          return;
        }
        setLoading({ stage: 'reading', label: `Opening ${file.name}…` });
        const parsed = await loadWhatsAppFile(file, (p) => setLoading(p));
        const idbKey = `${file.name}::${file.size}`;
        saveChatFileToIdb(idbKey, file);
        setChatIdbKey((prev) => ({ ...prev, [parsed.id]: idbKey }));
        setChats((prev) => [parsed, ...prev]);
        setMeSenderByChat((prev) => ({ ...prev, [parsed.id]: parsed.defaultMeSender }));
        setActiveChatId(parsed.id);
        setInfoOpen(false);
        setLightboxState(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to parse WhatsApp export.';
        setErrorMsg(message);
      } finally {
        setLoading(null);
      }
    }
  }, []);

  const handleRemoveChat = useCallback((chatId: string) => {
    if (voicePlayerStore.getTrack()?.chatId === chatId) {
      voicePlayerStore.stop();
    }
    const idbKey = chatIdbKey[chatId];
    if (idbKey) deleteSavedChatFile(idbKey);
    setChats((prev) => {
      const target = prev.find((c) => c.id === chatId);
      target?.mediaStore.dispose();
      const remaining = prev.filter((c) => c.id !== chatId);
      setActiveChatId((cur) => (cur === chatId ? (remaining[0]?.id ?? null) : cur));
      return remaining;
    });
  }, [chatIdbKey]);

  const handleSwapMe = useCallback(() => {
    if (!activeChat || activeChat.participants.length < 2) return;
    const currentIdx = activeChat.participants.indexOf(activeMeSender ?? '');
    const nextIdx = (currentIdx + 1) % activeChat.participants.length;
    const nextSender = activeChat.participants[nextIdx];
    setMeSenderByChat((prev) => ({ ...prev, [activeChat.id]: nextSender }));
  }, [activeChat, activeMeSender]);

  const handleChangeMe = useCallback(
    (sender: string) => {
      if (!activeChat) return;
      setMeSenderByChat((prev) => ({ ...prev, [activeChat.id]: sender }));
    },
    [activeChat],
  );

  const handleOpenMedia = useCallback(
    (messageId: number) => {
      if (!activeChat) return;
      const idx = activeChat.mediaItems.findIndex((m) => m.id === messageId);
      if (idx >= 0) {
        setLightboxState({ items: activeChat.mediaItems, index: idx });
      }
    },
    [activeChat],
  );

  const handlePreviewDoc = useCallback((message: ChatMessage) => {
    setLightboxState({ items: [message], index: 0 });
  }, []);

  const triggerPickFile = useCallback(() => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  }, []);

  // Global drag-and-drop handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current++;
    if (e.dataTransfer.types.includes('Files')) setDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="h-[100dvh] w-screen flex overflow-hidden relative select-text"
      style={{ backgroundColor: 'var(--wa-app-bg)' }}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.txt,.json,.db,.sqlite,.sqlite3,application/zip,text/plain,application/json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleFiles(e.target.files);
        }}
      />

      {/* LEFT SIDEBAR — WhatsApp Web Chat List */}
      <aside
        className={`${
          activeChat ? 'hidden md:flex' : 'flex'
        } w-full md:w-[290px] lg:w-[320px] xl:w-[360px] h-full shrink-0 flex-col border-r z-10`}
        style={{
          backgroundColor: 'var(--wa-panel-bg)',
          borderColor: 'var(--wa-border)',
        }}
        aria-label="Uploaded chats"
      >
        {/* Sidebar Header */}
        <div
          className="h-[60px] px-4 flex items-center justify-between border-b shrink-0"
          style={{
            backgroundColor: 'var(--wa-header-bg)',
            borderColor: 'var(--wa-border)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <WhatsAppLogo className="w-8 h-8" />
            <span className="text-[16px] font-semibold tracking-tight">Chats</span>
          </div>

          <div className="flex items-center gap-0.5" style={{ color: 'var(--wa-text-secondary)' }}>
            <button
              type="button"
              onClick={triggerPickFile}
              className="p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
              title="Upload WhatsApp export (.zip or .txt)"
              aria-label="Upload WhatsApp chat"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
              title={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {resolved === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </div>

        {/* Sidebar Search */}
        <div className="px-3 py-2 border-b shrink-0" style={{ borderColor: 'var(--wa-border)' }}>
          <div
            className="flex items-center gap-3 rounded-lg px-3 py-1.5"
            style={{ backgroundColor: 'var(--wa-search-bg)' }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-text-secondary)' }} />
            <input
              type="search"
              value={sidebarQuery}
              onChange={(e) => setSidebarQuery(e.target.value)}
              placeholder="Search uploaded chats"
              className="w-full bg-transparent outline-none text-[13.5px]"
              style={{ color: 'var(--wa-text-primary)' }}
            />
          </div>
        </div>

        {/* Chat Items List */}
        <div className="flex-1 overflow-y-auto wa-scroll">
          {filteredChats.length === 0 ? (
            <div className="p-6 text-center space-y-3 mt-4">
              <div
                className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
                style={{ backgroundColor: 'var(--wa-teal-soft)', color: 'var(--wa-teal)' }}
              >
                <FileUp className="w-6 h-6" />
              </div>
              <div className="text-[13.5px] font-medium">
                {chats.length === 0 ? 'No chats loaded yet' : 'No matching chats'}
              </div>
              <p className="text-[12px] leading-relaxed" style={{ color: 'var(--wa-text-secondary)' }}>
                {chats.length === 0
                  ? 'Upload an exported WhatsApp .zip or .txt file to view it here.'
                  : 'Try a different search term.'}
              </p>
              {chats.length === 0 && (
                <button
                  type="button"
                  onClick={triggerPickFile}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-medium text-white cursor-pointer transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--wa-brand-fill)' }}
                >
                  <Upload className="w-4 h-4" />
                  Upload chat zip
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--wa-border)' }}>
              {filteredChats.map((chat) => {
                const isActive = chat.id === activeChatId;
                const lastDate = chat.stats.lastDate;
                const chatTitle = getChatDisplayTitle(chat);
                return (
                  <li key={chat.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChatId(chat.id);
                        setLightboxState(null);
                      }}
                      className="w-full px-3 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: isActive ? 'var(--wa-panel-active)' : 'transparent',
                      }}
                    >
                      <Avatar
                        name={chatTitle}
                        imageUrl={getChatAvatarUrl(chat)}
                        sizeClass="w-12 h-12"
                        textClass="text-base"
                      />
                      <div className="flex-1 min-w-0 pr-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-medium truncate">{chatTitle}</span>
                          {lastDate && (
                            <span
                              className="text-[11px] shrink-0 tabular-nums"
                              style={{ color: 'var(--wa-text-secondary)' }}
                            >
                              {lastDate.toLocaleDateString(undefined, {
                                day: 'numeric',
                                month: 'short',
                              })}
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[13px] truncate mt-0.5"
                          style={{ color: 'var(--wa-text-secondary)' }}
                        >
                          {getLastPreview(chat)}
                        </div>
                        <div
                          className="text-[11px] mt-0.5 flex items-center gap-1.5"
                          style={{ color: 'var(--wa-text-muted)' }}
                        >
                          <span className="tabular-nums">
                            {chat.stats.totalMessages.toLocaleString()} msgs
                          </span>
                          <span>•</span>
                          <span>{formatFileSize(chat.fileSizeBytes)}</span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveChat(chat.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute right-2.5 bottom-3 p-1.5 rounded-full hover:bg-black/10 transition-all cursor-pointer"
                      style={{ color: 'var(--wa-text-secondary)' }}
                      title="Remove chat from session"
                      aria-label={`Remove ${chat.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Sticky Sidebar Footer CTA */}
        <div className="p-3 border-t shrink-0 space-y-2" style={{ borderColor: 'var(--wa-border)' }}>
          <button
            type="button"
            onClick={triggerPickFile}
            className="w-full py-2.5 px-4 rounded-lg text-[13.5px] font-medium text-white flex items-center justify-center gap-2 cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--wa-brand-fill)' }}
          >
            <Upload className="w-4 h-4" />
            Upload .zip / .txt / .json / .db
          </button>
          {chats.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                chats.forEach((c) => c.mediaStore.dispose());
                voicePlayerStore.stop();
                await clearAllSavedChatFiles();
                setChats([]);
                setActiveChatId(null);
                setChatIdbKey({});
              }}
              className="w-full py-1 text-[11.5px] hover:underline cursor-pointer"
              style={{ color: 'var(--wa-text-muted)' }}
            >
              Clear saved chats from browser
            </button>
          )}
        </div>
      </aside>

      {/* MAIN CHAT PANEL */}
      <main
        className={`${
          !activeChat ? 'hidden md:flex' : 'flex'
        } flex-1 min-w-0 h-full overflow-hidden`}
      >
        {activeChat ? (
          <>
            <div className={`${infoOpen ? 'hidden xl:flex' : 'flex'} flex-1 min-w-0 h-full`}>
              <ChatView
                chat={activeChat}
                displayTitle={getChatDisplayTitle(activeChat)}
                contactAliases={contactAliases}
                contactAvatars={contactAvatars}
                headerAvatarUrl={getChatAvatarUrl(activeChat)}
                starredIds={activeStarredIds}
                onToggleStar={handleToggleStar}
                dateRange={activeDateRange}
                onClearDateRange={() =>
                  setDateRangeByChat((prev) => ({
                    ...prev,
                    [activeChat.id]: { from: '', to: '' },
                  }))
                }
                onRenameContact={handleRenameContact}
                meSender={activeMeSender}
                onSwapMe={handleSwapMe}
                onBackMobile={() => setActiveChatId(null)}
                infoOpen={infoOpen}
                onToggleInfo={() => setInfoOpen((o) => !o)}
                onOpenMedia={handleOpenMedia}
                onPreviewDoc={handlePreviewDoc}
                resolvedTheme={resolved}
                onToggleTheme={toggleTheme}
                showDoodle={showDoodle}
                externalJumpRequest={jumpRequest}
              />
            </div>

            {infoOpen && (
              <InfoDrawer
                chat={activeChat}
                displayTitle={getChatDisplayTitle(activeChat)}
                contactAliases={contactAliases}
                contactAvatars={contactAvatars}
                profileAvatarUrl={getChatAvatarUrl(activeChat)}
                starredIds={activeStarredIds}
                onToggleStar={handleToggleStar}
                dateRange={activeDateRange}
                onChangeDateRange={(next) =>
                  setDateRangeByChat((prev) => ({ ...prev, [activeChat.id]: next }))
                }
                onRenameContact={handleRenameContact}
                onSetAvatar={handleSetAvatar}
                meSender={activeMeSender}
                onChangeMeSender={handleChangeMe}
                onClose={() => setInfoOpen(false)}
                onJumpToDate={(dateKey) => {
                  setJumpRequest((prev) => ({ dateKey, seq: (prev?.seq ?? 0) + 1 }));
                  if (window.innerWidth < 1280) setInfoOpen(false);
                }}
                onJumpToMessage={(messageId) => {
                  setJumpRequest((prev) => ({ messageId, seq: (prev?.seq ?? 0) + 1 }));
                  if (window.innerWidth < 1280) setInfoOpen(false);
                }}
                onOpenMedia={handleOpenMedia}
                onPreviewDoc={handlePreviewDoc}
                themePreference={preference}
                systemScheme={systemScheme}
                onChangeTheme={setPreference}
                showDoodle={showDoodle}
                onToggleDoodle={() => setShowDoodle((d) => !d)}
              />
            )}
          </>
        ) : (
          <EmptyState onPickFile={triggerPickFile} showDoodle={showDoodle} />
        )}
      </main>

      {/* Media & PDF Lightbox (<dialog>) */}
      {activeChat && (
        <MediaLightbox
          items={lightboxState?.items ?? []}
          activeIndex={lightboxState?.index ?? null}
          mediaStore={activeChat.mediaStore}
          senderColorMap={senderColorMap}
          contactAliases={contactAliases}
          onClose={() => setLightboxState(null)}
          onChangeIndex={(index) =>
            setLightboxState((prev) => (prev ? { ...prev, index } : null))
          }
          onJumpToMessage={(messageId) =>
            setJumpRequest((prev) => ({ messageId, seq: (prev?.seq ?? 0) + 1 }))
          }
        />
      )}

      {/* Database Chat Picker Dialog (lazy-loaded msgstore.db) */}
      <DatabaseChatPickerDialog
        loadedDb={loadedDb}
        onClose={handleCloseDbPicker}
        onImportChats={handleImportDbChats}
      />

      {/* Drag & Drop Full-Viewport Overlay */}
      {dragging && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-8 backdrop-blur-xs pointer-events-none"
          style={{ backgroundColor: 'rgba(0, 168, 132, 0.18)' }}
        >
          <div
            className="rounded-2xl border-2 border-dashed px-12 py-10 text-center shadow-2xl"
            style={{
              backgroundColor: 'var(--wa-panel-bg)',
              borderColor: 'var(--wa-teal-bright)',
            }}
          >
            <Upload className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--wa-teal-bright)' }} />
            <div className="text-[19px] font-medium">Drop WhatsApp export to open</div>
            <div className="text-[13px] mt-1" style={{ color: 'var(--wa-text-secondary)' }}>
              Supports .zip archives (with media) and .txt transcripts
            </div>
          </div>
        </div>
      )}

      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs">
          <div
            className="rounded-2xl px-8 py-6 flex items-center gap-4 shadow-2xl border"
            style={{
              backgroundColor: 'var(--wa-panel-bg)',
              borderColor: 'var(--wa-border)',
            }}
          >
            <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--wa-teal-bright)' }} />
            <div>
              <div className="text-[15px] font-medium">{loading.label}</div>
              <div className="text-[12px]" style={{ color: 'var(--wa-text-secondary)' }}>
                Processing locally inside your browser
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorMsg && (
        <div
          role="alert"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] rounded-xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3 text-white text-[13.5px]"
          style={{ backgroundColor: '#d93025' }}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="p-1 rounded-full hover:bg-white/20 cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
