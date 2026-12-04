export class ApiError extends Error {
  status: number
  detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorized = handler
}

type ApiOptions = Omit<RequestInit, 'body'> & {
  json?: unknown
  skipAuthRedirect?: boolean
}

function parseDetail(body: unknown): string {
  if (!body || typeof body !== 'object') return 'Something went wrong.'
  const detail = (body as { detail?: unknown }).detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail)) {
    const messages = detail.map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object' && 'msg' in item) {
        const record = item as { msg?: unknown; loc?: unknown }
        const msg = typeof record.msg === 'string' ? record.msg : 'Invalid value.'
        const loc = Array.isArray(record.loc)
          ? record.loc.filter((part) => part !== 'body' && part !== 'query').join('.')
          : ''
        return loc ? `${loc}: ${msg}` : msg
      }
      return 'Invalid request.'
    })
    return messages.filter(Boolean).join(' ')
  }
  return 'Something went wrong.'
}

const UNREACHABLE = 'Cognify could not be reached. Check your connection and try again.'

/** Absolute API origin in production (Vercel). Empty in local dev so Vite proxies `/api`. */
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

/** Custom header required on cookie-authenticated mutating requests (CSRF defense). */
const CSRF_HEADER = 'X-Cognify-Requested-With'
const CSRF_VALUE = 'cognify'

function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE}${normalized}`
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) return error.detail
  // fetch rejects with a TypeError when the network request itself fails.
  if (error instanceof TypeError) return UNREACHABLE
  if (error instanceof Error && error.message) return error.message
  return 'Something went wrong.'
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { json, skipAuthRedirect, headers, ...init } = options
  const requestHeaders = new Headers(headers)
  if (json !== undefined) requestHeaders.set('Content-Type', 'application/json')
  requestHeaders.set(CSRF_HEADER, CSRF_VALUE)

  let response: Response
  try {
    response = await fetch(apiUrl(path), {
      ...init,
      headers: requestHeaders,
      credentials: 'include',
      body: json !== undefined ? JSON.stringify(json) : undefined,
    })
  } catch (error) {
    throw new ApiError(0, errorMessage(error))
  }

  if (response.status === 204) return undefined as T

  const text = await response.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text) as unknown
    } catch {
      body = { detail: text }
    }
  }

  if (!response.ok) {
    // A gateway error, or a 5xx with no body, means the dev proxy or host could not reach the API.
    const unreachable = [502, 503, 504].includes(response.status) || (response.status >= 500 && !text)
    const detail = unreachable ? UNREACHABLE : parseDetail(body)
    if (response.status === 401 && !skipAuthRedirect) onUnauthorized?.()
    throw new ApiError(response.status, detail)
  }

  return body as T
}
