import { postgrestHeaders } from './postgrest'

// El navegador solo usa la anon key y solo llama funciones RPC: las tablas
// están cerradas con RLS y sin permisos para `anon`. Se llama a PostgREST con
// fetch en lugar de supabase-js para no cargar todo el SDK en el celular de
// cada votante.
const url = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '')
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{12,64}$/

export type RpcErrorCode =
  | 'invalid_token'
  | 'voting_closed'
  | 'invalid_question'
  | 'invalid_nominee'
  | 'answer_too_long'
  | 'unavailable'

const KNOWN_CODES: RpcErrorCode[] = [
  'invalid_token',
  'voting_closed',
  'invalid_question',
  'invalid_nominee',
  'answer_too_long',
]

export class RpcError extends Error {
  readonly code: RpcErrorCode

  constructor(code: RpcErrorCode, message?: string) {
    super(message ?? code)
    this.code = code
  }
}

async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!url || !anonKey) throw new RpcError('unavailable', 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY')
  let response: Response
  try {
    response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: postgrestHeaders(anonKey),
      body: JSON.stringify(args),
    })
  } catch (error) {
    throw new RpcError('unavailable', error instanceof Error ? error.message : 'Sin conexión')
  }
  const text = await response.text()
  const data: unknown = text ? JSON.parse(text) : null
  if (!response.ok) {
    const message = (data as { message?: string } | null)?.message ?? `HTTP ${response.status}`
    throw new RpcError(KNOWN_CODES.find((known) => message === known) ?? 'unavailable', message)
  }
  return data as T
}

export interface Participant {
  id: number
  name: string
}

export interface Ballot {
  voter: Participant
  participants: Participant[]
  votes: { question_id: string; nominee_id: number }[]
  text_answers: { question_id: string; body: string }[]
  voting_closes_at: string
  is_open: boolean
  server_now: string
}

export interface ParticipationRow {
  name: string
  /** Preguntas de voto respondidas (las abiertas no cuentan, por anonimato). */
  answered: number
}

export const getBallot = (token: string) => call<Ballot>('get_ballot', { p_token: token })

export const submitVote = (token: string, questionId: string, nomineeId: number) =>
  call<void>('submit_vote', { p_token: token, p_question_id: questionId, p_nominee_id: nomineeId })

export const submitTextAnswer = (token: string, questionId: string, body: string) =>
  call<void>('submit_text_answer', { p_token: token, p_question_id: questionId, p_body: body })

export const getParticipation = () => call<ParticipationRow[]>('participation')
