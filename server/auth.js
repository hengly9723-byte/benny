import crypto from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'

export const SESSION_COOKIE = 'sid'
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const NONCE_TTL_MS = 10 * 60 * 1000

const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com']
const TELEGRAM_ISSUER = 'https://oauth.telegram.org'
const DEFAULT_GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const DEFAULT_TELEGRAM_JWKS_URL = 'https://oauth.telegram.org/.well-known/jwks.json'

/**
 * Structured authentication error with HTTP status and machine-readable code.
 */
export class AuthError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'AuthError'
    this.status = status
    this.code = code
  }
}

/**
 * Convert a database user row into the safe public shape returned by auth APIs.
 */
export function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? null,
    avatar: user.avatar ?? null,
    googleLinked: Boolean(user.google_sub),
    telegramLinked: Boolean(user.telegram_sub),
    telegramUsername: user.telegram_username ?? null,
  }
}

/**
 * Parse a raw Cookie header into a key/value object without external middleware.
 */
export function parseCookies(cookieHeader) {
  const cookies = {}
  if (!cookieHeader) return cookies

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const key = part.slice(0, eqIndex).trim()
    const rawValue = part.slice(eqIndex + 1).trim()
    try {
      cookies[key] = decodeURIComponent(rawValue)
    } catch {
      cookies[key] = rawValue
    }
  }
  return cookies
}

/**
 * Cookie attributes for the session cookie; secure is enabled only in production.
 */
export function sessionCookieOptions(isProd = process.env.NODE_ENV === 'production') {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: SESSION_TTL_MS,
  }
}

/**
 * Cookie attributes used when clearing the session cookie.
 */
export function clearCookieOptions(isProd = process.env.NODE_ENV === 'production') {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
  }
}

/**
 * Generate a cryptographically random hex session token.
 */
export function generateSessionToken() {
  return crypto.randomBytes(32).toString('hex')
}

/**
 * Generate a cryptographically random single-use Telegram nonce.
 */
export function generateNonce() {
  return crypto.randomBytes(24).toString('base64url')
}

/**
 * Create Google and Telegram JWT verifiers backed by remote JWKS sets.
 */
export function createTokenVerifiers(config = {}) {
  const jwksCache = new Map()

  const getJwks = (url) => {
    if (!jwksCache.has(url)) {
      jwksCache.set(url, createRemoteJWKSet(new URL(url)))
    }
    return jwksCache.get(url)
  }

  const verifyJwt = async (token, { clientId, jwksUrl, issuer, missingMessage }) => {
    if (!clientId) {
      throw new AuthError(503, 'not_configured', missingMessage)
    }
    if (typeof token !== 'string' || !token.trim()) {
      throw new AuthError(400, 'invalid_request', 'Missing identity token.')
    }

    try {
      const { payload } = await jwtVerify(token, getJwks(jwksUrl), {
        issuer,
        audience: clientId,
        algorithms: ['RS256'],
      })
      return payload
    } catch (err) {
      const code = err?.code || 'ERR_JWT_INVALID'
      console.warn('[auth] token verification failed:', code)
      throw new AuthError(401, 'invalid_token', 'Invalid or expired identity token.')
    }
  }

  const verifyGoogleToken = async (credential) => {
    const clientId = config.googleClientId ?? process.env.GOOGLE_CLIENT_ID
    const jwksUrl = config.googleJwksUrl ?? process.env.GOOGLE_JWKS_URL ?? DEFAULT_GOOGLE_JWKS_URL

    const payload = await verifyJwt(credential, {
      clientId,
      jwksUrl,
      issuer: GOOGLE_ISSUERS,
      missingMessage: 'Google sign-in is not configured on the server.',
    })

    if (payload.email_verified !== true) {
      console.warn('[auth] token verification failed: ERR_EMAIL_NOT_VERIFIED')
      throw new AuthError(401, 'email_not_verified', 'Google account email must be verified.')
    }

    if (typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string' || !payload.email) {
      console.warn('[auth] token verification failed: ERR_MISSING_CLAIMS')
      throw new AuthError(401, 'invalid_token', 'Google token is missing required claims.')
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : payload.email.split('@')[0],
      avatar: typeof payload.picture === 'string' && payload.picture ? payload.picture : null,
    }
  }

  const verifyTelegramToken = async (idToken) => {
    const clientId = config.telegramClientId ?? process.env.TELEGRAM_CLIENT_ID
    const jwksUrl = config.telegramJwksUrl ?? process.env.TELEGRAM_JWKS_URL ?? DEFAULT_TELEGRAM_JWKS_URL

    const payload = await verifyJwt(idToken, {
      clientId,
      jwksUrl,
      issuer: TELEGRAM_ISSUER,
      missingMessage: 'Telegram sign-in is not configured on the server.',
    })

    if (payload.sub == null || !String(payload.sub)) {
      console.warn('[auth] token verification failed: ERR_MISSING_SUB')
      throw new AuthError(401, 'invalid_token', 'Telegram token is missing subject claim.')
    }

    if (typeof payload.nonce !== 'string' || !payload.nonce) {
      console.warn('[auth] token verification failed: ERR_MISSING_NONCE')
      throw new AuthError(401, 'invalid_nonce', 'Telegram token is missing nonce.')
    }

    const username = typeof payload.preferred_username === 'string' && payload.preferred_username
      ? payload.preferred_username
      : null

    const name = typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : username
        ? `@${username}`
        : 'Telegram User'

    return {
      sub: String(payload.sub),
      nonce: payload.nonce,
      name,
      username,
      avatar: typeof payload.picture === 'string' && payload.picture ? payload.picture : null,
    }
  }

  return { verifyGoogleToken, verifyTelegramToken }
}
