import { CATEGORY_BY_ID, QUESTIONS, type Category, type NumberedQuestion } from '@/data/questions'
import type { ResultsPayload, TextAnswer, VoteQuestionResult } from './results'

export const SECRET_QUESTION_ID = 'secreto-anonimo'

interface AwardInfo {
  question: NumberedQuestion
  category: Category
  result: VoteQuestionResult
  award: number
  awards: number
}

interface AnswerInfo {
  question: NumberedQuestion
  answer: TextAnswer
  n: number
  count: number
}

export type RevealStep = { key: string } & (
  | { kind: 'intro'; awards: number }
  | ({ kind: 'question' | 'suspense' | 'winner' | 'top3' } & AwardInfo)
  | { kind: 'mic' }
  | { kind: 'text-title'; question: NumberedQuestion; count: number }
  | ({ kind: 'guess' | 'answer' } & AnswerInfo)
  | { kind: 'outro' }
)

/**
 * Orden de la noche: todos los premios (pregunta → "Y el premio es para…" →
 * ganador → top 3 opcional) y al final el micrófono abierto, una respuesta a
 * la vez, saltando las ocultas. En el secreto anónimo cada respuesta va
 * precedida de "¿De quién es?".
 */
export function buildRevealSteps(results: ResultsPayload, showTop3: boolean): RevealStep[] {
  const byId = new Map(results.questions.map((q) => [q.id, q]))
  const voteQuestions = QUESTIONS.filter((q) => q.type === 'vote')
  const steps: RevealStep[] = [{ key: 'intro', kind: 'intro', awards: voteQuestions.length }]

  voteQuestions.forEach((question, index) => {
    const found = byId.get(question.id)
    const result: VoteQuestionResult =
      found?.type === 'vote' ? found : { id: question.id, type: 'vote', total_votes: 0, winners: [], top3: [] }
    const info: AwardInfo = {
      question,
      category: CATEGORY_BY_ID.get(question.categoryId)!,
      result,
      award: index + 1,
      awards: voteQuestions.length,
    }
    steps.push({ key: `${question.id}:question`, kind: 'question', ...info })
    steps.push({ key: `${question.id}:suspense`, kind: 'suspense', ...info })
    steps.push({ key: `${question.id}:winner`, kind: 'winner', ...info })
    if (showTop3 && result.top3.length > 1) steps.push({ key: `${question.id}:top3`, kind: 'top3', ...info })
  })

  const textSections = QUESTIONS.filter((q) => q.type === 'text')
    .map((question) => {
      const found = byId.get(question.id)
      const answers = found?.type === 'text' ? found.answers.filter((a) => !a.hidden) : []
      return { question, answers }
    })
    .filter((section) => section.answers.length > 0)

  if (textSections.length > 0) {
    steps.push({ key: 'mic', kind: 'mic' })
    for (const { question, answers } of textSections) {
      steps.push({ key: `${question.id}:title`, kind: 'text-title', question, count: answers.length })
      answers.forEach((answer, index) => {
        const info: AnswerInfo = { question, answer, n: index + 1, count: answers.length }
        if (question.id === SECRET_QUESTION_ID) steps.push({ key: `${answer.id}:guess`, kind: 'guess', ...info })
        steps.push({ key: `${answer.id}:answer`, kind: 'answer', ...info })
      })
    }
  }

  steps.push({ key: 'outro', kind: 'outro' })
  return steps
}
