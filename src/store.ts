import { Database } from "bun:sqlite";
import type { AmbientRecord } from "./record.ts";
import { dbPath } from "./paths.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
  source TEXT NOT NULL, id TEXT NOT NULL, ts TEXT NOT NULL,
  author TEXT NOT NULL CHECK (author IN ('self','other')),
  kind TEXT NOT NULL, title TEXT, text TEXT NOT NULL, url TEXT, thread TEXT,
  harvest_id TEXT,
  PRIMARY KEY (source, id)
);
CREATE TABLE IF NOT EXISTS harvests (
  id TEXT PRIMARY KEY, started_at TEXT NOT NULL, since TEXT NOT NULL, until TEXT NOT NULL,
  report TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS extracts (
  id TEXT PRIMARY KEY, harvest_id TEXT NOT NULL, source TEXT NOT NULL,
  text TEXT NOT NULL, words INTEGER NOT NULL, sensitive TEXT,
  record_keys TEXT NOT NULL, included INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS packets (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, harvest_id TEXT NOT NULL,
  prompt_version TEXT NOT NULL, assistant TEXT, text TEXT NOT NULL,
  id_map TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS digests (
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, harvest_id TEXT,
  packet_id TEXT, producer TEXT NOT NULL, prompt_version TEXT NOT NULL,
  body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY, digest_id TEXT NOT NULL, section TEXT NOT NULL,
  text TEXT NOT NULL, original_text TEXT NOT NULL, sources TEXT NOT NULL,
  sensitive TEXT, status TEXT NOT NULL DEFAULT 'unshared'
    CHECK (status IN ('unshared','approved','dropped','shared','withdrawn')),
  sensitive_confirmed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL,
  destination TEXT NOT NULL, prompt_version TEXT, ref TEXT, text TEXT NOT NULL
);
`;

export class Store {
  db: Database;
  constructor(path = dbPath()) {
    this.db = new Database(path, { create: true });
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec(SCHEMA);
  }

  putRecords(records: AmbientRecord[], harvestId?: string) {
    const stmt = this.db.prepare(
      `INSERT OR REPLACE INTO records (source,id,ts,author,kind,title,text,url,thread,harvest_id)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
    );
    this.db.transaction((rs: AmbientRecord[]) => {
      for (const r of rs)
        stmt.run(r.source, r.id, r.ts, r.author, r.kind, r.title ?? null, r.text,
          r.url ?? null, r.thread ?? null, harvestId ?? null);
    })(records);
  }

  getRecord(source: string, id: string): AmbientRecord | undefined {
    const row = this.db
      .query("SELECT source,id,ts,author,kind,title,text,url,thread FROM records WHERE source=? AND id=?")
      .get(source, id) as any;
    return row ? clean(row) : undefined;
  }

  recordsForHarvest(harvestId: string): AmbientRecord[] {
    return (this.db
      .query("SELECT source,id,ts,author,kind,title,text,url,thread FROM records WHERE harvest_id=? ORDER BY ts")
      .all(harvestId) as any[]).map(clean);
  }

  latestHarvestId(): string | undefined {
    const row = this.db.query("SELECT id FROM harvests ORDER BY started_at DESC LIMIT 1").get() as any;
    return row?.id;
  }

  log(entry: { kind: string; destination: string; promptVersion?: string; ref?: string; text: string }) {
    this.db
      .query("INSERT INTO log (at,kind,destination,prompt_version,ref,text) VALUES (?,?,?,?,?,?)")
      .run(new Date().toISOString(), entry.kind, entry.destination, entry.promptVersion ?? null,
        entry.ref ?? null, entry.text);
  }

  close() { this.db.close(); }
}

function clean(row: any): AmbientRecord {
  const r: any = {};
  for (const [k, v] of Object.entries(row)) if (v !== null) r[k] = v;
  return r as AmbientRecord;
}
