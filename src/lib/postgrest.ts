/**
 * Headers para el PostgREST de Supabase. Las llaves JWT de siempre (anon,
 * service_role) van también como Bearer; las nuevas (sb_publishable_…,
 * sb_secret_…) no son JWT y van solo en `apikey`.
 */
export function postgrestHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (key.split('.').length === 3) headers.Authorization = `Bearer ${key}`
  return headers
}
