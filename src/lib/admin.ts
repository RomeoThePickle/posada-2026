import type { ResultsPayload } from './results'

const STORAGE_KEY = 'posada-admin-password'

export function loadPassword() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function savePassword(password: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, password)
  } catch {
    // Sin storage (modo privado): habrá que volver a escribirla al recargar.
  }
}

export function forgetPassword() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nada que borrar.
  }
}

export class UnauthorizedError extends Error {}

/** /api respondió con error; el mensaje viene de su JSON. 503 = falta configurar Supabase. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

async function adminRequest<T>(path: string, password: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      // Codificada para que acentos o ñ no rompan el header.
      'x-admin-password': encodeURIComponent(password),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 401) throw new UnauthorizedError('Contraseña incorrecta')
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(data?.error ?? `Error ${response.status}`, response.status)
  // Sin funciones de /api (p. ej. `vite preview`) llega el index.html con 200.
  if (data === null) throw new ApiError('/api no respondió. Abre el sitio con npm run dev o en Vercel.', response.status)
  return data as T
}

export interface VoterLink {
  name: string
  token: string
}

export const fetchLinks = (password: string) => adminRequest<{ links: VoterLink[] }>('/api/links', password)

export const fetchResults = (password: string) => adminRequest<ResultsPayload>('/api/results', password)

export const setAnswerHidden = (password: string, id: string, hidden: boolean) =>
  adminRequest<{ id: string; hidden: boolean }>('/api/hide-answer', password, { id, hidden })
