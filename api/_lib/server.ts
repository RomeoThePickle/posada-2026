import { createHash, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { postgrestHeaders } from '../../src/lib/postgrest.js'

// Vercel agrega `body` ya parseado; en el servidor local de Vite no existe.
export type ApiRequest = IncomingMessage & { body?: unknown }
export type ApiResponse = ServerResponse

export function sendJson(res: ApiResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export function allowMethod(req: ApiRequest, res: ApiResponse, method: 'GET' | 'POST') {
  if (req.method === method) return true
  res.setHeader('Allow', method)
  sendJson(res, 405, { error: 'Método no permitido' })
  return false
}

export async function readJson(req: ApiRequest): Promise<unknown> {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  }
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const raw = Buffer.concat(chunks).toString('utf8')
  return raw ? JSON.parse(raw) : undefined
}

const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest()

/**
 * Valida `x-admin-password` contra ADMIN_PASSWORD (comparación de tiempo
 * constante). El navegador lo manda con encodeURIComponent para que una
 * contraseña con acentos o ñ sea un header válido; con curl puede ir tal cual.
 */
export function requireAdmin(req: ApiRequest, res: ApiResponse) {
  const expected = process.env.ADMIN_PASSWORD
  if (!expected) {
    sendJson(res, 500, { error: 'Falta configurar ADMIN_PASSWORD' })
    return false
  }
  const header = req.headers['x-admin-password']
  const given = Array.isArray(header) ? header[0] : header
  if (given) {
    const candidates = [given]
    try {
      candidates.push(decodeURIComponent(given))
    } catch {
      // No venía codificado.
    }
    const want = digest(expected)
    if (candidates.some((candidate) => timingSafeEqual(digest(candidate), want))) return true
  }
  sendJson(res, 401, { error: 'Contraseña incorrecta' })
  return false
}

/** Llama una función RPC con la service role key. Solo existe del lado del servidor. */
export async function serviceRpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL)?.replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: postgrestHeaders(key),
    body: JSON.stringify(args),
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${fn}: HTTP ${response.status} ${text}`)
  return (text ? JSON.parse(text) : null) as T
}

export function fail(res: ApiResponse, error: unknown) {
  console.error(error)
  sendJson(res, 500, { error: 'Error del servidor' })
}
