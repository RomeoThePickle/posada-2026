// Forma de la respuesta de GET /api/results. Compartido por /api y el cliente.
// Nada aquí identifica a un votante ni al autor de una respuesta abierta.

export interface NomineeResult {
  name: string
  votes: number
}

export interface VoteQuestionResult {
  id: string
  type: 'vote'
  total_votes: number
  /** Varios si hay empate. Vacío si nadie votó. */
  winners: NomineeResult[]
  top3: NomineeResult[]
}

export interface TextAnswer {
  id: string
  body: string
  hidden: boolean
}

export interface TextQuestionResult {
  id: string
  type: 'text'
  /** En orden aleatorio en cada consulta. */
  answers: TextAnswer[]
}

export type QuestionResult = VoteQuestionResult | TextQuestionResult

export interface ResultsPayload {
  generated_at: string
  questions: QuestionResult[]
}
