import { allowMethod, fail, requireAdmin, sendJson, serviceRpc, type ApiRequest, type ApiResponse } from './_lib/server.js'

// GET /api/links — nombre y token de cada participante, para que el
// organizador reparta los links. Requiere el header x-admin-password.
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!allowMethod(req, res, 'GET') || !requireAdmin(req, res)) return
  try {
    const links = await serviceRpc<{ name: string; token: string }[]>('admin_links')
    sendJson(res, 200, { links })
  } catch (error) {
    fail(res, error)
  }
}
