/**
 * Prueba de punta a punta contra Supabase (local o remoto):  npm run test:db
 *
 * Usa VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY y
 * ADMIN_PASSWORD (de .env.local o del entorno). Crea un participante temporal
 * (id 99) y lo borra al final junto con sus votos, así que no toca las boletas
 * reales. Mueve el cierre de la votación unos segundos y lo restaura.
 * Córrelo antes de repartir los links.
 */
import { randomBytes } from 'node:crypto'
import { Readable } from 'node:stream'
import hideAnswer from '../api/hide-answer.js'
import links from '../api/links.js'
import results from '../api/results.js'
import type { ApiRequest, ApiResponse } from '../api/_lib/server.js'
import { QUESTIONS, TEXT_QUESTIONS, VOTE_QUESTIONS } from '../src/data/questions.js'
import { postgrestHeaders } from '../src/lib/postgrest.js'
import type { ResultsPayload } from '../src/lib/results.js'

try {
  process.loadEnvFile('.env.local')
} catch {
  // Sin .env.local: se usan las variables del entorno.
}

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env
const adminPassword = process.env.ADMIN_PASSWORD
if (!url || !anonKey || !serviceKey || !adminPassword) {
  console.error('Faltan VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY o ADMIN_PASSWORD')
  process.exit(1)
}

// `any` a propósito: es un script de prueba que inspecciona JSON crudo.
type Json = any
interface RestResult {
  data: Json
  error: { message: string; code?: string } | null
}

/** PostgREST directo, igual que el navegador y /api (sin supabase-js). */
async function rest(key: string, method: string, path: string, body?: unknown): Promise<RestResult> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: { ...postgrestHeaders(key!), Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  const data = text ? JSON.parse(text) : null
  return response.ok ? { data, error: null } : { data: null, error: data ?? { message: `HTTP ${response.status}` } }
}

const ANON = anonKey
const SERVICE = serviceKey
const rpc = (key: string, fn: string, args: Record<string, unknown> = {}) => rest(key, 'POST', `rpc/${fn}`, args)
const service = {
  async select(path: string) {
    const { data, error } = await rest(SERVICE, 'GET', path)
    if (error) throw new Error(error.message)
    return data as Json[]
  },
  async write(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
    const { error } = await rest(SERVICE, method, path, body)
    if (error) throw new Error(error.message)
  },
}

const TEST_ID = 99
const TEST_TOKEN = randomBytes(12).toString('base64url')
const VOTE_Q = VOTE_QUESTIONS[0].id
const TEXT_Q = TEXT_QUESTIONS[0].id

let failures = 0
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn()
    console.log(`  ✓ ${name}`)
  } catch (error) {
    failures++
    console.log(`  ✗ ${name}\n      ${error instanceof Error ? error.message : String(error)}`)
  }
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

async function expectRpcError(fn: string, args: Record<string, unknown>, message: string) {
  const { error } = await rpc(ANON, fn, args)
  expect(error, `${fn} debía fallar con "${message}" y no falló`)
  expect(error.message === message, `${fn} falló con "${error.message}", se esperaba "${message}"`)
}

const ownVotes = () => service.select(`votes?select=question_id,nominee_id&voter_id=eq.${TEST_ID}`)
const ownTexts = () => service.select(`text_answers?select=id,question_id,body&voter_id=eq.${TEST_ID}`)
const setClose = (date: string) => service.write('PATCH', 'settings?id=eq.true', { voting_closes_at: date })

/** Llama una función de /api como lo haría Vercel, sin servidor. */
async function callApi(
  handler: (req: ApiRequest, res: ApiResponse) => Promise<void>,
  { method = 'GET', password, body }: { method?: string; password?: string; body?: unknown },
) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]) as unknown as ApiRequest
  req.method = method
  req.headers = password === undefined ? {} : { 'x-admin-password': encodeURIComponent(password) }
  const captured = { status: 0, headers: {} as Record<string, unknown>, body: '' }
  const res = {
    set statusCode(value: number) {
      captured.status = value
    },
    setHeader(key: string, value: unknown) {
      captured.headers[key.toLowerCase()] = value
    },
    end(chunk?: string) {
      captured.body = chunk ?? ''
    },
  } as unknown as ApiResponse
  await handler(req, res)
  return { status: captured.status, text: captured.body, json: captured.body ? JSON.parse(captured.body) : null }
}

async function main() {
  console.log(`Supabase: ${url}\n`)

  const [settings] = await service.select('settings?select=voting_closes_at')
  const originalClose = settings.voting_closes_at as string

  await service.write('DELETE', `participants?id=eq.${TEST_ID}`)
  await service.write('POST', 'participants', { id: TEST_ID, name: 'Prueba (se borra sola)', token: TEST_TOKEN })

  // Si la votación ya cerró (por ejemplo, el lunes), ábrela durante la prueba.
  const reopen = Date.parse(originalClose) <= Date.now()
  if (reopen) await setClose(new Date(Date.now() + 3_600_000).toISOString())

  try {
    console.log('Esquema')
    await check('las preguntas de la base de datos coinciden con src/data/questions.ts', async () => {
      const data = await service.select('questions?select=id,type,position&order=position')
      const db = data.map((q) => `${q.position}:${q.id}:${q.type}`).join(',')
      const code = QUESTIONS.map((q) => `${q.number}:${q.id}:${q.type}`).join(',')
      expect(db === code, `Diferentes.\n      DB:     ${db}\n      código: ${code}`)
      expect(QUESTIONS.length === 40, `Se esperaban 40 preguntas, hay ${QUESTIONS.length}`)
    })
    await check('los 13 que votan tienen token aleatorio URL-safe de 12+ caracteres; Dalila no tiene', async () => {
      const data = await service.select(`participants?select=name,token&id=neq.${TEST_ID}&order=id`)
      expect(data.length === 14, `Hay ${data.length} opciones, se esperaban 14`)
      const voters = data.filter((p) => p.token !== null)
      expect(voters.length === 13, `Hay ${voters.length} participantes con token`)
      expect(voters.some((p) => p.name === 'Renata'), 'Renata no tiene token')
      expect(data.find((p) => p.name === 'Dalila')?.token === null, 'Dalila no debería tener token')
      expect(
        voters.every((p) => /^[A-Za-z0-9_-]{12,}$/.test(p.token)),
        'Algún token no es URL-safe o es muy corto',
      )
      expect(new Set(voters.map((p) => p.token)).size === 13, 'Hay tokens repetidos')
    })

    console.log('\nVotos')
    await check('votar con un token válido funciona', async () => {
      const { error } = await rpc(ANON, 'submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_Q, p_nominee_id: 1 })
      expect(!error, `submit_vote falló: ${error?.message}`)
      const rows = await ownVotes()
      expect(rows.length === 1 && rows[0].nominee_id === 1, `Votos guardados: ${JSON.stringify(rows)}`)
    })
    await check('un token inválido es rechazado (votar, texto y boleta)', async () => {
      await expectRpcError('submit_vote', { p_token: 'token-que-no-existe', p_question_id: VOTE_Q, p_nominee_id: 1 }, 'invalid_token')
      await expectRpcError('submit_vote', { p_token: '', p_question_id: VOTE_Q, p_nominee_id: 1 }, 'invalid_token')
      await expectRpcError('submit_text_answer', { p_token: 'token-que-no-existe', p_question_id: TEXT_Q, p_body: 'x' }, 'invalid_token')
      await expectRpcError('get_ballot', { p_token: 'token-que-no-existe' }, 'invalid_token')
    })
    await check('editar un voto sobrescribe el anterior, no lo duplica', async () => {
      const { error } = await rpc(ANON, 'submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_Q, p_nominee_id: 2 })
      expect(!error, `submit_vote falló: ${error?.message}`)
      const rows = (await ownVotes()).filter((row) => row.question_id === VOTE_Q)
      expect(rows.length === 1, `Hay ${rows.length} filas para la misma pregunta`)
      expect(rows[0].nominee_id === 2, `Quedó nominee_id=${rows[0].nominee_id}, se esperaba 2`)
    })
    await check('se puede votar por Dalila y por Renata', async () => {
      const people = await service.select('participants?select=id,name&name=in.(Dalila,Renata)')
      for (const person of people) {
        const { error } = await rpc(ANON, 'submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_QUESTIONS[2].id, p_nominee_id: person.id })
        expect(!error, `votar por ${person.name} falló: ${error?.message}`)
      }
      await service.write('DELETE', `votes?voter_id=eq.${TEST_ID}&question_id=eq.${VOTE_QUESTIONS[2].id}`)
    })
    await check('se puede votar por uno mismo', async () => {
      const { error } = await rpc(ANON, 'submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_QUESTIONS[1].id, p_nominee_id: TEST_ID })
      expect(!error, `submit_vote falló: ${error?.message}`)
    })
    await check('preguntas fuera de la lista blanca y nominados inexistentes son rechazados', async () => {
      await expectRpcError('submit_vote', { p_token: TEST_TOKEN, p_question_id: 'no-existe', p_nominee_id: 1 }, 'invalid_question')
      await expectRpcError('submit_vote', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_nominee_id: 1 }, 'invalid_question')
      await expectRpcError('submit_text_answer', { p_token: TEST_TOKEN, p_question_id: VOTE_Q, p_body: 'x' }, 'invalid_question')
      await expectRpcError('submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_Q, p_nominee_id: 555 }, 'invalid_nominee')
    })

    console.log('\nRespuestas abiertas')
    await check('guardar, editar y vaciar: la fila se actualiza y luego se borra', async () => {
      let res = await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: 'Primera versión' })
      expect(!res.error, `guardar falló: ${res.error?.message}`)
      const [first] = await ownTexts()
      expect(first?.body === 'Primera versión', `Se guardó: ${JSON.stringify(first)}`)

      res = await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: '  Editada\n' })
      expect(!res.error, `editar falló: ${res.error?.message}`)
      const edited = await ownTexts()
      expect(edited.length === 1 && edited[0].body === 'Editada', `Tras editar: ${JSON.stringify(edited)}`)
      expect(edited[0].id === first.id, 'Editar cambió el id de la respuesta')

      res = await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: '' })
      expect(!res.error, `vaciar falló: ${res.error?.message}`)
      expect((await ownTexts()).length === 0, 'La fila no se borró al vaciar el texto')

      await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: 'x' })
      await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: ' \n\t ' })
      expect((await ownTexts()).length === 0, 'Solo espacios también debe borrar la fila')
    })
    await check('más de 500 caracteres es rechazado; 500 exactos se aceptan', async () => {
      await expectRpcError('submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: 'a'.repeat(501) }, 'answer_too_long')
      const { error } = await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: 'ñ'.repeat(500) })
      expect(!error, `500 caracteres falló: ${error?.message}`)
    })
    await check('get_ballot regresa nombre, votos y respuestas propias, sin tokens', async () => {
      await rpc(ANON, 'submit_text_answer', { p_token: TEST_TOKEN, p_question_id: 'secreto-anonimo', p_body: 'Mi secreto de prueba' })
      const { data, error } = await rpc(ANON, 'get_ballot', { p_token: TEST_TOKEN })
      expect(!error, `get_ballot falló: ${error?.message}`)
      const ballot = data as {
        voter: { name: string }
        participants: { id: number; name: string }[]
        votes: unknown[]
        text_answers: { question_id: string; body: string }[]
        is_open: boolean
      }
      expect(ballot.voter.name === 'Prueba (se borra sola)', 'Nombre equivocado')
      const names = ballot.participants.map((p) => p.name)
      expect(names.includes('Dalila') && names.includes('Renata'), `Opciones en la boleta: ${names.join(', ')}`)
      expect(ballot.votes.length === 2, `Se esperaban 2 votos, hay ${ballot.votes.length}`)
      expect(ballot.text_answers.some((t) => t.body === 'Mi secreto de prueba'), 'No regresó la respuesta propia')
      expect(ballot.is_open === true, 'La votación debería estar abierta')
      expect(!JSON.stringify(data).includes('token'), 'La boleta incluye tokens')
      expect(ballot.participants.every((p) => Object.keys(p).sort().join() === 'id,name'), 'Participantes con campos extra')
    })

    console.log('\nPermisos de la anon key')
    await check('con la anon key no se puede hacer select sobre votes', async () => {
      const { data, error } = await rest(ANON, 'GET', 'votes?select=*')
      expect(error && !data, `select sobre votes regresó datos: ${JSON.stringify(data)}`)
    })
    await check('ni sobre participants, text_answers, settings ni questions', async () => {
      for (const table of ['participants', 'text_answers', 'settings', 'questions']) {
        const { data, error } = await rest(ANON, 'GET', `${table}?select=*`)
        expect(error && !data, `select sobre ${table} regresó datos`)
      }
    })
    await check('la anon key no puede insertar votos directo ni llamar funciones admin_*', async () => {
      const insert = await rest(ANON, 'POST', 'votes', { voter_id: 1, question_id: VOTE_Q, nominee_id: 1 })
      expect(insert.error, 'insert directo sobre votes no falló')
      for (const fn of ['admin_vote_totals', 'admin_text_answers', 'admin_links']) {
        const { error } = await rpc(ANON, fn)
        expect(error, `${fn} se pudo llamar con la anon key`)
      }
    })
    await check('participation() solo regresa nombre y conteo (y no cuenta las abiertas)', async () => {
      const { data, error } = await rpc(ANON, 'participation')
      expect(!error, `participation falló: ${error?.message}`)
      const rows = data as Record<string, unknown>[]
      expect(rows.every((row) => Object.keys(row).sort().join() === 'answered,name'), `Campos: ${Object.keys(rows[0])}`)
      expect(!rows.some((row) => row.name === 'Dalila'), 'Dalila no vota: no debe salir en participation()')
      expect(rows.some((row) => row.name === 'Renata'), 'Renata debe salir en participation()')
      const mine = rows.find((row) => row.name === 'Prueba (se borra sola)')
      expect(mine?.answered === 2, `Se esperaban 2 respondidas (solo votos), hay ${mine?.answered}`)
    })

    console.log('\nFunciones /api')
    await check('/api/results y /api/links exigen x-admin-password', async () => {
      for (const handler of [results, links]) {
        expect((await callApi(handler, {})).status === 401, 'sin header no regresó 401')
        expect((await callApi(handler, { password: 'incorrecta' })).status === 401, 'con contraseña mala no regresó 401')
      }
      expect((await callApi(results, { method: 'POST', password: adminPassword })).status === 405, 'POST a results no regresó 405')
    })
    let payload: ResultsPayload | undefined
    await check('/api/results: ganador, votos y top 3 por pregunta', async () => {
      const response = await callApi(results, { password: adminPassword })
      expect(response.status === 200, `status ${response.status}: ${response.text}`)
      payload = response.json as ResultsPayload
      expect(payload.questions.length === 40, `Hay ${payload.questions.length} preguntas en el resultado`)
      const first = payload.questions.find((q) => q.id === VOTE_Q)
      expect(first?.type === 'vote', 'Falta la primera pregunta')
      expect(first.winners.some((w) => w.votes >= 1) && first.top3.length >= 1, `Sin ganador: ${JSON.stringify(first)}`)
    })
    await check('/api/results no contiene voter_id, tokens ni nada que relacione respuestas con personas', async () => {
      expect(payload, 'sin payload')
      const json = JSON.stringify(payload)
      for (const forbidden of ['voter_id', 'voter', 'token', 'updated_at', TEST_TOKEN]) {
        expect(!json.includes(forbidden), `El JSON contiene "${forbidden}"`)
      }
      const everyone = await service.select('participants?select=token')
      expect(!everyone.some((p) => json.includes(p.token)), 'El JSON contiene un token')
      for (const question of payload.questions) {
        if (question.type === 'vote') {
          const keys = Object.keys(question).sort().join()
          expect(keys === 'id,top3,total_votes,type,winners', `Campos inesperados en ${question.id}: ${keys}`)
          continue
        }
        for (const answer of question.answers) {
          expect(Object.keys(answer).sort().join() === 'body,hidden,id', `Campos en respuesta: ${Object.keys(answer)}`)
          expect(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(answer.id), `id no es UUID v4: ${answer.id}`)
        }
      }
      const secret = payload.questions.find((q) => q.id === 'secreto-anonimo')
      expect(secret?.type === 'text' && secret.answers.some((a) => a.body === 'Mi secreto de prueba'), 'No aparece la respuesta')
      console.log(`      ejemplo: ${JSON.stringify(secret.answers.find((a) => a.body === 'Mi secreto de prueba'))}`)
    })
    await check('/api/hide-answer oculta y muestra una respuesta', async () => {
      const secret = payload?.questions.find((q) => q.id === 'secreto-anonimo')
      expect(secret?.type === 'text', 'sin respuesta para ocultar')
      const target = secret.answers.find((a) => a.body === 'Mi secreto de prueba')!
      expect((await callApi(hideAnswer, { method: 'POST', body: { id: target.id, hidden: true } })).status === 401, 'sin contraseña no dio 401')
      let response = await callApi(hideAnswer, { method: 'POST', password: adminPassword, body: { id: target.id, hidden: true } })
      expect(response.status === 200, `status ${response.status}: ${response.text}`)
      const after = (await callApi(results, { password: adminPassword })).json as ResultsPayload
      const hidden = after.questions.find((q) => q.id === 'secreto-anonimo')
      expect(hidden?.type === 'text' && hidden.answers.find((a) => a.id === target.id)?.hidden === true, 'No quedó oculta')
      response = await callApi(hideAnswer, { method: 'POST', password: adminPassword, body: { id: target.id, hidden: false } })
      expect(response.status === 200, 'No se pudo volver a mostrar')
      response = await callApi(hideAnswer, { method: 'POST', password: adminPassword, body: { id: 'no-es-uuid', hidden: true } })
      expect(response.status === 400, `id inválido dio ${response.status}`)
      response = await callApi(hideAnswer, {
        method: 'POST',
        password: adminPassword,
        body: { id: '00000000-0000-4000-8000-000000000000', hidden: true },
      })
      expect(response.status === 404, `id inexistente dio ${response.status}`)
    })
    await check('/api/links regresa los 13 links (Renata sí, Dalila no)', async () => {
      const response = await callApi(links, { password: adminPassword })
      expect(response.status === 200, `status ${response.status}`)
      const list = (response.json as { links: { name: string; token: string }[] }).links
      expect(list.filter((l) => l.name !== 'Prueba (se borra sola)').length === 13, `Hay ${list.length} links`)
      expect(list.some((l) => l.name === 'Renata') && !list.some((l) => l.name === 'Dalila'), 'Links equivocados')
      expect(list.every((l) => typeof l.token === 'string'), 'Hay un link sin token')
    })

    console.log('\nCierre de la votación')
    await check('después de voting_closes_at ya no se puede votar ni escribir', async () => {
      await setClose(new Date(Date.now() - 60_000).toISOString())
      await expectRpcError('submit_vote', { p_token: TEST_TOKEN, p_question_id: VOTE_Q, p_nominee_id: 3 }, 'voting_closed')
      await expectRpcError('submit_text_answer', { p_token: TEST_TOKEN, p_question_id: TEXT_Q, p_body: 'tarde' }, 'voting_closed')
      const ballot = await rpc(ANON, 'get_ballot', { p_token: TEST_TOKEN })
      expect((ballot.data as { is_open: boolean }).is_open === false, 'get_ballot sigue diciendo is_open=true')
      const rows = (await ownVotes()).filter((row) => row.question_id === VOTE_Q)
      expect(rows[0].nominee_id === 2, 'El voto cambió después del cierre')
    })
  } finally {
    await setClose(originalClose)
    await service.write('DELETE', `participants?id=eq.${TEST_ID}`)
    const [restored] = await service.select('settings?select=voting_closes_at')
    const leftovers = (await ownVotes()).length + (await ownTexts()).length
    console.log(
      `\nLimpieza: cierre restaurado a ${restored.voting_closes_at}; participante de prueba borrado (${leftovers} filas restantes).`,
    )
  }

  console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodo bien. ✦')
  process.exit(failures ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
