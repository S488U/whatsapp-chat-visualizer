import type { Database } from 'sql.js';

export type MsgstoreSchemaKind = 'modern' | 'legacy' | 'unknown';

export interface MsgstoreSchemaInfo {
  kind: MsgstoreSchemaKind;
  tables: Set<string>;
  columns: Map<string, Set<string>>;
}

function getColumns(db: Database, table: string): Set<string> {
  const cols = new Set<string>();
  try {
    const res = db.exec(`PRAGMA table_info("${table}")`);
    if (res.length > 0) {
      for (const row of res[0].values) {
        if (typeof row[1] === 'string') cols.add(row[1]);
      }
    }
  } catch {
    // Ignore inaccessible tables
  }
  return cols;
}

export function inspectMsgstoreSchema(db: Database): MsgstoreSchemaInfo {
  const tables = new Set<string>();
  const columns = new Map<string, Set<string>>();

  const res = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
  if (res.length > 0) {
    for (const row of res[0].values) {
      if (typeof row[0] === 'string') tables.add(row[0]);
    }
  }

  for (const t of [
    'message',
    'chat',
    'jid',
    'message_quoted',
    'message_add_on',
    'message_add_on_reaction',
    'message_media',
    'message_location',
    'message_revoked',
    'messages',
    'chat_list',
    'messages_quotes',
  ]) {
    if (tables.has(t)) {
      columns.set(t, getColumns(db, t));
    }
  }

  let kind: MsgstoreSchemaKind = 'unknown';
  if (tables.has('message') && tables.has('chat') && tables.has('jid')) {
    kind = 'modern';
  } else if (tables.has('messages')) {
    kind = 'legacy';
  }

  return { kind, tables, columns };
}

export function hasColumn(info: MsgstoreSchemaInfo, table: string, col: string): boolean {
  return info.columns.get(table)?.has(col) ?? false;
}
