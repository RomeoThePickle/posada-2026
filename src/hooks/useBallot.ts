import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Question } from '@/data/questions'
import { RpcError, submitTextAnswer, submitVote, type Ballot } from '@/lib/supabase'

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

const TEXT_DEBOUNCE_MS = 800
// setTimeout no acepta más de ~24.8 días.
const MAX_TIMEOUT_MS = 2 ** 31 - 1

export const CLOSED_MESSAGE = 'Las urnas cerraron. Nos vemos en la posada.'

/**
 * Estado de la boleta con guardado inmediato:
 * - Votos: UI optimista; si falla, regresa al último valor confirmado y avisa.
 * - Texto: debounce de 800 ms; se guarda también al salir del campo o de la app.
 * Las peticiones de una misma pregunta van en fila, así el último cambio es
 * el que queda en la base de datos.
 */
export function useBallot(token: string, ballot: Ballot) {
  const [votes, setVotes] = useState<Record<string, number>>(() =>
    Object.fromEntries(ballot.votes.map((v) => [v.question_id, v.nominee_id])),
  )
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(ballot.text_answers.map((t) => [t.question_id, t.body])),
  )
  const [textStatus, setTextStatus] = useState<Record<string, SaveStatus>>({})
  const [isOpen, setIsOpen] = useState(ballot.is_open)

  const queues = useRef(new Map<string, Promise<unknown>>())
  const inFlight = useRef(0)
  const confirmedVotes = useRef(new Map(ballot.votes.map((v) => [v.question_id, v.nominee_id])))
  const voteVersion = useRef(new Map<string, number>())
  const savedTexts = useRef(new Map(ballot.text_answers.map((t) => [t.question_id, t.body])))
  const pendingTexts = useRef(new Map<string, string>())
  const timers = useRef(new Map<string, number>())

  // Cerrar la boleta en vivo cuando llegue la hora (con el reloj del servidor).
  useEffect(() => {
    if (!isOpen) return
    const skew = Date.parse(ballot.server_now) - Date.now()
    const remaining = Date.parse(ballot.voting_closes_at) - (Date.now() + skew)
    if (remaining > MAX_TIMEOUT_MS) return
    const id = window.setTimeout(() => setIsOpen(false), Math.max(0, remaining))
    return () => window.clearTimeout(id)
  }, [isOpen, ballot.server_now, ballot.voting_closes_at])

  const enqueue = useCallback((questionId: string, task: () => Promise<void>) => {
    const run = (queues.current.get(questionId) ?? Promise.resolve()).catch(() => undefined).then(task)
    queues.current.set(questionId, run)
    inFlight.current += 1
    return run.finally(() => {
      inFlight.current -= 1
    })
  }, [])

  const reportError = useCallback((error: unknown, fallback: string) => {
    if (error instanceof RpcError && error.code === 'voting_closed') {
      setIsOpen(false)
      toast.error(CLOSED_MESSAGE, { id: 'closed' })
    } else {
      toast.error(fallback, { id: 'save-error' })
    }
  }, [])

  const vote = useCallback(
    (questionId: string, nomineeId: number) => {
      if (!isOpen) return
      setVotes((prev) => ({ ...prev, [questionId]: nomineeId }))
      const version = (voteVersion.current.get(questionId) ?? 0) + 1
      voteVersion.current.set(questionId, version)

      enqueue(questionId, () => submitVote(token, questionId, nomineeId))
        .then(() => {
          confirmedVotes.current.set(questionId, nomineeId)
        })
        .catch((error: unknown) => {
          // Solo revertir si no hubo otro clic después de este.
          if (voteVersion.current.get(questionId) === version) {
            const confirmed = confirmedVotes.current.get(questionId)
            setVotes((prev) => {
              const next = { ...prev }
              if (confirmed === undefined) delete next[questionId]
              else next[questionId] = confirmed
              return next
            })
          }
          reportError(error, 'No se guardó tu voto. Revisa tu conexión e inténtalo de nuevo.')
        })
    },
    [enqueue, isOpen, reportError, token],
  )

  const setStatus = useCallback((questionId: string, status: SaveStatus) => {
    setTextStatus((prev) => (prev[questionId] === status ? prev : { ...prev, [questionId]: status }))
  }, [])

  const flushText = useCallback(
    (questionId: string) => {
      window.clearTimeout(timers.current.get(questionId))
      timers.current.delete(questionId)
      const body = pendingTexts.current.get(questionId)
      if (body === undefined) return
      pendingTexts.current.delete(questionId)

      const trimmed = body.trim()
      if (trimmed === (savedTexts.current.get(questionId) ?? '')) {
        setStatus(questionId, trimmed ? 'saved' : 'idle')
        return
      }

      setStatus(questionId, 'saving')
      enqueue(questionId, () => submitTextAnswer(token, questionId, body))
        .then(() => {
          if (trimmed) savedTexts.current.set(questionId, trimmed)
          else savedTexts.current.delete(questionId)
          if (!pendingTexts.current.has(questionId)) setStatus(questionId, 'saved')
        })
        .catch((error: unknown) => {
          if (!pendingTexts.current.has(questionId)) setStatus(questionId, 'error')
          reportError(error, 'No se guardó tu respuesta. Revisa tu conexión e inténtalo de nuevo.')
        })
    },
    [enqueue, reportError, setStatus, token],
  )

  const editText = useCallback(
    (questionId: string, value: string) => {
      if (!isOpen) return
      setTexts((prev) => ({ ...prev, [questionId]: value }))
      pendingTexts.current.set(questionId, value)
      setStatus(questionId, 'pending')
      window.clearTimeout(timers.current.get(questionId))
      timers.current.set(
        questionId,
        window.setTimeout(() => flushText(questionId), TEXT_DEBOUNCE_MS),
      )
    },
    [flushText, isOpen, setStatus],
  )

  const retryText = useCallback(
    (questionId: string) => {
      pendingTexts.current.set(questionId, texts[questionId] ?? '')
      savedTexts.current.delete(questionId)
      flushText(questionId)
    },
    [flushText, texts],
  )

  const flushAllTexts = useCallback(() => {
    for (const questionId of [...pendingTexts.current.keys()]) flushText(questionId)
  }, [flushText])

  // Guardar lo pendiente si se cambia de app, y avisar antes de cerrar con
  // cambios sin guardar.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flushAllTexts()
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (pendingTexts.current.size > 0 || inFlight.current > 0) {
        flushAllTexts()
        event.preventDefault()
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('beforeunload', onBeforeUnload)
      flushAllTexts()
    }
  }, [flushAllTexts])

  const isAnswered = useCallback(
    (question: Question) =>
      question.type === 'vote' ? votes[question.id] !== undefined : (texts[question.id] ?? '').trim() !== '',
    [texts, votes],
  )

  return { votes, texts, textStatus, isOpen, isAnswered, vote, editText, flushText, retryText, flushAllTexts }
}
