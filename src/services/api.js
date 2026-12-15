const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const KEY = 'nmt-auth-tokens'

let tokens = null
let refreshPromise = null
let refreshTimer = null

try {
  tokens = JSON.parse(sessionStorage.getItem(KEY) || 'null')
} catch {
  sessionStorage.removeItem(KEY)
}

export const getTokens = () => tokens
export const hasSession = () => Boolean(tokens?.refreshToken)const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('nmt-auth')

channel?.addEventListener('message', ({ data }) => {
  if (data?.type === 'rotated' && data.previous && tokens?.refreshToken === data.previous) {
    saveTokens(data.tokens)
  }
})

export function saveTokens(value) {
  tokens = value

  if (value) {
    sessionStorage.setItem(KEY, JSON.stringify(value))
  } else {
    sessionStorage.removeItem(KEY)
  }

  scheduleTokenRefresh()
}function expireSession() {
  saveTokens(null)
  window.dispatchEvent(new CustomEvent('nmt:session-expired'))
}

function scheduleTokenRefresh() {
  if (refreshTimer) {
    window.clearTimeout(refreshTimer)
    refreshTimer = null
  }

  if (!tokens?.accessToken || !tokens?.refreshToken || !tokens?.accessTokenExpiresAt) return

  const expiresAt = Date.parse(tokens.accessTokenExpiresAt)
  if (Number.isNaN(expiresAt)) return  const delay = Math.max(5_000, expiresAt - Date.now() - 60_000)
  refreshTimer = window.setTimeout(() => {
    refreshTokens().catch(() => {    })
  }, delay)
}

export class ApiError extends Error {
  constructor(message, status, retryAfter) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}

export async function request(path, {
  method = 'GET',
  body,
  auth = false,
  retry = true,
  responseType = 'json'
} = {}) {
  const headers = {
    Accept: 'application/json',
    'Accept-Language': 'uk'
  }

  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  if (auth && tokens?.accessToken) {
    headers.Authorization = `Bearer ${tokens.accessToken}`
  }

  let response

  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      cache: 'no-store'
    })
  } catch {
    throw new ApiError(
      'Немає з’єднання з сервером. Перевірте мережу та адресу API.',
      0
    )
  }

  if (response.status === 401 && auth && retry && tokens?.refreshToken) {
    try {
      await refreshTokens()
    } catch (err) {
      if (err.status === 401 || err.status === 400) {
        throw new ApiError('Сесія завершилася. Увійдіть повторно.', 401)
      }      throw err
    }

    return request(path, {
      method,
      body,
      auth,
      retry: false,
      responseType
    })
  }

  if (response.status === 401 && auth && retry && !tokens?.refreshToken) {
    expireSession()
    throw new ApiError('Сесія завершилася. Увійдіть повторно.', 401)
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null)

    const msg = typeof data === 'string'
      ? data
      : data?.detail ||
        data?.message ||
        data?.title ||
        (data?.errors ? Object.values(data.errors).flat().join(' ') : '')

    const defaults = {
      400: 'Перевірте введені дані.',
      401: 'Неправильні дані входу або доступ заборонено.',
      403: 'Недостатньо прав для цієї дії.',
      404: 'Адресу API не знайдено.',
      409: 'Конфлікт даних. Оновіть інформацію та повторіть дію.',
      429: 'Забагато запитів. Спробуйте пізніше.',
      500: 'Помилка сервера. Спробуйте пізніше.'
    }

    throw new ApiError(
      msg || defaults[response.status] || `Помилка HTTP ${response.status}`,
      response.status,
      response.headers.get('Retry-After')
    )
  }

  if (responseType === 'blob') return response.blob()

  if (response.status === 204) return null

  const text = await response.text()

  if (!text) return null

  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export const identity = {
  register: data => request('/api/identity/register', {
    method: 'POST',
    body: data
  }),

  login: data => request('/api/identity/login', {
    method: 'POST',
    body: data
  }),

  confirmEmail: data => request('/api/identity/confirm-email', {
    method: 'POST',
    body: data
  }),

  resendEmail: identifier => request('/api/identity/resend-email-confirmation', {
    method: 'POST',
    body: { identifier }
  }),

  forgot: identifier => request('/api/identity/forgot-password', {
    method: 'POST',
    body: { identifier }
  }),

  reset: data => request('/api/identity/reset-password', {
    method: 'POST',
    body: data
  }),

  verifyMfa: data => request('/api/identity/verify-mfa', {
    method: 'POST',
    body: data
  }),

  logout: refreshToken => request('/api/identity/logout', {
    method: 'POST',
    body: { refreshToken }
  }),

  logoutAll: () => request('/api/identity/logout-all', {
    method: 'POST',
    auth: true
  }),
}

export async function refreshTokens() {
  if (!tokens?.refreshToken) {
    throw new ApiError('Немає активної сесії.', 401)
  }

  if (!refreshPromise) {
    const requested = tokens.refreshToken

    refreshPromise = withRefreshLock(() => rotateTokens(requested))
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

function withRefreshLock(action) {
  return navigator.locks?.request
    ? navigator.locks.request('nmt-auth-refresh', action)
    : action()
}

async function rotateTokens(requested) {
  const previous = tokens?.refreshToken

  if (!previous) {
    throw new ApiError('Немає активної сесії.', 401)
  }  if (previous !== requested) {
    return tokens
  }

  let value

  try {
    value = await request('/api/identity/refresh', {
      method: 'POST',
      body: { refreshToken: previous }
    })
  } catch (err) {    if (tokens?.refreshToken && tokens.refreshToken !== previous) {
      return tokens
    }    if (err.status === 401 || err.status === 400) {
      if (tokens?.refreshToken === previous) expireSession()
    }

    throw err
  }

  if (!value?.accessToken || !value?.refreshToken) {
    throw new ApiError('Сервер повернув неповну пару токенів.', 502)
  }  if (tokens?.refreshToken !== previous) {
    return tokens
  }

  saveTokens(value)

  if (channel) {
    channel.postMessage({ type: 'rotated', previous, tokens: value })    await new Promise(resolve => window.setTimeout(resolve, 200))
  }

  return value
}async function passwordRequest(path, options) {
  const expiresAt = Date.parse(tokens?.accessTokenExpiresAt || '')

  if (tokens?.refreshToken && (Number.isNaN(expiresAt) || expiresAt - Date.now() < 60_000)) {
    await refreshTokens()
  }

  return request(path, { ...options, auth: true, retry: false })
}scheduleTokenRefresh()

export const users = {
  updateRoles: (id, roles) => request(`/api/users/${encodeURIComponent(id)}/roles`, {
    method: 'PUT',
    body: { roles },
    auth: true
  }),

  activate: id => request(`/api/users/${encodeURIComponent(id)}/activate`, {
    method: 'POST',
    auth: true
  }),

  deactivate: id => request(`/api/users/${encodeURIComponent(id)}/deactivate`, {
    method: 'POST',
    auth: true
  }),

  me: () => request('/api/users/me', {
    auth: true
  }),

  verifyPassword: password => passwordRequest('/api/users/me/verify-password', {
    method: 'POST',
    body: { password }
  }),

  changePassword: data => passwordRequest('/api/users/me/change-password', {
    method: 'POST',
    body: data
  }),

  setMfa: data => passwordRequest('/api/users/me/mfa', {
    method: 'PUT',
    body: data
  }),

  sessions: () => request('/api/users/me/sessions', {
    auth: true
  }),

  revokeSession: id => request(`/api/users/me/sessions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    auth: true
  }),
}
