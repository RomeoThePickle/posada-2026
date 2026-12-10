import { randomInt } from 'node:crypto'
import { QUESTIONS } from '../../src/data/questions.js'
import type { NomineeResult, QuestionResult, ResultsPayload, TextAnswer } from '../../src/lib/results.js'

export interface TotalRow {
  question_id: string
  nominee: string
  votes: number
}

export interface AnswerRow {
  id: string
  question_id: string
  body: string
  hidden: boolean
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export function buildResults(totals: TotalRow[], answers: AnswerRow[]): ResultsPayload {
  const questions = QUESTIONS.map((question): QuestionResult => {
    if (question.type === 'vote') {
      const ranking: NomineeResult[] = totals
        .filter((row) => row.question_id === question.id)
        .map((row) => ({ name: row.nominee, votes: row.votes }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, 'es'))
      const best = ranking[0]?.votes ?? 0
      return {
        id: question.id,
        type: 'vote',
        total_votes: ranking.reduce((sum, row) => sum + row.votes, 0),
        winners: best > 0 ? ranking.filter((row) => row.votes === best) : [],
        top3: ranking.slice(0, 3),
      }
    }

    // Se copian solo estos tres campos a propósito: nada más sale de aquí.
    const visible: TextAnswer[] = answers
      .filter((row) => row.question_id === question.id)
      .map(({ id, body, hidden }) => ({ id, body, hidden }))
    return { id: question.id, type: 'text', answers: shuffle(visible) }
  })

  return { generated_at: new Date().toISOString(), questions }
}
