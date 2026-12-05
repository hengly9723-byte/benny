import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

function migrateLegacyUsersTable(db) {
  const columns = db.prepare('PRAGMA table_info(users)').all()
  const emailCol = columns.find((col) => col.name === 'email')
  const googleSubCol = columns.find((col) => col.name === 'google_sub')
  if (!emailCol?.notnull && !googleSubCol?.notnull) return

  db.pragma('foreign_keys = OFF')
  const migrate = db.transaction(() => {
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE,
        google_sub TEXT UNIQUE,
        telegram_sub TEXT UNIQUE,
        telegram_username TEXT,
        avatar TEXT,
        created_at INTEGER NOT NULL,
        CHECK (google_sub IS NOT NULL OR telegram_sub IS NOT NULL)
      );

      INSERT INTO users_new (id, name, email, google_sub, telegram_sub, telegram_username, avatar, created_at)
      SELECT id, name, email, google_sub, telegram_sub, telegram_username, avatar, created_at FROM users;

      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `)
  })
  migrate()
  db.pragma('foreign_keys = ON')
}

/**
 * Open the SQLite database with WAL mode and foreign keys enabled,
 * and initialize or migrate the auth schema.
 */
export function openDatabase(dbPath = fileURLToPath(new URL('./app.db', import.meta.url))) {
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      google_sub TEXT UNIQUE,
      telegram_sub TEXT UNIQUE,
      telegram_username TEXT,
      avatar TEXT,
      created_at INTEGER NOT NULL,
      CHECK (google_sub IS NOT NULL OR telegram_sub IS NOT NULL)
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

  migrateLegacyUsersTable(db)
  return db
}

/**
 * Delete expired sessions and Telegram login nonces.
 */
export function cleanupExpired(db, now = Date.now()) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
  db.prepare('DELETE FROM telegram_nonces WHERE expires_at <= ?').run(now)
}
