import { buildResults, type AnswerRow, type TotalRow } from './_lib/results.js'
import { allowMethod, fail, requireAdmin, sendJson, serviceRpc, type ApiRequest, type ApiResponse } from './_lib/server.js'

// GET /api/results — ganadores, votos y top 3 por pregunta + respuestas abiertas
// anónimas. Requiere el header x-admin-password.
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!allowMethod(req, res, 'GET') || !requireAdmin(req, res)) return
  try {
    const [totals, answers] = await Promise.all([
      serviceRpc<TotalRow[]>('admin_vote_totals'),
      serviceRpc<AnswerRow[]>('admin_text_answers'),
    ])
    sendJson(res, 200, buildResults(totals, answers))
  } catch (error) {
    fail(res, error)
  }
}
