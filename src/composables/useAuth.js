import { ref } from 'vue'

export const user = ref(null)
let loaded = false
let loadPromise = null

/**
 * Validate a post-auth redirect target so it stays on the same origin.
 */
export function safeRedirectPath(target) {
  if (typeof target !== 'string') return '/'
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
    return '/'
  }
  return target
}

/**
 * Send an API request with credentials and surface server error messages and codes.
 */
async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...options.headers,
    },
    ...options,
  })

  let data = {}
  try {
    data = await res.json()
  } catch {
    data = {}
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`)
    err.code = data.code
    err.status = res.status
    throw err
  }

  return data
}

/**
 * Fetch the signed-in user once per session.
 */
export async function loadUser() {
  if (loaded) return user.value
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const data = await request('/api/auth/me', { method: 'GET' })
        user.value = data.user
      } catch {
        user.value = null
      } finally {
        loaded = true
      }
      return user.value
    })()
  }
  return loadPromise
}

/**
 * Sign in or sign up using a Google Identity Services credential JWT.
 */
export async function signInWithGoogle(credential) {
  const data = await request('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  })
  user.value = data.user
  loaded = true
  return data.user
}

/**
 * Link a Google account to the currently signed-in user.
 */
export async function linkGoogle(credential) {
  const data = await request('/api/auth/google/link', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  })
  user.value = data.user
  return data.user
}

/**
 * Disconnect Google from the currently signed-in user.
 */
export async function unlinkGoogle() {
  const data = await request('/api/auth/google', { method: 'DELETE' })
  user.value = data.user
  return data.user
}

/**
 * Fetch a single-use server nonce for Telegram OIDC authentication.
 */
export async function getTelegramNonce() {
  const data = await request('/api/auth/telegram/nonce', { method: 'GET' })
  return data.nonce
}

/**
 * Sign in or sign up using a Telegram OIDC id_token.
 */
export async function signInWithTelegram(idToken) {
  const data = await request('/api/auth/telegram', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken }),
  })
  user.value = data.user
  loaded = true
  return data.user
}

/**
 * Link a Telegram account to the currently signed-in user.
 */
export async function linkTelegram(idToken) {
  const data = await request('/api/auth/telegram/link', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken }),
  })
  user.value = data.user
  return data.user
}

/**
 * Disconnect Telegram from the currently signed-in user.
 */
export async function unlinkTelegram() {
  const data = await request('/api/auth/telegram', { method: 'DELETE' })
  user.value = data.user
  return data.user
}

/**
 * End the current session and clear local user state.
 */
export async function signOut() {
  await request('/api/auth/signout', { method: 'POST' })
  user.value = null
  loaded = true
}

/**
 * Reactive authentication state and actions.
 */
export function useAuth() {
  return {
    user,
    loadUser,
    signInWithGoogle,
    linkGoogle,
    unlinkGoogle,
    getTelegramNonce,
    signInWithTelegram,
    linkTelegram,
    unlinkTelegram,
    signOut,
  }
}
