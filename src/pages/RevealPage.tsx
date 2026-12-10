import {
  ArrowLeft,
  ArrowRight,
  ListOrdered,
  Maximize,
  Mic,
  Minimize,
  RefreshCw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import heroArt from '@/assets/fiesta-posada.webp'
import { AdminGate } from '@/components/AdminGate'
import { PapelPicado } from '@/components/PapelPicado'
import { Button } from '@/components/ui/button'
import { fetchResults, UnauthorizedError } from '@/lib/admin'
import { celebrate, playCrash, playDrumroll, stopDrumroll, unlockAudio } from '@/lib/celebrate'
import type { ResultsPayload, VoteQuestionResult } from '@/lib/results'
import { buildRevealSteps, SECRET_QUESTION_ID, type RevealStep } from '@/lib/revealSteps'

const SUSPENSE_MS = 2600
const SAVED_STEP = 'posada-reveal-step'
const SAVED_ORDER = 'posada-reveal-order'

// Si la pestaña se recarga a media posada, se retoma donde iba.
function readSavedStep(): { key: string; top3: boolean } | null {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED_STEP) ?? 'null')
  } catch {
    return null
  }
}

export default function RevealPage() {
  return (
    <AdminGate label="REVELACIÓN">
      {(password, logout) => <RevealShow password={password} logout={logout} />}
    </AdminGate>
  )
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  else void document.documentElement.requestFullscreen?.().catch(() => undefined)
}

/**
 * /api/results baraja las respuestas abiertas en cada consulta. Durante la
 * proyección el orden debe quedarse fijo (al recargar o al darle "Actualizar"),
 * así que se guarda el primero que tocó y las respuestas nuevas van al final.
 */
function keepAnswerOrder(payload: ResultsPayload): ResultsPayload {
  let saved: string[] = []
  try {
    saved = JSON.parse(sessionStorage.getItem(SAVED_ORDER) ?? '[]')
  } catch {
    saved = []
  }
  const rank = new Map(saved.map((id, i) => [id, i]))
  const position = (id: string) => rank.get(id) ?? saved.length
  const questions = payload.questions.map((q) =>
    q.type === 'text' ? { ...q, answers: [...q.answers].sort((a, b) => position(a.id) - position(b.id)) } : q,
  )
  try {
    const order = questions.flatMap((q) => (q.type === 'text' ? q.answers.map((a) => a.id) : []))
    sessionStorage.setItem(SAVED_ORDER, JSON.stringify(order))
  } catch {
    // Sin storage: el orden puede cambiar si se recarga.
  }
  return { ...payload, questions }
}

function RevealShow({ password, logout }: { password: string; logout: () => void }) {
  const navigate = useNavigate()
  const [results, setResults] = useState<ResultsPayload | null>(null)
  const [loadError, setLoadError] = useState('')
  const [index, setIndex] = useState(0)
  const [showTop3, setShowTop3] = useState(() => readSavedStep()?.top3 ?? true)
  const [soundOn, setSoundOn] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const forward = useRef(true)
  const restored = useRef(false)
  const soundRef = useRef(soundOn)
  soundRef.current = soundOn

  const load = useCallback(async () => {
    setLoadError('')
    try {
      setResults(keepAnswerOrder(await fetchResults(password)))
    } catch (error) {
      if (error instanceof UnauthorizedError) logout()
      else setLoadError('No se pudieron cargar los resultados.')
    }
  }, [password, logout])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const steps = useMemo(() => (results ? buildRevealSteps(results, showTop3) : []), [results, showTop3])
  const current = Math.min(index, Math.max(steps.length - 1, 0))
  const step = steps[current] as RevealStep | undefined

  useEffect(() => {
    if (restored.current || steps.length === 0) return
    restored.current = true
    const saved = readSavedStep()?.key.replace(/:suspense$/, ':question')
    const target = saved ? steps.findIndex((s) => s.key === saved) : -1
    if (target > 0) {
      forward.current = false
      setIndex(target)
    }
  }, [steps])

  const next = useCallback(() => {
    unlockAudio()
    // Durante el redoble no se puede saltar: el ganador llega solo.
    if (!step || step.kind === 'suspense') return
    if (step.kind === 'intro' && !document.fullscreenElement) toggleFullscreen()
    forward.current = true
    setIndex(Math.min(current + 1, steps.length - 1))
  }, [step, current, steps.length])

  const prev = useCallback(() => {
    let target = current - 1
    while (target > 0 && steps[target].kind === 'suspense') target--
    forward.current = false
    setIndex(Math.max(0, target))
  }, [current, steps])

  const jump = useCallback((target: number) => {
    forward.current = false
    setIndex(target)
  }, [])

  const toggleTop3 = useCallback(() => {
    if (!results || !step) return
    const nextShow = !showTop3
    const nextSteps = buildRevealSteps(results, nextShow)
    let target = nextSteps.findIndex((s) => s.key === step.key)
    if (target < 0) target = nextSteps.findIndex((s) => s.key === step.key.replace(/:top3$/, ':winner'))
    forward.current = false
    setShowTop3(nextShow)
    setIndex(Math.max(0, target))
  }, [results, showTop3, step])

  // "Y el premio es para…": redoble y avance automático al ganador.
  const stepKey = step?.key
  const stepKind = step?.kind
  useEffect(() => {
    if (stepKind !== 'suspense') return
    if (soundRef.current) playDrumroll(SUSPENSE_MS)
    const id = window.setTimeout(() => {
      forward.current = true
      setIndex((i) => i + 1)
    }, SUSPENSE_MS)
    return () => {
      window.clearTimeout(id)
      stopDrumroll()
    }
  }, [stepKey, stepKind])

  useEffect(() => {
    if (!stepKey || !restored.current) return
    try {
      sessionStorage.setItem(SAVED_STEP, JSON.stringify({ key: stepKey, top3: showTop3 }))
    } catch {
      // Sin storage: simplemente no se retoma al recargar.
    }
  }, [stepKey, showTop3])

  useEffect(() => {
    if (step?.kind !== 'winner' || !forward.current || step.result.winners.length === 0) return
    celebrate()
    if (soundRef.current) playCrash()
    // Solo al llegar a un ganador nuevo.
  }, [stepKey])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if ((event.target as HTMLElement).closest('input, textarea')) return
      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
        case 'Enter':
          event.preventDefault()
          next()
          break
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
        case 'Backspace':
          event.preventDefault()
          prev()
          break
        case 'Home':
          event.preventDefault()
          jump(0)
          break
        case 'End':
          event.preventDefault()
          jump(Math.max(steps.length - 1, 0))
          break
        case 't':
        case 'T':
          toggleTop3()
          break
        case 'f':
        case 'F':
          toggleFullscreen()
          break
        case 'm':
        case 'M':
          setSoundOn((on) => !on)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, jump, toggleTop3, steps.length])

  return (
    <div className="reveal-screen" onClick={next}>
      <PapelPicado />
      <div className="reveal-body">
        {step ? (
          <StepView key={step.key} step={step} />
        ) : (
          <div className="reveal-center">
            <span className="secret-stars">✦ ✧ ✦</span>
            <p className="reveal-lead">{loadError || 'Cargando resultados…'}</p>
            {loadError && (
              <Button variant="secondary" size="lg" onClick={() => void load()}>
                Reintentar
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="reveal-toolbar" onClick={(event) => event.stopPropagation()} onMouseDown={(e) => e.preventDefault()}>
        <Button variant="ghost" size="icon" onClick={prev} disabled={current === 0} aria-label="Anterior" title="Anterior (←)">
          <ArrowLeft />
        </Button>
        <span className="reveal-counter">
          {steps.length ? current + 1 : 0} / {steps.length}
        </span>
        <Button
          variant="ghost"
          size="icon"
          onClick={next}
          disabled={!step || step.kind === 'suspense' || current === steps.length - 1}
          aria-label="Siguiente"
          title="Siguiente (→, espacio)"
        >
          <ArrowRight />
        </Button>
        <span className="toolbar-divider" />
        <Button variant="ghost" size="sm" onClick={toggleTop3} aria-pressed={showTop3} title="Mostrar top 3 (T)">
          <ListOrdered />
          Top 3: {showTop3 ? 'sí' : 'no'}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setSoundOn((on) => !on)}
          aria-label={soundOn ? 'Silenciar' : 'Activar sonido'}
          title="Sonido (M)"
        >
          {soundOn ? <Volume2 /> : <VolumeX />}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Actualizar resultados" title="Actualizar resultados">
          <RefreshCw />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleFullscreen}
          aria-label="Pantalla completa"
          title="Pantalla completa (F)"
        >
          {isFullscreen ? <Minimize /> : <Maximize />}
        </Button>
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')} aria-label="Salir" title="Salir al panel">
          <X />
        </Button>
      </div>
    </div>
  )
}

function StepView({ step }: { step: RevealStep }) {
  switch (step.kind) {
    case 'intro':
      return (
        <div className="reveal-center reveal-step">
          <img src={heroArt} alt="" className="reveal-intro-art" />
          <p className="eyebrow">LA POSADA · DOMINGO 13 DE DICIEMBRE</p>
          <h1 className="reveal-title">
            Exceso de Entusiasmo
            <span className="hero-year">
              2026<span>✦</span>
            </span>
          </h1>
          <p className="reveal-lead">Grandes amigos. Dudosos méritos. Una noche para premiarlos a todos.</p>
          <p className="reveal-hint">{step.awards} premios · Toca la pantalla o presiona → para empezar</p>
        </div>
      )

    case 'question':
    case 'suspense':
    case 'winner':
    case 'top3':
      return (
        <div className={`reveal-stage reveal-step ${step.kind === 'question' ? '' : 'compact'}`}>
          <p className="eyebrow">
            PREMIOS 2026 · {step.award} / {step.awards}
          </p>
          <p className="reveal-group">{step.category.title}</p>
          <h1 className="reveal-question">{step.question.text}</h1>
          {step.kind === 'question' && <p className="reveal-hint">Toca para continuar</p>}
          {step.kind === 'suspense' && (
            <div className="winner-space">
              <span className="secret-stars drumroll">✦ ✧ ✦</span>
              <p className="suspense-text">Y el premio es para…</p>
            </div>
          )}
          {step.kind === 'winner' && <Winner result={step.result} />}
          {step.kind === 'top3' && <Podium result={step.result} />}
        </div>
      )

    case 'mic':
      return (
        <div className="reveal-center reveal-step">
          <Mic className="winner-trophy" />
          <p className="eyebrow">ÚLTIMA RONDA</p>
          <h1 className="reveal-title">Micrófono abierto</h1>
          <p className="reveal-lead">Aquí no se vota a nadie. Se confiesa.</p>
        </div>
      )

    case 'text-title':
      return (
        <div className="reveal-center reveal-step">
          <p className="eyebrow">
            MICRÓFONO ABIERTO · {step.count} {step.count === 1 ? 'RESPUESTA' : 'RESPUESTAS'}
          </p>
          <h1 className="reveal-title medium">{step.question.text}</h1>
          {step.question.id === SECRET_QUESTION_ID && (
            <p className="reveal-lead">Se leen en anónimo. Adivinen de quién es cada uno… nadie lo va a confirmar.</p>
          )}
        </div>
      )

    case 'guess':
      return (
        <div className="reveal-center reveal-step">
          <p className="eyebrow">
            SECRETO {step.n} DE {step.count}
          </p>
          <h1 className="guess-title">¿De quién es?</h1>
          <p className="reveal-hint">Toca para leerlo en voz alta</p>
        </div>
      )

    case 'answer': {
      const { body } = step.answer
      const size = body.length > 320 ? 'long' : body.length > 140 ? 'medium' : 'short'
      const secret = step.question.id === SECRET_QUESTION_ID
      return (
        <div className="reveal-letter-wrap reveal-step">
          <p className="eyebrow">
            {secret ? 'SECRETO' : step.question.text.toUpperCase()} · {step.n} / {step.count}
          </p>
          <figure className={`letter-card ${size}`}>
            <span className="letter-tape" aria-hidden="true" />
            <blockquote>{body}</blockquote>
            <figcaption>{secret ? '¿De quién es?' : '— Anónimo'}</figcaption>
          </figure>
        </div>
      )
    }

    case 'outro':
      return (
        <div className="reveal-center reveal-step">
          <span className="secret-stars">✦ ✧ ✦</span>
          <h1 className="reveal-title">Eso es todo.</h1>
          <p className="reveal-lead">Gracias por tanto entusiasmo. ¡Salud! 🥂</p>
        </div>
      )
  }
}

function Winner({ result }: { result: VoteQuestionResult }) {
  const { winners } = result
  if (winners.length === 0) {
    return (
      <div className="winner-space">
        <h2>Todavía sin votos</h2>
      </div>
    )
  }
  const votes = winners[0].votes
  const tie = winners.length > 1
  return (
    <div className="winner-space">
      <Trophy className="winner-trophy" />
      <h2 className={winners.length > 2 ? 'many' : ''}>{winners.map((w) => w.name).join(' + ')}</h2>
      <p className="winner-votes">
        {tie ? '¡Hay empate!' : '¡Tenemos ganador!'} · {votes} {votes === 1 ? 'voto' : 'votos'}
        {tie ? ' cada quien' : ''}
      </p>
      <p>Un trago de celebración… o de castigo. 🥂</p>
    </div>
  )
}

function Podium({ result }: { result: VoteQuestionResult }) {
  const ranked = result.top3.map((entry) => ({
    ...entry,
    rank: 1 + result.top3.filter((other) => other.votes > entry.votes).length,
  }))
  // 2º · 1º · 3º, como un podio.
  const order = [ranked[1], ranked[0], ranked[2]].filter(Boolean)
  return (
    <div className="podium">
      {order.map((entry) => (
        <div key={entry.name} className={`podium-col rank-${entry.rank}`}>
          <span className="podium-name">{entry.name}</span>
          <span className="podium-votes">
            {entry.votes} {entry.votes === 1 ? 'voto' : 'votos'}
          </span>
          <div className="podium-block">{entry.rank}</div>
        </div>
      ))}
    </div>
  )
}
