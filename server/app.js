import express from 'express'
import rateLimit from 'express-rate-limit'
import {
  AuthError,
  NONCE_TTL_MS,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  clearCookieOptions,
  createTokenVerifiers,
  generateNonce,
  generateSessionToken,
  parseCookies,
  sessionCookieOptions,
  toPublicUser,
} from './auth.js'

/**
 * Build the Express 5 application configured with auth routes and middleware.
 */
export function createServerApp({
  db,
  googleClientId,
  telegramClientId,
  googleJwksUrl,
  telegramJwksUrl,
  isProd = process.env.NODE_ENV === 'production',
  rateLimitMax = 100,
} = {}) {
  const app = express()
  app.set('trust proxy', 1)

  const verifiers = createTokenVerifiers({
    googleClientId,
    telegramClientId,
    googleJwksUrl,
    telegramJwksUrl,
  })

  const statements = {
    findUserById: db.prepare('SELECT * FROM users WHERE id = ?'),
    findUserByGoogleSub: db.prepare('SELECT * FROM users WHERE google_sub = ?'),
    findUserByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    findUserByTelegramSub: db.prepare('SELECT * FROM users WHERE telegram_sub = ?'),
    insertGoogleUser: db.prepare(`
      INSERT INTO users (name, email, google_sub, avatar, created_at)
      VALUES (?, ?, ?, ?, ?)
    `),
    insertTelegramUser: db.prepare(`
      INSERT INTO users (name, telegram_sub, telegram_username, avatar, created_at)
      VALUES (?, ?, ?, ?, ?)
    `),
    updateGoogleLink: db.prepare(`
      UPDATE users
      SET google_sub = ?, email = ?, avatar = COALESCE(avatar, ?)
      WHERE id = ?
    `),
    unlinkGoogle: db.prepare(`
      UPDATE users SET google_sub = NULL, email = NULL WHERE id = ?
    `),
    updateTelegramLink: db.prepare(`
      UPDATE users
      SET telegram_sub = ?, telegram_username = ?, avatar = COALESCE(avatar, ?)
      WHERE id = ?
    `),
    unlinkTelegram: db.prepare(`
      UPDATE users SET telegram_sub = NULL, telegram_username = NULL WHERE id = ?
    `),
    insertSession: db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)
    `),
    findSessionUser: db.prepare(`
      SELECT users.*
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ? AND sessions.expires_at > ?
    `),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
    insertNonce: db.prepare('INSERT INTO telegram_nonces (nonce, expires_at) VALUES (?, ?)'),
    consumeNonce: db.prepare(`
      DELETE FROM telegram_nonces
      WHERE nonce = ? AND expires_at > ?
      RETURNING nonce
    `),
  }

  const createSessionForUser = (res, userId) => {
    const token = generateSessionToken()
    statements.insertSession.run(token, userId, Date.now() + SESSION_TTL_MS)
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(isProd))
  }

  const requireAuth = (req, res, next) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE]
    if (!token) {
      return res.status(401).json({ code: 'unauthenticated', error: 'Authentication required.' })
    }

    const user = statements.findSessionUser.get(token, Date.now())
    if (!user) {
      statements.deleteSession.run(token)
      res.clearCookie(SESSION_COOKIE, clearCookieOptions(isProd))
      return res.status(401).json({ code: 'unauthenticated', error: 'Session is invalid or expired.' })
    }

    req.user = user
    req.sessionToken = token
    return next()
  }

  const verifyAndConsumeTelegram = async (idToken) => {
    const verified = await verifiers.verifyTelegramToken(idToken)
    const consumed = statements.consumeNonce.get(verified.nonce, Date.now())
    if (!consumed) {
      console.warn('[auth] token verification failed: ERR_NONCE_INVALID')
      throw new AuthError(401, 'invalid_nonce', 'Invalid or expired Telegram nonce.')
    }
    return verified
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: rateLimitMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { code: 'rate_limited', error: 'Too many authentication requests, please try again later.' },
  })

  app.use('/api/auth', authLimiter)
  app.use(express.json({ limit: '100kb' }))

  app.post('/api/auth/google', async (req, res) => {
    const profile = await verifiers.verifyGoogleToken(req.body?.credential)

    let user = statements.findUserByGoogleSub.get(profile.sub)
    if (!user) {
      const result = statements.insertGoogleUser.run(
        profile.name,
        profile.email,
        profile.sub,
        profile.avatar,
        Date.now()
      )
      user = statements.findUserById.get(result.lastInsertRowid)
    }

    createSessionForUser(res, user.id)
    return res.json({ user: toPublicUser(user) })
  })

  app.post('/api/auth/google/link', requireAuth, async (req, res) => {
    const profile = await verifiers.verifyGoogleToken(req.body?.credential)

    const existingSub = statements.findUserByGoogleSub.get(profile.sub)
    const existingEmail = statements.findUserByEmail.get(profile.email)
    if ((existingSub && existingSub.id !== req.user.id) || (existingEmail && existingEmail.id !== req.user.id)) {
      return res.status(409).json({
        code: 'google_already_linked',
        error: 'This Google account is already connected to another Benny. account.',
      })
    }

    statements.updateGoogleLink.run(profile.sub, profile.email, profile.avatar, req.user.id)
    const updatedUser = statements.findUserById.get(req.user.id)
    return res.json({ user: toPublicUser(updatedUser) })
  })

  app.delete('/api/auth/google', requireAuth, (req, res) => {
    if (!req.user.telegram_sub) {
      return res.status(400).json({
        code: 'cannot_unlink_only_method',
        error: 'Connect Telegram before disconnecting Google so you do not lose access to your account.',
      })
    }

    statements.unlinkGoogle.run(req.user.id)
    const updatedUser = statements.findUserById.get(req.user.id)
    return res.json({ user: toPublicUser(updatedUser) })
  })

  app.get('/api/auth/telegram/nonce', (_req, res) => {
    const nonce = generateNonce()
    statements.insertNonce.run(nonce, Date.now() + NONCE_TTL_MS)
    return res.json({ nonce })
  })

  app.post('/api/auth/telegram', async (req, res) => {
    const verified = await verifyAndConsumeTelegram(req.body?.id_token)
    let user = statements.findUserByTelegramSub.get(verified.sub)
    if (!user) {
      const result = statements.insertTelegramUser.run(
        verified.name,
        verified.sub,
        verified.username,
        verified.avatar,
        Date.now()
      )
      user = statements.findUserById.get(result.lastInsertRowid)
    }

    createSessionForUser(res, user.id)
    return res.json({ user: toPublicUser(user) })
  })

  app.post('/api/auth/telegram/link', requireAuth, async (req, res) => {
    const verified = await verifyAndConsumeTelegram(req.body?.id_token)
    const existing = statements.findUserByTelegramSub.get(verified.sub)
    if (existing && existing.id !== req.user.id) {
      return res.status(409).json({
        code: 'telegram_already_linked',
        error: 'This Telegram account is already connected to another Benny. account.',
      })
    }

    statements.updateTelegramLink.run(verified.sub, verified.username, verified.avatar, req.user.id)
    const updatedUser = statements.findUserById.get(req.user.id)
    return res.json({ user: toPublicUser(updatedUser) })
  })

  app.delete('/api/auth/telegram', requireAuth, (req, res) => {
    if (!req.user.google_sub) {
      return res.status(400).json({
        code: 'cannot_unlink_only_method',
        error: 'Connect Google before disconnecting Telegram so you do not lose access to your account.',
      })
    }

    statements.unlinkTelegram.run(req.user.id)
    const updatedUser = statements.findUserById.get(req.user.id)
    return res.json({ user: toPublicUser(updatedUser) })
  })

  app.post('/api/auth/signout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[SESSION_COOKIE]
    if (token) {
      statements.deleteSession.run(token)
    }
    res.clearCookie(SESSION_COOKIE, clearCookieOptions(isProd))
    return res.json({ ok: true })
  })

  app.get('/api/auth/me', requireAuth, (req, res) => {
    return res.json({ user: toPublicUser(req.user) })
  })

  app.use((err, _req, res, _next) => {
    if (err instanceof AuthError) {
      return res.status(err.status).json({ code: err.code, error: err.message })
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ code: 'payload_too_large', error: 'Request payload is too large.' })
    }
    if (err instanceof SyntaxError && err?.status === 400 && 'body' in err) {
      return res.status(400).json({ code: 'invalid_json', error: 'Invalid JSON body.' })
    }
    console.error('[server] unexpected error:', err?.code || err?.name || 'ERR_INTERNAL')
    return res.status(500).json({ code: 'internal_error', error: 'Internal server error.' })
  })

  return app
}
