import { chmodSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createClient } from '@libsql/client/web'

// Database layer (2026-12-22, Vercel deploy prep).
//
// Production (Vercel): set TURSO_DATABASE_URL (libsql://… or https://…)
// + TURSO_AUTH_TOKEN and every query goes to Turso/libSQL over HTTPS via
// the fetch-based @libsql/client/web — no native binary, no local file,
// so serverless instances all share one database. DATABASE_URL /
// DATABASE_AUTH_TOKEN are accepted as aliases.
//
// Local dev (no Turso env): falls back to Node's built-in node:sqlite
// file database exactly as before (../data/smart-hsc.db, or
// SMART_HSC_DB_PATH), owner-only permissions. The SQL is identical in
// both modes; only the transport differs, so there is one query logic.
//
// Everything is async: callers must await. Multi-statement atomic
// writes go through batch() (a real transaction on Turso, BEGIN/COMMIT
// locally) — never BEGIN/COMMIT as separate execute() calls, which
// would not be one transaction over HTTP.

export type SqlValue = string | number | null
export type Stmt = { sql: string; args?: SqlValue[] }
export type DbResult = {
  rows: Record<string, unknown>[]
  changes: number
}
export interface Db {
  execute(sql: string, args?: SqlValue[]): Promise<DbResult>
  batch(stmts: Stmt[]): Promise<void>
  readonly remote: boolean
}

const remoteUrl = () =>
  process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || ''
const remoteToken = () =>
  process.env.TURSO_AUTH_TOKEN || process.env.DATABASE_AUTH_TOKEN || ''

export const isRemoteDb = () => /^(libsql|https?):\/\//.test(remoteUrl())

function remoteDb(): Db {
  const client = createClient({ url: remoteUrl(), authToken: remoteToken() })
  return {
    remote: true,
    async execute(sql, args = []) {
      const result = await client.execute({ sql, args })
      return {
        rows: result.rows as unknown as Record<string, unknown>[],
        changes: result.rowsAffected,
      }
    },
    async batch(stmts) {
      await client.batch(
        stmts.map((stmt) => ({ sql: stmt.sql, args: stmt.args ?? [] })),
        'write',
      )
    },
  }
}

function localDb(): Db {
  const file =
    process.env.SMART_HSC_DB_PATH ||
    path.join(process.cwd(), '..', 'data', 'smart-hsc.db')
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const sqlite = new DatabaseSync(file)
  // Student emails/payment data live in this file: owner-only access.
  // Best-effort (some filesystems ignore modes); see LOCAL-HOSTING.md.
  for (const target of [path.dirname(file), file, `${file}-wal`, `${file}-shm`]) {
    try { chmodSync(target, target === path.dirname(file) ? 0o700 : 0o600) } catch {}
  }
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')
  const runOne = (sql: string, args: SqlValue[]): DbResult => {
    const stmt = sqlite.prepare(sql)
    if (/^\s*(select|pragma|with)\b/i.test(sql))
      return {
        rows: stmt.all(...args) as unknown as Record<string, unknown>[],
        changes: 0,
      }
    const result = stmt.run(...args)
    return { rows: [], changes: Number(result.changes) }
  }
  return {
    remote: false,
    async execute(sql, args = []) {
      return runOne(sql, args)
    },
    async batch(stmts) {
      sqlite.exec('BEGIN')
      try {
        for (const stmt of stmts) runOne(stmt.sql, stmt.args ?? [])
        sqlite.exec('COMMIT')
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  }
}

let db: Db | undefined

export function rawDb(): Db {
  if (!db) db = isRemoteDb() ? remoteDb() : localDb()
  return db
}
