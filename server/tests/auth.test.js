import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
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
      preferred_username: 'alice_tg',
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

  describe('Google auth', () => {
    let firstUserId

    it('creates a new user and sets httpOnly session cookie for a valid token', async () => {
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
      assert.equal(data.user.telegramLinked, false)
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

    it('rejects wrong audience', async () => {
      const credential = await signGoogleJwt({}, { aud: 'other-client-id' })
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects wrong issuer', async () => {
      const credential = await signGoogleJwt({}, { iss: 'https://evil.example.com' })
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects expired token', async () => {
      const expiredAt = Math.floor(Date.now() / 1000) - 600
      const credential = await signGoogleJwt({}, { exp: expiredAt })
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects forged key', async () => {
      const credential = await signGoogleJwt({}, { key: forgedKeys.privateKey })
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects email_verified false', async () => {
      const credential = await signGoogleJwt({ email_verified: false })
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects garbage token', async () => {
      const res = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: 'not-a-valid-jwt' }),
      })
      assert.equal(res.status, 401)
    })
  })

  describe('Telegram auth, linking, and sessions', () => {
    let aliceCookie
    let aliceId
    let bobCookie

    before(async () => {
      const aliceCred = await signGoogleJwt({ sub: 'google-alice-tg', email: 'tg-alice@example.com', name: 'Alice TG' })
      const aliceRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: aliceCred }),
      })
      aliceCookie = cookiePair(extractSidCookie(aliceRes))
      aliceId = (await aliceRes.json()).user.id

      const bobCred = await signGoogleJwt({ sub: 'google-bob-tg', email: 'tg-bob@example.com', name: 'Bob TG' })
      const bobRes = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ credential: bobCred }),
      })
      bobCookie = cookiePair(extractSidCookie(bobRes))
    })

    it('returns 404 telegram_not_linked when Telegram is not linked and never creates an account', async () => {
      const countBefore = db.prepare('SELECT COUNT(*) AS count FROM users').get().count
      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-unlinked-1', nonce })

      const res = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })

      assert.equal(res.status, 404)
      const data = await res.json()
      assert.equal(data.code, 'telegram_not_linked')

      const countAfter = db.prepare('SELECT COUNT(*) AS count FROM users').get().count
      assert.equal(countAfter, countBefore)
    })

    it('rejects linking without a session (401)', async () => {
      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce })

      const res = await fetch(`${baseUrl}/api/auth/telegram/link`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 401)
    })

    it('links Telegram to signed-in Google account and allows Telegram sign in', async () => {
      const linkNonce = await fetchNonce()
      const linkToken = await signTelegramJwt({
        sub: 'tg-alice-sub',
        preferred_username: 'alice_tg',
        nonce: linkNonce,
      })

      const linkRes = await fetch(`${baseUrl}/api/auth/telegram/link`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: aliceCookie,
        },
        body: JSON.stringify({ id_token: linkToken }),
      })

      assert.equal(linkRes.status, 200)
      const linkedBody = await linkRes.json()
      assert.equal(linkedBody.user.id, aliceId)
      assert.equal(linkedBody.user.telegramLinked, true)
      assert.equal(linkedBody.user.telegramUsername, 'alice_tg')

      // Now sign in via Telegram with a fresh nonce
      const loginNonce = await fetchNonce()
      const loginToken = await signTelegramJwt({
        sub: 'tg-alice-sub',
        preferred_username: 'alice_tg',
        nonce: loginNonce,
      })

      const loginRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: loginToken }),
      })

      assert.equal(loginRes.status, 200)
      const loginBody = await loginRes.json()
      assert.equal(loginBody.user.id, aliceId)
      assert.ok(extractSidCookie(loginRes))

      // Replaying the same token (reused nonce) fails with 401
      const replayRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: loginToken }),
      })
      assert.equal(replayRes.status, 401)
    })

    it('rejects unknown Telegram nonce', async () => {
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce: 'unknown-nonce-value' })
      const res = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects Telegram token with wrong audience', async () => {
      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce }, { aud: '999999999' })
      const res = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 401)
    })

    it('rejects Telegram token signed with forged key', async () => {
      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce }, { key: forgedKeys.privateKey })
      const res = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 401)
    })

    it('returns 409 when linking a Telegram already linked to another user', async () => {
      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', preferred_username: 'alice_tg', nonce })

      const res = await fetch(`${baseUrl}/api/auth/telegram/link`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: bobCookie,
        },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 409)
    })

    it('unlinks Telegram and subsequent Telegram sign in fails with 404', async () => {
      const unlinkRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'DELETE',
        headers: { cookie: aliceCookie },
      })
      assert.equal(unlinkRes.status, 200)
      const unlinkBody = await unlinkRes.json()
      assert.equal(unlinkBody.user.telegramLinked, false)
      assert.equal(unlinkBody.user.telegramUsername, null)

      const nonce = await fetchNonce()
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce })
      const loginRes = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(loginRes.status, 404)
      assert.equal((await loginRes.json()).code, 'telegram_not_linked')
    })

    it('signout invalidates the session cookie', async () => {
      const meBefore = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { cookie: aliceCookie },
      })
      assert.equal(meBefore.status, 200)

      const signoutRes = await fetch(`${baseUrl}/api/auth/signout`, {
        method: 'POST',
        headers: { cookie: aliceCookie },
      })
      assert.equal(signoutRes.status, 200)

      const meAfter = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { cookie: aliceCookie },
      })
      assert.equal(meAfter.status, 401)
    })

    it('rejects expired Telegram nonce with 401', async () => {
      const expiredNonce = 'expired-nonce-123'
      db.prepare('INSERT INTO telegram_nonces (nonce, expires_at) VALUES (?, ?)').run(
        expiredNonce,
        Date.now() - 1000
      )
      const idToken = await signTelegramJwt({ sub: 'tg-alice-sub', nonce: expiredNonce })
      const res = await fetch(`${baseUrl}/api/auth/telegram`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id_token: idToken }),
      })
      assert.equal(res.status, 401)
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
