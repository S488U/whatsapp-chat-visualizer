import type { Database, SqlJsStatic } from 'sql.js';
import type { ChatMessage, MediaStore, MessageKind, MessageReaction, ParsedChat, ReplyPreview } from '../types';
import {
  analyzeEmojiOnly,
  extractLinks,
  finalizeParsedChat,
  formatDateKey,
  formatTimeLabel,
} from '../whatsappParser';
import { hasColumn, inspectMsgstoreSchema, type MsgstoreSchemaInfo } from './schemaDetect';

export interface DbChatSummary {
  id: string;
  title: string;
  jid: string;
  isGroup: boolean;
  messageCount: number;
  lastTimestamp: number | null;
  lastPreview: string;
}

export interface LoadedMsgstoreDb {
  filename: string;
  fileSizeBytes: number;
  schemaKind: 'modern' | 'legacy';
  chats: DbChatSummary[];
  extractChat: (chatSummary: DbChatSummary) => ParsedChat;
  dispose: () => void;
}

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = import('sql.js').then(({ default: initSqlJs }) =>
      initSqlJs({
        locateFile: (file: string) => (file.endsWith('.wasm') ? '/sql-wasm.wasm' : file),
      }),
    );
  }
  return sqlJsPromise;
}

function formatJid(raw: string | null | undefined): string {
  if (!raw) return 'Contact';
  const cleaned = raw.trim();
  const userPart = cleaned.split('@')[0];
  if (/^\d{7,15}$/.test(userPart)) {
    return `+${userPart}`;
  }
  return userPart || cleaned;
}

function createEmptyMediaStore(): MediaStore {
  return {
    getUrl: async () => null,
    getCachedUrl: () => null,
    getArrayBuffer: async () => null,
    getSize: () => null,
    downloadFile: async () => {},
    dispose: () => {},
    waveformCache: new Map(),
  };
}

function mapMessageTypeLabel(typeCode: number): { kind: MessageKind; label: string } {
  // Common WhatsApp Android message_type integers
  switch (typeCode) {
    case 0:
      return { kind: 'text', label: '' };
    case 1:
      return { kind: 'omitted', label: 'Photo (not bundled in DB)' };
    case 2:
      return { kind: 'omitted', label: 'Audio / Voice note (not bundled in DB)' };
    case 3:
      return { kind: 'omitted', label: 'Video (not bundled in DB)' };
    case 5:
      return { kind: 'location', label: 'Shared location' };
    case 7:
      return { kind: 'system', label: '' };
    case 9:
      return { kind: 'omitted', label: 'Document (not bundled in DB)' };
    case 11:
      return { kind: 'deleted', label: 'This message was deleted' };
    case 13:
      return { kind: 'omitted', label: 'GIF (not bundled in DB)' };
    case 15:
      return { kind: 'deleted', label: 'This message was deleted' };
    case 20:
      return { kind: 'omitted', label: 'Sticker (not bundled in DB)' };
    case 42:
    case 43:
    case 62:
      return { kind: 'view_once', label: 'View once media' };
    default:
      return { kind: 'text', label: '' };
  }
}

function normalizeTs(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return Date.now();
  return num < 1e12 ? num * 1000 : num;
}

function rowsToObjects(db: Database, sql: string, params: Array<string | number | null> = []): Array<Record<string, unknown>> {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const out: Array<Record<string, unknown>> = [];
    while (stmt.step()) {
      out.push(stmt.getAsObject());
    }
    return out;
  } finally {
    stmt.free();
  }
}

function listModernChats(db: Database, schema: MsgstoreSchemaInfo): DbChatSummary[] {
  const hasSubject = hasColumn(schema, 'chat', 'subject');
  const hasSortTs = hasColumn(schema, 'chat', 'sort_timestamp');
  const sql = `
    SELECT
      c._id AS chat_id,
      j.raw_string AS jid,
      ${hasSubject ? 'c.subject' : 'NULL'} AS subject,
      ${hasSortTs ? 'c.sort_timestamp' : 'NULL'} AS sort_ts,
      COUNT(m._id) AS msg_count,
      MAX(m.timestamp) AS max_ts
    FROM chat c
    JOIN jid j ON j._id = c.jid_row_id
    LEFT JOIN message m ON m.chat_row_id = c._id
    GROUP BY c._id
    HAVING msg_count > 0
    ORDER BY COALESCE(max_ts, sort_ts, 0) DESC
  `;
  const rows = rowsToObjects(db, sql);
  return rows
    .filter((r) => {
      const jid = String(r.jid ?? '');
      return !jid.endsWith('@broadcast') && jid !== 'status@broadcast';
    })
    .map((r) => {
      const jid = String(r.jid ?? '');
      const subject = typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim() : null;
      const isGroup = jid.endsWith('@g.us');
      const ts = r.max_ts ? normalizeTs(r.max_ts) : null;
      return {
        id: String(r.chat_id),
        title: subject ?? formatJid(jid),
        jid,
        isGroup,
        messageCount: Number(r.msg_count ?? 0),
        lastTimestamp: ts,
        lastPreview: isGroup ? 'Group chat (SQLite)' : 'Direct chat (SQLite)',
      };
    });
}

function listLegacyChats(db: Database): DbChatSummary[] {
  const sql = `
    SELECT
      key_remote_jid AS jid,
      COUNT(_id) AS msg_count,
      MAX(timestamp) AS max_ts
    FROM messages
    WHERE key_remote_jid IS NOT NULL AND key_remote_jid != 'status@broadcast'
    GROUP BY key_remote_jid
    HAVING msg_count > 0
    ORDER BY COALESCE(max_ts, 0) DESC
  `;
  const rows = rowsToObjects(db, sql);
  return rows.map((r) => {
    const jid = String(r.jid ?? '');
    const isGroup = jid.endsWith('@g.us');
    return {
      id: jid,
      title: formatJid(jid),
      jid,
      isGroup,
      messageCount: Number(r.msg_count ?? 0),
      lastTimestamp: r.max_ts ? normalizeTs(r.max_ts) : null,
      lastPreview: isGroup ? 'Group chat (SQLite)' : 'Direct chat (SQLite)',
    };
  });
}

function extractModernChat(
  db: Database,
  schema: MsgstoreSchemaInfo,
  chat: DbChatSummary,
  sourceFilename: string,
  fileSizeBytes: number,
): ParsedChat {
  const hasQuoted = schema.tables.has('message_quoted');
  const hasReactions =
    schema.tables.has('message_add_on') && schema.tables.has('message_add_on_reaction');
  const hasMedia = schema.tables.has('message_media');
  const hasLocation = schema.tables.has('message_location');

  const senderCol = hasColumn(schema, 'message', 'sender_jid_row_id')
    ? 'sj.raw_string'
    : 'NULL';
  const senderJoin = hasColumn(schema, 'message', 'sender_jid_row_id')
    ? 'LEFT JOIN jid sj ON sj._id = m.sender_jid_row_id'
    : '';
  const typeCol = hasColumn(schema, 'message', 'message_type') ? 'm.message_type' : '0';
  const textCol = hasColumn(schema, 'message', 'text_data') ? 'm.text_data' : 'NULL';
  const keyIdCol = hasColumn(schema, 'message', 'key_id') ? 'm.key_id' : 'NULL';
  const mediaJoin = hasMedia ? 'LEFT JOIN message_media mm ON mm.message_row_id = m._id' : '';
  const mediaCols = hasMedia
    ? `${hasColumn(schema, 'message_media', 'file_path') ? 'mm.file_path' : 'NULL'} AS media_path,
       ${hasColumn(schema, 'message_media', 'mime_type') ? 'mm.mime_type' : 'NULL'} AS mime_type,`
    : 'NULL AS media_path, NULL AS mime_type,';
  const locJoin = hasLocation ? 'LEFT JOIN message_location ml ON ml.message_row_id = m._id' : '';
  const locCols = hasLocation
    ? `${hasColumn(schema, 'message_location', 'latitude') ? 'ml.latitude' : 'NULL'} AS loc_lat,
       ${hasColumn(schema, 'message_location', 'longitude') ? 'ml.longitude' : 'NULL'} AS loc_lng,`
    : 'NULL AS loc_lat, NULL AS loc_lng,';

  const msgRows = rowsToObjects(
    db,
    `SELECT
      m._id AS row_id,
      ${keyIdCol} AS key_id,
      m.from_me AS from_me,
      m.timestamp AS ts,
      ${typeCol} AS msg_type,
      ${textCol} AS text_data,
      ${senderCol} AS sender_jid,
      ${mediaCols}
      ${locCols}
      1 AS _ok
    FROM message m
    ${senderJoin}
    ${mediaJoin}
    ${locJoin}
    WHERE m.chat_row_id = ?
    ORDER BY m.timestamp ASC, m._id ASC`,
    [Number(chat.id)],
  );

  // Load quoted replies map: message_row_id -> { key_id, text_data, from_me, sender_jid }
  const quoteByRowId = new Map<number, { keyId: string | null; text: string; fromMe: boolean; senderJid: string | null }>();
  if (hasQuoted) {
    const qSenderJoin = hasColumn(schema, 'message_quoted', 'sender_jid_row_id')
      ? 'LEFT JOIN jid qj ON qj._id = q.sender_jid_row_id'
      : '';
    const qSenderCol = hasColumn(schema, 'message_quoted', 'sender_jid_row_id')
      ? 'qj.raw_string'
      : 'NULL';
    const qKeyCol = hasColumn(schema, 'message_quoted', 'key_id') ? 'q.key_id' : 'NULL';
    const qTextCol = hasColumn(schema, 'message_quoted', 'text_data') ? 'q.text_data' : 'NULL';
    const qFromMeCol = hasColumn(schema, 'message_quoted', 'from_me') ? 'q.from_me' : '0';

    const qRows = rowsToObjects(
      db,
      `SELECT
        q.message_row_id AS msg_row_id,
        ${qKeyCol} AS q_key_id,
        ${qTextCol} AS q_text,
        ${qFromMeCol} AS q_from_me,
        ${qSenderCol} AS q_sender_jid
      FROM message_quoted q
      JOIN message m ON m._id = q.message_row_id
      ${qSenderJoin}
      WHERE m.chat_row_id = ?`,
      [Number(chat.id)],
    );
    for (const qr of qRows) {
      const id = Number(qr.msg_row_id);
      if (!Number.isFinite(id)) continue;
      quoteByRowId.set(id, {
        keyId: typeof qr.q_key_id === 'string' ? qr.q_key_id : null,
        text: typeof qr.q_text === 'string' ? qr.q_text : '',
        fromMe: Number(qr.q_from_me ?? 0) === 1,
        senderJid: typeof qr.q_sender_jid === 'string' ? qr.q_sender_jid : null,
      });
    }
  }

  // Load reactions map: parent_message_row_id -> MessageReaction[]
  const reactionsByRowId = new Map<number, MessageReaction[]>();
  if (hasReactions) {
    const rSenderCol = hasColumn(schema, 'message_add_on', 'sender_jid_row_id')
      ? 'rj.raw_string'
      : 'NULL';
    const rSenderJoin = hasColumn(schema, 'message_add_on', 'sender_jid_row_id')
      ? 'LEFT JOIN jid rj ON rj._id = a.sender_jid_row_id'
      : '';
    const rFromMeCol = hasColumn(schema, 'message_add_on', 'from_me') ? 'a.from_me' : '0';

    const rRows = rowsToObjects(
      db,
      `SELECT
        a.parent_message_row_id AS parent_id,
        r.reaction AS emoji,
        ${rFromMeCol} AS from_me,
        ${rSenderCol} AS sender_jid
      FROM message_add_on a
      JOIN message_add_on_reaction r ON r.message_add_on_row_id = a._id
      JOIN message m ON m._id = a.parent_message_row_id
      ${rSenderJoin}
      WHERE m.chat_row_id = ? AND r.reaction IS NOT NULL AND r.reaction != ''`,
      [Number(chat.id)],
    );

    const groupedByMsg = new Map<number, Map<string, { count: number; senders: string[] }>>();
    for (const rr of rRows) {
      const parentId = Number(rr.parent_id);
      const emoji = String(rr.emoji ?? '');
      if (!emoji || !Number.isFinite(parentId)) continue;
      let msgMap = groupedByMsg.get(parentId);
      if (!msgMap) {
        msgMap = new Map();
        groupedByMsg.set(parentId, msgMap);
      }
      const g = msgMap.get(emoji) ?? { count: 0, senders: [] };
      g.count++;
      g.senders.push(Number(rr.from_me) === 1 ? 'You' : formatJid(String(rr.sender_jid ?? chat.jid)));
      msgMap.set(emoji, g);
    }

    for (const [parentId, emojiMap] of groupedByMsg.entries()) {
      reactionsByRowId.set(
        parentId,
        Array.from(emojiMap.entries()).map(([emoji, g]) => ({
          emoji,
          count: g.count,
          senders: g.senders,
        })),
      );
    }
  }

  // Construct ChatMessage[]
  const messages: ChatMessage[] = [];
  const senderOrder: string[] = [];
  const senderSet = new Set<string>();
  const linkItems: Array<{ url: string; message: ChatMessage }> = [];
  const keyIdToMsgId = new Map<string, number>();
  const rowIdToMsg = new Map<number, ChatMessage>();

  for (const row of msgRows) {
    const rowId = Number(row.row_id);
    const keyId = typeof row.key_id === 'string' ? row.key_id : null;
    const fromMe = Number(row.from_me ?? 0) === 1;
    const timestamp = new Date(normalizeTs(row.ts));
    const msgType = Number(row.msg_type ?? 0);
    const mapped = mapMessageTypeLabel(msgType);
    const rawText = typeof row.text_data === 'string' ? row.text_data : '';
    const sender =
      mapped.kind === 'system'
        ? null
        : fromMe
          ? 'You'
          : formatJid(
              typeof row.sender_jid === 'string' && row.sender_jid
                ? row.sender_jid
                : chat.jid,
            );

    if (sender && !senderSet.has(sender)) {
      senderSet.add(sender);
      senderOrder.push(sender);
    }

    let kind: MessageKind = mapped.kind;
    let text = rawText;
    let location: ChatMessage['location'] = null;

    if (kind === 'location') {
      const lat = typeof row.loc_lat === 'number' ? row.loc_lat : null;
      const lng = typeof row.loc_lng === 'number' ? row.loc_lng : null;
      const url =
        lat !== null && lng !== null
          ? `https://maps.google.com/?q=${lat},${lng}`
          : 'https://maps.google.com/';
      location = { url, lat, lng };
    } else if (kind === 'omitted') {
      const mediaName = typeof row.media_path === 'string' ? row.media_path.split('/').pop() : '';
      text = rawText || (mediaName ? `${mapped.label} • ${mediaName}` : mapped.label);
    } else if (kind === 'deleted') {
      text = mapped.label;
    } else if (kind === 'system' && !text) {
      continue;
    } else if (kind === 'text' && !text.trim()) {
      continue;
    }

    const links = kind === 'text' || kind === 'omitted' ? extractLinks(text) : [];
    const emojiCheck = kind === 'text' && !links.length ? analyzeEmojiOnly(text) : { isEmojiOnly: false, count: 0 };

    const msg: ChatMessage = {
      id: messages.length,
      timestamp,
      dateKey: formatDateKey(timestamp),
      timeLabel: formatTimeLabel(timestamp),
      sender,
      text,
      kind,
      edited: false,
      reactions: reactionsByRowId.get(rowId),
      isEmojiOnly: emojiCheck.isEmojiOnly,
      emojiCount: emojiCheck.count,
      attachment: null,
      location,
      links,
      isFirstInGroup: true,
      isLastInGroup: true,
    };

    messages.push(msg);
    rowIdToMsg.set(rowId, msg);
    if (keyId) keyIdToMsgId.set(keyId, msg.id);
    for (const url of links) {
      linkItems.push({ url, message: msg });
    }
  }

  // Second pass: resolve quoted replies (exact O(1) lookup by SQLite row _id)
  for (const [rowId, quote] of quoteByRowId.entries()) {
    const msg = rowIdToMsg.get(rowId);
    if (!msg) continue;
    const targetId = quote.keyId ? keyIdToMsgId.get(quote.keyId) : undefined;
    const targetMsg = targetId !== undefined ? messages[targetId] : undefined;
    const preview: ReplyPreview = {
      messageId: targetId,
      sender: quote.fromMe
        ? 'You'
        : targetMsg?.sender || formatJid(quote.senderJid || chat.jid),
      text: quote.text || targetMsg?.text || 'Quoted message',
    };
    msg.replyTo = preview;
  }

  const parsed = finalizeParsedChat(
    messages,
    senderOrder,
    sourceFilename,
    null,
    'DMY',
    [],
    [],
    [],
    new Map(),
    linkItems,
    0,
    chat.title,
  );

  // Override defaultMeSender to 'You' when present in SQLite backups
  const defaultMeSender = senderSet.has('You') ? 'You' : parsed.defaultMeSender;

  return {
    id: `db-${chat.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceFilename: `${sourceFilename} • ${chat.title}`,
    fileSizeBytes,
    loadedAt: Date.now(),
    mediaStore: createEmptyMediaStore(),
    ...parsed,
    defaultMeSender,
  };
}

function extractLegacyChat(
  db: Database,
  schema: MsgstoreSchemaInfo,
  chat: DbChatSummary,
  sourceFilename: string,
  fileSizeBytes: number,
): ParsedChat {
  const rows = rowsToObjects(
    db,
    `SELECT _id AS row_id, key_id, key_from_me AS from_me, timestamp AS ts,
            media_wa_type AS msg_type, data AS text_data, remote_resource AS sender_jid
     FROM messages
     WHERE key_remote_jid = ?
     ORDER BY timestamp ASC, _id ASC`,
    [chat.jid],
  );

  const hasQuotes = schema.tables.has('messages_quotes');
  const quotesByKeyId = new Map<string, { text: string; fromMe: boolean; senderJid: string | null }>();
  if (hasQuotes) {
    const qRows = rowsToObjects(
      db,
      `SELECT key_id, data AS q_text, key_from_me AS q_from_me, remote_resource AS q_sender
       FROM messages_quotes WHERE key_remote_jid = ?`,
      [chat.jid],
    );
    for (const q of qRows) {
      if (typeof q.key_id === 'string') {
        quotesByKeyId.set(q.key_id, {
          text: typeof q.q_text === 'string' ? q.q_text : '',
          fromMe: Number(q.q_from_me ?? 0) === 1,
          senderJid: typeof q.q_sender === 'string' ? q.q_sender : null,
        });
      }
    }
  }

  const messages: ChatMessage[] = [];
  const senderOrder: string[] = [];
  const senderSet = new Set<string>();
  const linkItems: Array<{ url: string; message: ChatMessage }> = [];

  for (const row of rows) {
    const fromMe = Number(row.from_me ?? 0) === 1;
    const mapped = mapMessageTypeLabel(Number(row.msg_type ?? 0));
    const text = typeof row.text_data === 'string' ? row.text_data : mapped.label;
    if (!text.trim()) continue;
    const sender =
      mapped.kind === 'system'
        ? null
        : fromMe
          ? 'You'
          : formatJid(typeof row.sender_jid === 'string' && row.sender_jid ? row.sender_jid : chat.jid);
    if (sender && !senderSet.has(sender)) {
      senderSet.add(sender);
      senderOrder.push(sender);
    }
    const timestamp = new Date(normalizeTs(row.ts));
    const links = mapped.kind === 'text' ? extractLinks(text) : [];
    const emojiCheck = mapped.kind === 'text' && !links.length ? analyzeEmojiOnly(text) : { isEmojiOnly: false, count: 0 };

    const keyId = typeof row.key_id === 'string' ? row.key_id : null;
    const quote = keyId ? quotesByKeyId.get(keyId) : undefined;

    const msg: ChatMessage = {
      id: messages.length,
      timestamp,
      dateKey: formatDateKey(timestamp),
      timeLabel: formatTimeLabel(timestamp),
      sender,
      text,
      kind: mapped.kind,
      edited: false,
      replyTo: quote
        ? {
            sender: quote.fromMe ? 'You' : formatJid(quote.senderJid || chat.jid),
            text: quote.text || 'Quoted message',
          }
        : undefined,
      isEmojiOnly: emojiCheck.isEmojiOnly,
      emojiCount: emojiCheck.count,
      attachment: null,
      location: null,
      links,
      isFirstInGroup: true,
      isLastInGroup: true,
    };

    messages.push(msg);
    for (const url of links) linkItems.push({ url, message: msg });
  }

  const parsed = finalizeParsedChat(
    messages,
    senderOrder,
    sourceFilename,
    null,
    'DMY',
    [],
    [],
    [],
    new Map(),
    linkItems,
    0,
    chat.title,
  );

  return {
    id: `db-legacy-${chat.id}-${Date.now()}`,
    sourceFilename: `${sourceFilename} • ${chat.title}`,
    fileSizeBytes,
    loadedAt: Date.now(),
    mediaStore: createEmptyMediaStore(),
    ...parsed,
    defaultMeSender: senderSet.has('You') ? 'You' : parsed.defaultMeSender,
  };
}

export async function openMsgstoreDatabase(file: File): Promise<LoadedMsgstoreDb> {
  const SQL = await getSqlJs();
  const buffer = await file.arrayBuffer();
  const db = new SQL.Database(new Uint8Array(buffer));
  const schema = inspectMsgstoreSchema(db);

  if (schema.kind === 'unknown') {
    db.close();
    throw new Error(
      'This SQLite file does not look like a decrypted WhatsApp msgstore.db (missing message/chat tables). Encrypted .crypt14/.crypt15 files must be decrypted first.',
    );
  }

  const chats = schema.kind === 'modern' ? listModernChats(db, schema) : listLegacyChats(db);
  if (chats.length === 0) {
    db.close();
    throw new Error('No chats with messages were found inside this WhatsApp database.');
  }

  return {
    filename: file.name,
    fileSizeBytes: file.size,
    schemaKind: schema.kind,
    chats,
    extractChat: (summary) =>
      schema.kind === 'modern'
        ? extractModernChat(db, schema, summary, file.name, file.size)
        : extractLegacyChat(db, schema, summary, file.name, file.size),
    dispose: () => {
      db.close();
    },
  };
}
