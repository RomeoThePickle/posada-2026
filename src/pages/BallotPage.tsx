import { ArrowLeft, ArrowRight, Check, CheckCheck, LockKeyhole, RefreshCw, Send, Wine } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { CategoryIcon, NoticePanel, PosadaPage } from '@/components/Layout'
import { TextQuestion, VoteQuestion } from '@/components/QuestionCards'
import { Button } from '@/components/ui/button'
import { CATEGORIES, QUESTIONS } from '@/data/questions'
import { CLOSED_MESSAGE, useBallot } from '@/hooks/useBallot'
import { getBallot, RpcError, TOKEN_PATTERN, type Ballot } from '@/lib/supabase'
import InvalidLinkPage from './InvalidLinkPage'

type LoadState = { status: 'loading' } | { status: 'invalid' } | { status: 'error' } | { status: 'ready'; ballot: Ballot }

export default function BallotPage() {
  const { token = '' } = useParams()
  const validFormat = TOKEN_PATTERN.test(token)
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!validFormat) return
    let cancelled = false
    setState({ status: 'loading' })
    getBallot(token)
      .then((ballot) => {
        if (!cancelled) setState({ status: 'ready', ballot })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const invalid = error instanceof RpcError && error.code === 'invalid_token'
        setState({ status: invalid ? 'invalid' : 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [token, validFormat, attempt])

  if (!validFormat || state.status === 'invalid') return <InvalidLinkPage />

  if (state.status === 'ready') return <BallotForm token={token} ballot={state.ballot} />

  return (
    <PosadaPage homeHref={`/v/${token}`}>
      {state.status === 'loading' ? (
        <NoticePanel icon={<RefreshCw size={32} className="animate-spin" />} eyebrow="UN MOMENTO" title="Cargando tu boleta…" />
      ) : (
        <NoticePanel icon={<RefreshCw size={32} />} eyebrow="ALGO FALLÓ" title="No pudimos cargar tu boleta.">
          <p>Revisa tu conexión e inténtalo otra vez.</p>
          <Button size="lg" onClick={() => setAttempt((n) => n + 1)}>
            Reintentar
            <ArrowRight />
          </Button>
        </NoticePanel>
      )}
    </PosadaPage>
  )
}

function BallotForm({ token, ballot }: { token: string; ballot: Ballot }) {
  const { votes, texts, textStatus, isOpen, isAnswered, vote, editText, flushText, retryText, flushAllTexts } =
    useBallot(token, ballot)
  const [active, setActive] = useState(0)
  const [finished, setFinished] = useState(false)
  const navRef = useRef<HTMLElement>(null)

  const category = CATEGORIES[active]
  const numbered = QUESTIONS.filter((q) => q.categoryId === category.id)
  const answered = QUESTIONS.filter(isAnswered).length
  const remaining = QUESTIONS.length - answered
  const answeredIn = (index: number) => CATEGORIES[index].questions.filter(isAnswered).length
  const isLast = active === CATEGORIES.length - 1

  // En móvil las pestañas se desplazan de lado: mantener visible la activa.
  useEffect(() => {
    const nav = navRef.current
    const tab = nav?.querySelector<HTMLElement>('.category-nav.active')
    if (nav && tab && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: tab.offsetLeft - nav.clientWidth / 2 + tab.clientWidth / 2, behavior: 'smooth' })
    }
  }, [active])

  const goTo = (index: number) => {
    setActive(index)
    setFinished(false)
    document.getElementById('ballot')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const finish = () => {
    flushAllTexts()
    setFinished(true)
    document.getElementById('ballot')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <PosadaPage homeHref={`/v/${token}`}>
      <main className="ballot-layout" id="ballot">
        <aside className="ballot-sidebar">
          <p className="eyebrow">TU BOLETA, TUS SOSPECHOSOS</p>
          <h2>
            Que hablen
            <br />
            los votos.
          </h2>
          <p>Elige a quien más le queda en cada categoría. Los secretos se guardan hasta la posada.</p>
          <div className="sidebar-progress">
            <div>
              <strong>
                {answered}
                <span> / {QUESTIONS.length}</span>
              </strong>
              <span>respondidas</span>
            </div>
            <progress value={answered} max={QUESTIONS.length} />
          </div>
          <nav aria-label="Categorías de premios" ref={navRef}>
            {CATEGORIES.map((item, index) => (
              <Button
                key={item.id}
                variant="ghost"
                className={`category-nav ${active === index ? 'active' : ''}`}
                aria-current={active === index ? 'step' : undefined}
                onClick={() => goTo(index)}
              >
                <CategoryIcon icon={item.icon} />
                <span>{item.label}</span>
                <small>
                  {answeredIn(index)}/{item.questions.length}
                </small>
              </Button>
            ))}
          </nav>
          <div className="party-note">
            <Wine />
            <div>
              <strong>El premio viene con un trago.</strong>
              <p>
                De celebración o de castigo.
                <br />
                Eso lo decides tú. 🥂
              </p>
            </div>
          </div>
          <div className="privacy-note">
            <LockKeyhole size={15} />
            <span>
              Tus votos son privados.
              <br />
              Solo se revelarán los ganadores.
            </span>
          </div>
        </aside>

        <div className="ballot-main">
          {finished ? (
            <section className="success-panel">
              <div className="success-icon">
                <CheckCheck size={36} />
              </div>
              <p className="eyebrow">EL SECRETO ESTÁ A SALVO</p>
              <h2>¡Votos guardados, {ballot.voter.name}!</h2>
              <p>
                {remaining > 0 && `Te ${remaining === 1 ? 'falta 1' : `faltan ${remaining}`} por responder. `}
                {isOpen
                  ? 'Nos vemos el domingo para descubrir quién se lleva cada premio. Puedes editar tu boleta con este mismo link hasta el domingo.'
                  : CLOSED_MESSAGE}
              </p>
              <Button size="lg" onClick={() => goTo(0)}>
                {isOpen ? 'Editar mis votos' : 'Ver mi boleta'}
                <ArrowRight />
              </Button>
              <span className="success-stars">✦ ✧ ✦</span>
            </section>
          ) : (
            <>
              {!isOpen && (
                <div className="closed-banner" role="status">
                  <LockKeyhole size={18} />
                  <strong>{CLOSED_MESSAGE}</strong>
                </div>
              )}

              <section className="identity-section">
                <div className="identity-heading">
                  <span className="step-badge">01</span>
                  <div>
                    <p className="eyebrow">ANTES DE EMPEZAR</p>
                    <h2>Primero, ¿quién eres?</h2>
                  </div>
                  <span className="private-label">
                    <LockKeyhole size={13} />
                    Privado
                  </span>
                </div>
                <div className="voter-name">
                  <span>
                    Votas como <strong>{ballot.voter.name}</strong>
                  </span>
                  <Check size={18} />
                </div>
                <p className="identity-footnote">Un nombre, una boleta. Puedes editarla hasta el domingo.</p>
              </section>

              <section className="questions-section">
                <div className="section-heading">
                  <div className="section-icon">
                    <CategoryIcon icon={category.icon} />
                  </div>
                  <div>
                    <p className="eyebrow">
                      CATEGORÍA {String(active + 1).padStart(2, '0')} DE {String(CATEGORIES.length).padStart(2, '0')}
                    </p>
                    <h2>{category.title}</h2>
                    <p>{category.subtitle}</p>
                  </div>
                  <span className="group-count">
                    {answeredIn(active)}/{category.questions.length}
                  </span>
                </div>

                {numbered.some((q) => q.type === 'text') && (
                  <p className="anon-note">
                    <LockKeyhole size={14} />
                    Respuestas anónimas: en la posada se leen sin tu nombre.
                  </p>
                )}

                <div className="question-list">
                  {numbered.map((question) =>
                    question.type === 'vote' ? (
                      <VoteQuestion
                        key={question.id}
                        question={question}
                        participants={ballot.participants}
                        selected={votes[question.id]}
                        disabled={!isOpen}
                        onVote={vote}
                      />
                    ) : (
                      <TextQuestion
                        key={question.id}
                        question={question}
                        value={texts[question.id] ?? ''}
                        status={textStatus[question.id] ?? 'idle'}
                        disabled={!isOpen}
                        onChange={editText}
                        onBlur={flushText}
                        onRetry={retryText}
                      />
                    ),
                  )}
                </div>
              </section>

              <div className="form-actions">
                <span>
                  {remaining === 0
                    ? '¡Todo respondido!'
                    : `${remaining} ${remaining === 1 ? 'categoría' : 'categorías'} por responder`}
                </span>
                <div className="flex gap-2">
                  {active > 0 && (
                    <Button variant="outline" size="icon" onClick={() => goTo(active - 1)} aria-label="Categoría anterior">
                      <ArrowLeft />
                    </Button>
                  )}
                  {isLast ? (
                    <Button size="lg" onClick={finish}>
                      <Send />
                      Terminar mi boleta
                    </Button>
                  ) : (
                    <Button size="lg" onClick={() => goTo(active + 1)}>
                      Siguiente categoría
                      <ArrowRight />
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </PosadaPage>
  )
}
