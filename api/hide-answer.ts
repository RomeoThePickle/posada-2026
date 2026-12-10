import { allowMethod, fail, readJson, requireAdmin, sendJson, serviceRpc, type ApiRequest, type ApiResponse } from './_lib/server.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// POST /api/hide-answer { id, hidden } — oculta o muestra una respuesta abierta
// antes de proyectarla. Requiere el header x-admin-password.
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!allowMethod(req, res, 'POST') || !requireAdmin(req, res)) return

  let body: unknown
  try {
    body = await readJson(req)
  } catch {
    return sendJson(res, 400, { error: 'JSON inválido' })
  }
  const { id, hidden } = (body ?? {}) as { id?: unknown; hidden?: unknown }
  if (typeof id !== 'string' || !UUID.test(id) || typeof hidden !== 'boolean') {
    return sendJson(res, 400, { error: 'Se esperaba { id: uuid, hidden: boolean }' })
  }

  try {
    const found = await serviceRpc<boolean>('admin_set_answer_hidden', { p_id: id, p_hidden: hidden })
    if (!found) return sendJson(res, 404, { error: 'No existe esa respuesta' })
    sendJson(res, 200, { id, hidden })
  } catch (error) {
    fail(res, error)
  }
}
