export type MediaKind = 'image' | 'sticker' | 'video' | 'voice' | 'document';

export interface AttachmentInfo {
  /** Exact filename referenced inside the exported chat .txt */
  filename: string;
  /** Matched entry path inside the .zip archive (if found) */
  zipPath: string | null;
  /** Human-friendly display name (caption if matching doc name, else stripped prefix) */
  displayName: string;
  /** File extension lowercased (may be empty for trailing-dot DOC files) */
  extension: string;
  /** Classified media type */
  kind: MediaKind;
  /** Size in bytes if available from archive metadata */
  sizeBytes: number | null;
  /** True when the chat references the file but it is absent from the zip */
  missing: boolean;
}

export interface LocationInfo {
  url: string;
  lat: number | null;
  lng: number | null;
}

export interface ContactCardInfo {
  name: string;
  phones: string[];
}

export interface PollOption {
  text: string;
  votes: number;
}

export interface PollInfo {
  question: string;
  options: PollOption[];
}

export type MessageKind =
  | 'text'
  | 'media'
  | 'deleted'
  | 'omitted'
  | 'view_once'
  | 'location'
  | 'contact'
  | 'poll'
  | 'system'
  | 'call';

export interface ReplyPreview {
  /** Referenced message id if resolved inside the chat */
  messageId?: number;
  /** Original sender name of the quoted message */
  sender: string;
  /** Snippet of quoted text (or media label) */
  text: string;
}

export interface MessageReaction {
  emoji: string;
  count: number;
  senders?: string[];
}

export interface ChatMessage {
  id: number;
  /** Local-wall-clock Date parsed from the export timestamp */
  timestamp: Date;
  /** YYYY-MM-DD key for grouping by day */
  dateKey: string;
  /** Preformatted short time e.g. "1:46 PM" */
  timeLabel: string;
  /** Sender display name, null for system messages */
  sender: string | null;
  /** Raw text body after cleaning BiDi markers / edited marker */
  text: string;
  /** Special classification */
  kind: MessageKind;
  /** True when `<This message was edited>` was present */
  edited: boolean;
  /** Optional quoted reply metadata (present in structured .json exports) */
  replyTo?: ReplyPreview;
  /** Optional emoji reactions (present in structured .json exports) */
  reactions?: MessageReaction[];
  /** True when message has 1–3 emojis and no other non-whitespace chars */
  isEmojiOnly: boolean;
  /** Count of emojis when isEmojiOnly is true */
  emojiCount: number;
  /** Attachment metadata if message references an attached file */
  attachment: AttachmentInfo | null;
  /** Location payload when kind === 'location' */
  location: LocationInfo | null;
  /** Contact vCard payload when kind === 'contact' */
  contactCard?: ContactCardInfo;
  /** Poll payload when kind === 'poll' */
  poll?: PollInfo;
  /** Extracted http(s) URLs from text */
  links: string[];
  /** Call descriptor when kind === 'call' */
  callInfo?: {
    video: boolean;
    missed: boolean;
  };
  /** Visual grouping hints relative to previous/next message */
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
}

export type TimelineItem =
  | {
      type: 'date';
      key: string;
      dateKey: string;
      label: string;
    }
  | {
      type: 'message';
      key: string;
      message: ChatMessage;
    };

export interface SenderStats {
  sender: string;
  count: number;
  words: number;
  mediaCount: number;
  stickerCount: number;
  voiceCount: number;
  imageCount: number;
  videoCount: number;
  documentCount: number;
  deletedCount: number;
  hourlyCounts: number[];
  weekdayCounts: number[];
  topEmojis: Array<{ emoji: string; count: number }>;
  color: string;
}

export interface ChatStats {
  totalMessages: number;
  systemMessages: number;
  dateCount: number;
  firstDate: Date | null;
  lastDate: Date | null;
  busiestDay: { dateKey: string; label: string; count: number } | null;
  hourlyCounts: number[];
  weekdayCounts: number[];
  topEmojis: Array<{ emoji: string; count: number }>;
  totalWords: number;
  totalLinks: number;
  totalMedia: number;
  uniqueFilesInZip: number;
  missingFilesCount: number;
  longestStreakDays: number;
  senderStats: SenderStats[];
  dateCounts: Array<{ dateKey: string; label: string; count: number }>;
}

export interface MediaStore {
  /** Lazily resolves an object URL for an archive entry path */
  getUrl: (zipPath: string) => Promise<string | null>;
  /** Synchronously checks cache for already-loaded object URL */
  getCachedUrl: (zipPath: string) => string | null;
  /** Lazily resolves raw ArrayBuffer (used for waveform decoding) */
  getArrayBuffer: (zipPath: string) => Promise<ArrayBuffer | null>;
  /** Returns file size in bytes if known */
  getSize: (zipPath: string) => number | null;
  /** Triggers browser download of a file inside the zip */
  downloadFile: (zipPath: string, suggestedName: string) => Promise<void>;
  /** Revokes all created object URLs */
  dispose: () => void;
  /** Cached decoded audio waveforms (normalized 0..1 array + duration) */
  waveformCache: Map<string, { peaks: number[]; duration: number }>;
}

export interface ParsedChat {
  id: string;
  title: string;
  sourceFilename: string;
  fileSizeBytes: number;
  loadedAt: number;
  isGroup: boolean;
  participants: string[];
  defaultMeSender: string | null;
  messages: ChatMessage[];
  timeline: TimelineItem[];
  mediaItems: ChatMessage[];
  audioItems: ChatMessage[];
  documentItems: ChatMessage[];
  stickerItems: Array<{
    zipPath: string;
    filename: string;
    count: number;
    lastMessageId: number;
    bySender: Record<string, { count: number; lastMessageId: number }>;
  }>;
  linkItems: Array<{ url: string; message: ChatMessage }>;
  dateIndexMap: Map<string, number>;
  stats: ChatStats;
  mediaStore: MediaStore;
  dateOrder: 'DMY' | 'MDY';
}

export type ThemePreference = 'system' | 'light' | 'dark';
