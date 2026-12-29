import {
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Monitor,
  Moon,
  Play,
  Smile,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMediaUrl } from '../hooks/useMediaUrl';
import type { ChatMessage, MediaStore, ParsedChat, ThemePreference } from '../lib/types';
import { formatFileSize, formatShortDateLabel, getSenderColor } from '../lib/whatsappParser';
import { Avatar } from './Avatar';
import { AudioListSection } from './info/AudioListSection';
import { CalendarHeatmapSection, type DateRangeFilter } from './info/CalendarHeatmapSection';
import { ContactsAliasSection } from './info/ContactsAliasSection';
import { ExportReportSection } from './info/ExportReportSection';
import { FilterPills } from './info/FilterPills';
import { StarredSection } from './info/StarredSection';
import { StickerGridSection } from './info/StickerGridSection';

type DrawerTab = 'overview' | 'starred' | 'media' | 'audio' | 'docs' | 'links' | 'stickers';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function MediaGridTile({
  mediaStore,
  msg,
  onClick,
}: {
  mediaStore: MediaStore;
  msg: ChatMessage;
  onClick: () => void;
}) {
  const { url } = useMediaUrl(mediaStore, msg.attachment?.zipPath);
  const isVideo = msg.attachment?.kind === 'video';
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative aspect-square rounded-md overflow-hidden bg-black/15 group cursor-pointer"
      title={`${formatShortDateLabel(msg.dateKey)} • ${msg.attachment?.displayName ?? ''}`}
    >
      {url &&
        (isVideo ? (
          <video
            src={`${url}#t=0.5`}
            muted
            playsInline
            preload="auto"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ) : (
          <img
            src={url}
            alt={msg.attachment?.displayName ?? 'Media'}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
          />
        ))}
      {isVideo && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
          <Play className="w-6 h-6 fill-current" />
        </span>
      )}
    </button>
  );
}

function EmptyTabState({ icon: Icon, text }: { icon: typeof ImageIcon; text: string }) {
  return (
    <div className="h-48 flex flex-col items-center justify-center text-center gap-2 opacity-65">
      <Icon className="w-9 h-9" style={{ color: 'var(--wa-text-muted)' }} />
      <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
        {text}
      </p>
    </div>
  );
}

function formatHourLabel(h: number): string {
  if (h === 0) return '12 am';
  if (h === 12) return '12 pm';
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}

interface InfoDrawerProps {
  chat: ParsedChat;
  displayTitle: string;
  contactAliases: Record<string, string>;
  contactAvatars: Record<string, string>;
  profileAvatarUrl?: string | null;
  starredIds: Set<number>;
  onToggleStar: (messageId: number) => void;
  dateRange: DateRangeFilter;
  onChangeDateRange: (next: DateRangeFilter) => void;
  onRenameContact: (rawName: string, alias: string) => void;
  onSetAvatar: (rawName: string, dataUrl: string | null) => void;
  meSender: string | null;
  onChangeMeSender: (sender: string) => void;
  onClose: () => void;
  onJumpToDate: (dateKey: string) => void;
  onJumpToMessage: (messageId: number) => void;
  onOpenMedia: (messageId: number) => void;
  onPreviewDoc: (message: ChatMessage) => void;
  themePreference: ThemePreference;
  systemScheme: 'light' | 'dark';
  onChangeTheme: (pref: ThemePreference) => void;
  showDoodle: boolean;
  onToggleDoodle: () => void;
}

export function InfoDrawer({
  chat,
  displayTitle,
  contactAliases,
  contactAvatars,
  profileAvatarUrl,
  starredIds,
  onToggleStar,
  dateRange,
  onChangeDateRange,
  onRenameContact,
  onSetAvatar,
  meSender,
  onChangeMeSender,
  onClose,
  onJumpToDate,
  onJumpToMessage,
  onOpenMedia,
  onPreviewDoc,
  themePreference,
  systemScheme,
  onChangeTheme,
  showDoodle,
  onToggleDoodle,
}: InfoDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [activityPerson, setActivityPerson] = useState('ALL');

  useEffect(() => {
    setActivityPerson('ALL');
  }, [chat.id]);

  const { stats } = chat;
  const nameOf = (raw: string | null | undefined) => {
    if (!raw) return 'Contact';
    return contactAliases[raw]?.trim() || raw;
  };

  const senderColorMap = new Map<string, string>();
  chat.participants.forEach((p, idx) => senderColorMap.set(p, getSenderColor(p, idx)));

  const selectedSenderStats =
    activityPerson !== 'ALL'
      ? (stats.senderStats.find((s) => s.sender === activityPerson) ?? null)
      : null;

  const activeHourlyCounts = selectedSenderStats?.hourlyCounts ?? stats.hourlyCounts;
  const activeWeekdayCounts = selectedSenderStats?.weekdayCounts ?? stats.weekdayCounts;
  const activeTopEmojis = selectedSenderStats?.topEmojis ?? stats.topEmojis;
  const activeTotalCount = selectedSenderStats?.count ?? stats.totalMessages;
  const activeBarColor = selectedSenderStats?.color ?? 'var(--wa-teal-bright)';

  const maxHour = Math.max(1, ...activeHourlyCounts);
  const maxWeekday = Math.max(1, ...activeWeekdayCounts);
  const peakHourIdx = activeHourlyCounts.indexOf(Math.max(...activeHourlyCounts));
  const peakWeekdayIdx = activeWeekdayCounts.indexOf(Math.max(...activeWeekdayCounts));

  const tabs: Array<{ id: DrawerTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Info' },
    { id: 'starred', label: 'Starred', count: starredIds.size || undefined },
    { id: 'media', label: 'Media', count: chat.mediaItems.length },
    { id: 'audio', label: 'Audio', count: chat.audioItems.length },
    { id: 'docs', label: 'Docs', count: chat.documentItems.length },
    { id: 'links', label: 'Links', count: chat.linkItems.length },
    { id: 'stickers', label: 'Stickers', count: chat.stickerItems.length },
  ];

  return (
    <aside
      className="w-full xl:w-[360px] 2xl:w-[400px] h-full shrink-0 flex flex-col border-l z-20"
      style={{
        backgroundColor: 'var(--wa-panel-bg)',
        borderColor: 'var(--wa-border)',
      }}
      aria-label="Chat info and analytics"
    >
      {/* Header */}
      <div
        className="h-[60px] px-4 flex items-center gap-4 border-b shrink-0"
        style={{
          backgroundColor: 'var(--wa-header-bg)',
          borderColor: 'var(--wa-border)',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
          style={{ color: 'var(--wa-text-secondary)' }}
          aria-label="Close chat info"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="text-[15.5px] font-medium">Chat info & stats</h2>
      </div>

      {/* Tabs */}
      <div
        className="flex border-b shrink-0 overflow-x-auto wa-scroll"
        style={{ borderColor: 'var(--wa-border)' }}
        role="tablist"
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className="flex-1 min-w-fit px-3 py-2.5 text-[12.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer"
              style={{
                borderColor: active ? 'var(--wa-teal)' : 'transparent',
                color: active ? 'var(--wa-teal)' : 'var(--wa-text-secondary)',
              }}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1 opacity-70 tabular-nums">{t.count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto wa-scroll p-4 space-y-4">
        {tab === 'overview' && (
          <>
            {/* Profile */}
            <div className="flex flex-col items-center text-center py-2">
              <Avatar
                name={displayTitle}
                imageUrl={profileAvatarUrl}
                sizeClass="w-20 h-20"
                textClass="text-2xl"
              />
              <h3 className="mt-3 text-[18px] font-medium">{displayTitle}</h3>
              <p className="text-[12.5px] mt-0.5" style={{ color: 'var(--wa-text-secondary)' }}>
                {chat.participants.length} participants • {stats.totalMessages.toLocaleString()} messages
              </p>
              {stats.firstDate && stats.lastDate && (
                <p className="text-[11.5px] mt-1" style={{ color: 'var(--wa-text-muted)' }}>
                  {stats.firstDate.toLocaleDateString()} — {stats.lastDate.toLocaleDateString()}
                </p>
              )}
            </div>

            {/* Perspective selector */}
            <section className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
              <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--wa-text-secondary)' }}>
                <UserCheck className="w-3.5 h-3.5" style={{ color: 'var(--wa-teal)' }} />
                Viewing as (Outgoing side)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {chat.participants.map((p) => {
                  const selected = p === meSender;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChangeMeSender(p)}
                      className="px-3 py-1.5 rounded-full text-[12.5px] font-medium transition-colors cursor-pointer border"
                      style={{
                        backgroundColor: selected ? 'var(--wa-teal-soft)' : 'var(--wa-panel-bg)',
                        borderColor: selected ? 'var(--wa-teal-bright)' : 'var(--wa-border-strong)',
                        color: selected ? 'var(--wa-teal)' : 'var(--wa-text-primary)',
                      }}
                    >
                      {nameOf(p)}
                    </button>
                  );
                })}
              </div>
            </section>

            <ContactsAliasSection
              participants={chat.participants}
              contactAliases={contactAliases}
              contactAvatars={contactAvatars}
              onRenameContact={onRenameContact}
              onSetAvatar={onSetAvatar}
            />

            <CalendarHeatmapSection
              dateCounts={stats.dateCounts}
              dateRange={dateRange}
              onChangeDateRange={onChangeDateRange}
              onJumpToDate={onJumpToDate}
            />

            <ExportReportSection
              chat={chat}
              displayTitle={displayTitle}
              nameOf={nameOf}
              meSender={meSender}
              dateRange={dateRange}
            />

            {/* Jump to Date */}
            {stats.dateCounts.length > 0 && (
              <section className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
                <label
                  htmlFor="wa-jump-date"
                  className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider mb-2"
                  style={{ color: 'var(--wa-text-secondary)' }}
                >
                  <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--wa-teal)' }} />
                  Jump to date
                </label>
                <select
                  id="wa-jump-date"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onJumpToDate(e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="w-full rounded-lg px-3 py-2 text-[13px] border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--wa-input-bg)',
                    borderColor: 'var(--wa-border-strong)',
                    color: 'var(--wa-text-primary)',
                  }}
                >
                  <option value="" disabled>
                    Choose from {stats.dateCounts.length} active days…
                  </option>
                  {stats.dateCounts.map((dc) => (
                    <option key={dc.dateKey} value={dc.dateKey}>
                      {dc.label} ({dc.count} msgs)
                    </option>
                  ))}
                </select>
              </section>
            )}

            {/* Quick Stats */}
            <section className="grid grid-cols-2 gap-2.5">
              {[
                { label: 'Messages', value: stats.totalMessages.toLocaleString() },
                { label: 'Words', value: stats.totalWords.toLocaleString() },
                { label: 'Active days', value: `${stats.dateCount}` },
                { label: 'Longest streak', value: `${stats.longestStreakDays}d` },
                { label: 'Media sent', value: stats.totalMedia.toLocaleString() },
                { label: 'Links shared', value: stats.totalLinks.toLocaleString() },
              ].map((item) => (
                <div key={item.label} className="rounded-xl p-3" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
                  <div className="text-[11.5px]" style={{ color: 'var(--wa-text-secondary)' }}>
                    {item.label}
                  </div>
                  <div className="text-[20px] font-semibold mt-0.5 tabular-nums">{item.value}</div>
                </div>
              ))}
            </section>

            {/* Busiest Day */}
            {stats.busiestDay && (
              <button
                type="button"
                onClick={() => onJumpToDate(stats.busiestDay!.dateKey)}
                className="w-full text-left rounded-xl p-3.5 transition-colors hover:opacity-90 cursor-pointer flex items-center justify-between"
                style={{ backgroundColor: 'var(--wa-teal-soft)' }}
              >
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--wa-teal)' }}>
                    Busiest day
                  </div>
                  <div className="text-[14.5px] font-semibold mt-0.5">{stats.busiestDay.label}</div>
                </div>
                <div className="text-right">
                  <div className="text-[18px] font-bold tabular-nums" style={{ color: 'var(--wa-teal)' }}>
                    {stats.busiestDay.count}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--wa-text-secondary)' }}>
                    Jump →
                  </div>
                </div>
              </button>
            )}

            {/* Participant Activity */}
            <section className="rounded-xl p-3.5 space-y-2.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
              <div className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--wa-text-secondary)' }}>
                Participant activity
              </div>
              <div className="flex h-2.5 rounded-full overflow-hidden gap-[2px]">
                {stats.senderStats.map((s) => (
                  <div
                    key={s.sender}
                    style={{
                      width: `${(s.count / Math.max(1, stats.totalMessages)) * 100}%`,
                      backgroundColor: s.color,
                    }}
                    title={`${nameOf(s.sender)}: ${s.count}`}
                  />
                ))}
              </div>
              <div className="space-y-1.5 pt-1">
                {stats.senderStats.map((s) => {
                  const pct = Math.round((s.count / Math.max(1, stats.totalMessages)) * 100);
                  const isFocused = activityPerson === s.sender;
                  return (
                    <button
                      key={s.sender}
                      type="button"
                      onClick={() =>
                        setActivityPerson((cur) => (cur === s.sender ? 'ALL' : s.sender))
                      }
                      className="w-full text-left text-[12.5px] rounded-lg px-2 py-1.5 -mx-2 transition-colors cursor-pointer hover:bg-black/5"
                      style={isFocused ? { backgroundColor: 'var(--wa-teal-soft)' } : undefined}
                      title={`Filter hourly, daily & emoji stats to ${nameOf(s.sender)}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 truncate font-medium">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                          <span className="truncate">{nameOf(s.sender)}</span>
                        </span>
                        <span className="tabular-nums shrink-0" style={{ color: 'var(--wa-text-secondary)' }}>
                          {s.count.toLocaleString()} ({pct}%)
                        </span>
                      </div>
                      <div className="pl-4.5 mt-0.5 text-[11px] flex flex-wrap gap-x-2.5" style={{ color: 'var(--wa-text-muted)' }}>
                        <span>{s.words.toLocaleString()} words</span>
                        {s.stickerCount > 0 && <span>{s.stickerCount} stickers</span>}
                        {s.voiceCount > 0 && <span>{s.voiceCount} voice</span>}
                        {s.imageCount > 0 && <span>{s.imageCount} photos</span>}
                        {s.videoCount > 0 && <span>{s.videoCount} videos</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <FilterPills
              title="Filter activity charts"
              summaryText={`${activeTotalCount.toLocaleString()} msgs`}
              selected={activityPerson}
              items={stats.senderStats.map((s) => ({
                value: s.sender,
                label: nameOf(s.sender),
                color: s.color,
              }))}
              onSelect={setActivityPerson}
            />

            {/* Hourly Activity */}
            <section className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="text-[12px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--wa-text-secondary)' }}>
                  Activity by hour
                </div>
                {activeTotalCount > 0 && (
                  <span className="text-[11px] shrink-0" style={{ color: 'var(--wa-text-muted)' }}>
                    Peak: {formatHourLabel(peakHourIdx)}
                  </span>
                )}
              </div>
              <div className="flex items-end gap-[3px] h-20">
                {activeHourlyCounts.map((cnt, h) => (
                  <div key={h} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                    <div
                      className="w-full rounded-t-[2px] transition-all duration-200 group-hover:opacity-100 opacity-90"
                      style={{
                        height: `${Math.max(cnt > 0 ? 6 : 2, (cnt / maxHour) * 100)}%`,
                        backgroundColor: cnt > 0 ? activeBarColor : 'var(--wa-border-strong)',
                      }}
                      title={`${selectedSenderStats ? `${nameOf(selectedSenderStats.sender)} • ` : ''}${formatHourLabel(h)} — ${cnt} messages`}
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-[10px] mt-1.5 tabular-nums" style={{ color: 'var(--wa-text-muted)' }}>
                <span>12a</span>
                <span>6a</span>
                <span>12p</span>
                <span>6p</span>
                <span>11p</span>
              </div>
            </section>

            {/* Weekday Activity */}
            <section className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--wa-text-secondary)' }}>
                  Activity by day
                </div>
                {activeTotalCount > 0 && (
                  <span className="text-[11px] shrink-0" style={{ color: 'var(--wa-text-muted)' }}>
                    Peak: {WEEKDAYS[peakWeekdayIdx]}
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {WEEKDAYS.map((day, idx) => {
                  const cnt = activeWeekdayCounts[idx];
                  return (
                    <div key={day} className="flex items-center gap-2 text-[11.5px]">
                      <span className="w-8 shrink-0" style={{ color: 'var(--wa-text-secondary)' }}>
                        {day}
                      </span>
                      <div className="flex-1 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--wa-border)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${(cnt / maxWeekday) * 100}%`,
                            backgroundColor: activeBarColor,
                          }}
                        />
                      </div>
                      <span className="w-9 text-right tabular-nums" style={{ color: 'var(--wa-text-muted)' }}>
                        {cnt}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Top Emojis */}
            {stats.topEmojis.length > 0 && (
              <section className="rounded-xl p-3.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--wa-text-secondary)' }}>
                    <Smile className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--wa-teal)' }} />
                    <span>Top emojis</span>
                  </div>
                  {selectedSenderStats && (
                    <span className="inline-flex items-center gap-1 text-[11px] shrink-0 max-w-[140px]" style={{ color: 'var(--wa-text-muted)' }}>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: selectedSenderStats.color }} />
                      <span className="truncate">{nameOf(selectedSenderStats.sender)}</span>
                    </span>
                  )}
                </div>
                {activeTopEmojis.length === 0 ? (
                  <p className="text-[12px] py-3 text-center" style={{ color: 'var(--wa-text-muted)' }}>
                    No emojis sent by {nameOf(selectedSenderStats?.sender)}.
                  </p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {activeTopEmojis.map((e) => (
                      <div key={e.emoji} className="flex flex-col items-center py-1.5 rounded-lg" style={{ backgroundColor: 'var(--wa-panel-bg)' }}>
                        <span className="text-[22px] leading-tight">{e.emoji}</span>
                        <span className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--wa-text-secondary)' }}>
                          {e.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Appearance */}
            <section className="rounded-xl p-3.5 space-y-3" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
              <div className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--wa-text-secondary)' }}>
                Appearance
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  { id: 'system', label: `Auto (${systemScheme})`, icon: Monitor },
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as const).map(({ id, label, icon: Icon }) => {
                  const active = themePreference === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeTheme(id)}
                      className="flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--wa-teal-soft)' : 'var(--wa-panel-bg)',
                        borderColor: active ? 'var(--wa-teal-bright)' : 'var(--wa-border)',
                        color: active ? 'var(--wa-teal)' : 'var(--wa-text-secondary)',
                      }}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="truncate max-w-full">{label}</span>
                    </button>
                  );
                })}
              </div>
              <label className="flex items-center justify-between text-[13px] cursor-pointer">
                <span>Doodle wallpaper</span>
                <input
                  type="checkbox"
                  checked={showDoodle}
                  onChange={onToggleDoodle}
                  className="w-4 h-4 cursor-pointer"
                />
              </label>
            </section>

            {/* Archive Meta */}
            <div className="text-[11.5px] px-1 space-y-0.5" style={{ color: 'var(--wa-text-muted)' }}>
              <div>File: {chat.sourceFilename} ({formatFileSize(chat.fileSizeBytes)})</div>
              {stats.uniqueFilesInZip > 0 && <div>Unique media files in zip: {stats.uniqueFilesInZip}</div>}
              <div>Date format detected: {chat.dateOrder === 'DMY' ? 'DD/MM/YYYY' : 'MM/DD/YYYY'}</div>
              {stats.missingFilesCount > 0 && (
                <div>Referenced attachments missing from zip: {stats.missingFilesCount}</div>
              )}
            </div>
          </>
        )}

        {tab === 'starred' && (
          <StarredSection
            messages={chat.messages}
            starredIds={starredIds}
            nameOf={nameOf}
            onJumpToMessage={onJumpToMessage}
            onToggleStar={onToggleStar}
          />
        )}

        {tab === 'media' && (
          chat.mediaItems.length === 0 ? (
            <EmptyTabState icon={ImageIcon} text="No photos or videos in this archive." />
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {chat.mediaItems.map((msg) => (
                <MediaGridTile
                  key={msg.id}
                  mediaStore={chat.mediaStore}
                  msg={msg}
                  onClick={() => onOpenMedia(msg.id)}
                />
              ))}
            </div>
          )
        )}

        {tab === 'audio' && (
          <AudioListSection
            chatId={chat.id}
            audioItems={chat.audioItems}
            senderStats={stats.senderStats}
            senderColorMap={senderColorMap}
            mediaStore={chat.mediaStore}
            nameOf={nameOf}
            onJumpToMessage={onJumpToMessage}
          />
        )}

        {tab === 'docs' && (
          chat.documentItems.length === 0 ? (
            <EmptyTabState icon={FileText} text="No documents in this archive." />
          ) : (
            <div className="space-y-2">
              {chat.documentItems.map((msg) => (
                <div key={msg.id} className="rounded-xl p-3 flex items-center gap-3" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
                  <FileText className="w-6 h-6 shrink-0" style={{ color: 'var(--wa-teal)' }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-medium truncate">{msg.attachment!.displayName}</div>
                    <div className="text-[11.5px]" style={{ color: 'var(--wa-text-secondary)' }}>
                      {formatFileSize(msg.attachment!.sizeBytes)} • {formatShortDateLabel(msg.dateKey)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(msg.attachment!.extension === 'pdf' ||
                      msg.attachment!.displayName.toLowerCase().endsWith('.pdf')) && (
                      <button
                        type="button"
                        onClick={() => onPreviewDoc(msg)}
                        className="px-2 py-1 rounded text-[11px] font-semibold hover:bg-black/10 cursor-pointer"
                        style={{ color: 'var(--wa-teal)' }}
                      >
                        View
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        chat.mediaStore.downloadFile(msg.attachment!.zipPath!, msg.attachment!.displayName)
                      }
                      className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
                      style={{ color: 'var(--wa-text-secondary)' }}
                      aria-label={`Download ${msg.attachment!.displayName}`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'links' && (
          chat.linkItems.length === 0 ? (
            <EmptyTabState icon={Link2} text="No links found in this chat." />
          ) : (
            <div className="space-y-2">
              {chat.linkItems.map((item, idx) => (
                <div key={`${item.message.id}-${idx}`} className="rounded-xl p-3 space-y-1.5" style={{ backgroundColor: 'var(--wa-card-bg)' }}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="wa-link text-[13px] font-medium inline-flex items-start gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-all">{item.url}</span>
                  </a>
                  <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--wa-text-secondary)' }}>
                    <span>
                      {nameOf(item.message.sender)} • {formatShortDateLabel(item.message.dateKey)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToMessage(item.message.id)}
                      className="font-medium hover:underline cursor-pointer"
                      style={{ color: 'var(--wa-teal)' }}
                    >
                      Jump
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'stickers' && (
          <StickerGridSection
            chatId={chat.id}
            messages={chat.messages}
            stickerItems={chat.stickerItems}
            senderStats={stats.senderStats}
            mediaStore={chat.mediaStore}
            nameOf={nameOf}
            onJumpToMessage={onJumpToMessage}
          />
        )}
      </div>
    </aside>
  );
}
