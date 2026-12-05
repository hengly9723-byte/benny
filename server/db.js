import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

/**
 * Open the SQLite database with WAL mode and foreign keys enabled,
 * and initialize the auth schema if it does not yet exist.
 */
export function openDatabase(dbPath = fileURLToPath(new URL('./app.db', import.meta.url))) {
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      google_sub TEXT UNIQUE NOT NULL,
      telegram_sub TEXT UNIQUE,
      telegram_username TEXT,
      avatar TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS telegram_nonces (
      nonce TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL
    );
  `)

  return db
}

/**
 * Delete expired sessions and Telegram login nonces.
 */
export function cleanupExpired(db, now = Date.now()) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
  db.prepare('DELETE FROM telegram_nonces WHERE expires_at <= ?').run(now)
}
