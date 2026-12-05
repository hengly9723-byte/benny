import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { openDatabase } from '../db.js'
import { createServerApp } from '../app.js'

const GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com'
const TELEGRAM_CLIENT_ID = '123456789'

async function startJwksServer(publicKey, kid) {
  const jwk = await exportJWK(publicKey)
  jwk.use = 'sig'
  jwk.alg = 'RS256'
  jwk.kid = kid

  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ keys: [jwk] }))
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return {
    server,
    url: `http://127.0.0.1:${port}/jwks.json`,
  }
}

function extractSidCookie(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  for (const header of setCookie) {
    if (header.startsWith('sid=')) {
      return header
    }
  }
  return null
}

function cookiePair(setCookieHeader) {
  return setCookieHeader ? setCookieHeader.split(';')[0] : ''
}

describe('Auth API', () => {
  let tmpDir
  let db
  let apiServer
  let baseUrl
  let googleJwks
  let telegramJwks
  let googleKeys
  let telegramKeys
  let forgedKeys

  const savedEnv = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    TELEGRAM_CLIENT_ID: process.env.TELEGRAM_CLIENT_ID,
    GOOGLE_JWKS_URL: process.env.GOOGLE_JWKS_URL,
    TELEGRAM_JWKS_URL: process.env.TELEGRAM_JWKS_URL,
  }

  async function signGoogleJwt(claims = {}, { key = googleKeys.privateKey, kid = 'g-1', exp = '10m', iss = 'https://accounts.google.com', aud = GOOGLE_CLIENT_ID } = {}) {
    return new SignJWT({
      sub: 'google-sub-1',
      email: 'alice@example.com',
      email_verified: true,
      name: 'Alice',
      picture: 'https://example.com/alice.png',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuer(iss)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime(exp)
      .sign(key)
  }

  async function signTelegramJwt(claims = {}, { key = telegramKeys.privateKey, kid = 't-1', exp = '10m', iss = 'https://oauth.telegram.org', aud = TELEGRAM_CLIENT_ID } = {}) {
    return new SignJWT({
      sub: '9988776655',
      name: 'Alice TG',
      preferred_username: 'alice_tg',
      picture: 'https://example.com/tg-alice.png',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid })
      .setIssuer(iss)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime(exp)
      .sign(key)
  }

  async function fetchNonce() {
    const res = await fetch(`${baseUrl}/api/auth/telegram/nonce`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.ok(body.nonce)
    return body.nonce
  }

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'benny-auth-test-'))
    const dbPath = path.join(tmpDir, 'test.db')
    db = openDatabase(dbPath)

    googleKeys = await generateKeyPair('RS256')
    telegramKeys = await generateKeyPair('RS256')
    forgedKeys = await generateKeyPair('RS256')

    googleJwks = await startJwksServer(googleKeys.publicKey, 'g-1')
    telegramJwks = await startJwksServer(telegramKeys.publicKey, 't-1')

    process.env.GOOGLE_CLIENT_ID = GOOGLE_CLIENT_ID
    process.env.TELEGRAM_CLIENT_ID = TELEGRAM_CLIENT_ID
    process.env.GOOGLE_JWKS_URL = googleJwks.url
    process.env.TELEGRAM_JWKS_URL = telegramJwks.url

    const app = createServerApp({ db, rateLimitMax: 1000 })
    apiServer = http.createServer(app)
    await new Promise((resolve) => apiServer.listen(0, '127.0.0.1', resolve))
    const { port } = apiServer.address()
    baseUrl = `http://127.0.0.1:${port}`
  })

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve))
    await new Promise((resolve) => googleJwks.server.close(resolve))
    await new Promise((resolve) => telegramJwks.server.close(resolve))
    db.close()
    fs.rmSync(tmpDir, { recursive: true, force: true })

    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  describe('Database migration', () => {
    it('migrates legacy NOT NULL email/google_sub users table without losing existing rows', () => {
      const legacyPath = path.join(tmpDir, 'legacy.db')
      const legacy = new Database(legacyPath)
      legacy.exec(`
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          google_sub TEXT UNIQUE NOT NULL,
          telegram_sub TEXT UNIQUE,
          telegram_username TEXT,
          avatar TEXT,
          created_at INTEGER NOT NULL
        );
        INSERT INTO users (name, email, google_sub, created_at)
        VALUES ('Legacy', 'legacy@example.com', 'g-legacy', 1000);
      `)
      legacy.close()

      const migrated = openDatabase(legacyPath)
      const row = migrated.prepare('SELECT * FROM users WHERE google_sub = ?').get('g-legacy')
      assert.equal(row.email, 'legacy@example.com')

      migrated.prepare('INSERT INTO users (name, telegram_sub, created_at) VALUES (?, ?, ?)').run('TG', 'tg-1', 2000)
      const tgRow = migrated.prepare('SELECT * FROM users WHERE telegram_sub = ?').get('tg-1')
      assert.equal(tgRow.email, null)
      assert.equal(tgRow.google_sub, null)
      migrated.close()
    })
  })

  describe('Google auth', () => {
    let firstUserId

    it('creates a new Google user and sets httpOnly session cookie for a valid token', async () => {
      const credential = await signGoogleJwt()
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })

      assert.equal(res.status, 200)
      const data = await res.json()
      assert.equal(data.user.email, 'alice@example.com')
      assert.equal(data.user.name, 'Alice')
      assert.equal(data.user.avatar, 'https://example.com/alice.png')
      assert.equal(data.user.provider, 'google')
      assert.equal(data.user.telegramUsername, null)
      assert.ok(Number.isInteger(data.user.id))
      firstUserId = data.user.id

      const sid = extractSidCookie(res)
      assert.ok(sid)
      assert.match(sid, /HttpOnly/i)
      assert.match(sid, /SameSite=Lax/i)
      assert.doesNotMatch(sid, /;\s*Secure/i)
    })

    it('returns the same user id when the same Google user signs in again', async () => {
      const credential = await signGoogleJwt()
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })

      assert.equal(res.status, 200)
      const data = await res.json()
      assert.equal(data.user.id, firstUserId)
    })

    it('rejects wrong audience, wrong issuer, expired, forged, unverified email, and garbage tokens', async () => {
      const badCases = [
        await signGoogleJwt({}, { aud: 'other-client-id' }),
        await signGoogleJwt({}, { iss: 'https://evil.example.com' }),
        await signGoogleJwt({}, { exp: Math.floor(Date.now() / 1000) - 600 }),
        await signGoogleJwt({}, { key: forgedKeys.privateKey }),
        await signGoogleJwt({ email_verified: false }),
        'not-a-valid-jwt',
      ]

      for (const credential of badCases) {
        const res = await fetch(`${baseUrl}/api/auth/google`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ credential }),
        })
        assert.equal(res.status, 401)
      }
    })
  })

  describe('Telegram auth & session validation', () => {
    it('creates an independent Telegram user and returns the same id on repeat login', async () => {
      const googleRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: await signGoogleJwt({ sub: 'google-separate', email: 'separate@example.com' }) }),
      })
      const googleUser = (await googleRes.json()).user

      const nonce1 = await fetchNonce()
      const idToken1 = await signTelegramJwt({
        sub: 'tg-direct-1',
        name: 'Direct TG',
        preferred_username: 'direct_tg',
        picture: 'https://example.com/direct.png',
        nonce: nonce1,
      })

      const res1 = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken1 }),
      })

      assert.equal(res1.status, 200)
      const body1 = await res1.json()
      assert.notEqual(body1.user.id, googleUser.id)
      assert.equal(body1.user.name, 'Direct TG')
      assert.equal(body1.user.email, null)
      assert.equal(body1.user.avatar, 'https://example.com/direct.png')
      assert.equal(body1.user.provider, 'telegram')
      assert.equal(body1.user.telegramUsername, 'direct_tg')
      assert.ok(extractSidCookie(res1))

      // Repeat Telegram login with a fresh nonce returns same user id
      const nonce2 = await fetchNonce()
      const idToken2 = await signTelegramJwt({ sub: 'tg-direct-1', nonce: nonce2 })
      const res2 = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken2 }),
      })
      assert.equal(res2.status, 200)
      assert.equal((await res2.json()).user.id, body1.user.id)

      // Replaying the same token (reused nonce) fails with 401
      const replayRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken2 }),
      })
      assert.equal(replayRes.status, 401)
    })

    it('rejects unknown, expired, wrong-audience, and forged Telegram tokens', async () => {
      const unknownRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: await signTelegramJwt({ sub: 'tg-x', nonce: 'unknown-nonce' }) }),
      })
      assert.equal(unknownRes.status, 401)

      const expiredNonce = 'expired-nonce-123'
      db.prepare('INSERT INTO telegram_nonces (nonce, expires_at) VALUES (?, ?)').run(expiredNonce, Date.now() - 1000)
      const expiredRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: await signTelegramJwt({ sub: 'tg-x', nonce: expiredNonce }) }),
      })
      assert.equal(expiredRes.status, 401)

      const wrongAudNonce = await fetchNonce()
      const wrongAudRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: await signTelegramJwt({ sub: 'tg-x', nonce: wrongAudNonce }, { aud: '999999999' }) }),
      })
      assert.equal(wrongAudRes.status, 401)

      const forgedNonce = await fetchNonce()
      const forgedRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: await signTelegramJwt({ sub: 'tg-x', nonce: forgedNonce }, { key: forgedKeys.privateKey }) }),
      })
      assert.equal(forgedRes.status, 401)
    })

    it('returns 401 and clears session when user row is deleted from SQLite', async () => {
      const cred = await signGoogleJwt({ sub: 'google-deletable', email: 'delete-me@example.com' })
      const loginRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: cred }),
      })
      assert.equal(loginRes.status, 200)
      const sidCookie = cookiePair(extractSidCookie(loginRes))
      const userId = (await loginRes.json()).user.id

      const meOk = await fetch(`${baseUrl}/api/me`, { headers: { cookie: sidCookie } })
      assert.equal(meOk.status, 200)

      // Simulate external deletion of the user row even without cascade
      db.pragma('foreign_keys = OFF')
      db.prepare('DELETE FROM users WHERE id = ?').run(userId)
      db.pragma('foreign_keys = ON')

      const meDeleted = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: sidCookie } })
      assert.equal(meDeleted.status, 401)
      const clearedCookie = extractSidCookie(meDeleted)
      assert.ok(clearedCookie)
      assert.match(clearedCookie, /sid=;/i)

      const tokenValue = sidCookie.slice('sid='.length)
      assert.equal(db.prepare('SELECT * FROM sessions WHERE token = ?').get(tokenValue), undefined)
    })

    it('signout invalidates the session cookie', async () => {
      const cred = await signGoogleJwt({ sub: 'google-signout', email: 'signout@example.com' })
      const loginRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: cred }),
      })
      const sidCookie = cookiePair(extractSidCookie(loginRes))

      const meBefore = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { cookie: sidCookie },
      })
      assert.equal(meBefore.status, 200)

      const signoutRes = await fetch(`${baseUrl}/api/auth/signout`, {
        method: 'POST',
        headers: { cookie: sidCookie },
      })
      assert.equal(signoutRes.status, 200)

      const meAfter = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { cookie: sidCookie },
      })
      assert.equal(meAfter.status, 401)
    })

    it('returns 503 when client ID env var is missing', async () => {
      const unconfiguredServer = http.createServer(
        createServerApp({
          db,
          googleClientId: '',
          telegramClientId: '',
          googleJwksUrl: googleJwks.url,
          telegramJwksUrl: telegramJwks.url,
        })
      )
      await new Promise((resolve) => unconfiguredServer.listen(0, '127.0.0.1', resolve))
      const { port } = unconfiguredServer.address()
      const url = `http://127.0.0.1:${port}`

      try {
        const gRes = await fetch(`${url}/api/auth/google`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ credential: 'any' }),
        })
        assert.equal(gRes.status, 503)

        const tRes = await fetch(`${url}/api/auth/telegram`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id_token: 'any' }),
        })
        assert.equal(tRes.status, 503)
      } finally {
        await new Promise((resolve) => unconfiguredServer.close(resolve))
      }
    })
  })
})
