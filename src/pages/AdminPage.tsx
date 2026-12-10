import { CheckCheck, Copy, EyeOff, LogOut, MessageCircle, RefreshCw, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { AdminGate, AdminTopBar } from '@/components/AdminGate'
import { Button, buttonVariants } from '@/components/ui/button'
import { TEXT_QUESTIONS, VOTE_QUESTIONS } from '@/data/questions'
import { fetchLinks, fetchResults, setAnswerHidden, UnauthorizedError, type VoterLink } from '@/lib/admin'
import type { TextAnswer } from '@/lib/results'
import { getParticipation } from '@/lib/supabase'
import { cn } from '@/lib/utils'

export default function AdminPage() {
  return <AdminGate>{(password, logout) => <AdminDashboard password={password} logout={logout} />}</AdminGate>
}

const ballotUrl = (token: string) => `${window.location.origin}/v/${token}`

const whatsappUrl = (name: string, token: string) =>
  `https://wa.me/?text=${encodeURIComponent(
    `¡${name}! Esta es tu boleta para los premios Exceso de Entusiasmo 2026 🥂✦\n` +
      `Es personal, no la compartas: ${ballotUrl(token)}\n` +
      'Puedes editarla hasta el domingo.',
  )}`

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.setAttribute('readonly', '')
    field.style.position = 'fixed'
    field.style.opacity = '0'
    document.body.appendChild(field)
    field.select()
    document.execCommand('copy')
    field.remove()
  }
}

function AdminDashboard({ password, logout }: { password: string; logout: () => void }) {
  const navigate = useNavigate()
  const [links, setLinks] = useState<VoterLink[]>([])
  const [answered, setAnswered] = useState<Map<string, number> | null>(null)
  const [answers, setAnswers] = useState<Record<string, TextAnswer[]> | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const [linksResult, participationResult, results] = await Promise.allSettled([
      fetchLinks(password),
      getParticipation(),
      fetchResults(password),
    ])
    setLoading(false)

    for (const result of [linksResult, results]) {
      if (result.status === 'rejected' && result.reason instanceof UnauthorizedError) return logout()
    }
    if (linksResult.status === 'fulfilled') setLinks(linksResult.value.links)
    if (participationResult.status === 'fulfilled') {
      setAnswered(new Map(participationResult.value.map((row) => [row.name, row.answered])))
    }
    if (results.status === 'fulfilled') {
      // Solo se usan las respuestas abiertas: el panel no muestra ganadores.
      const byQuestion: Record<string, TextAnswer[]> = {}
      for (const question of results.value.questions) {
        if (question.type === 'text') byQuestion[question.id] = question.answers
      }
      setAnswers(byQuestion)
    }
    if ([linksResult, participationResult, results].some((result) => result.status === 'rejected')) {
      toast.error('No se pudo cargar todo. Dale a «Actualizar».')
    }
  }, [password, logout])

  useEffect(() => {
    void load()
  }, [load])

  const toggleHidden = async (questionId: string, answer: TextAnswer) => {
    const hidden = !answer.hidden
    const apply = (value: boolean) =>
      setAnswers((prev) =>
        prev
          ? { ...prev, [questionId]: prev[questionId].map((a) => (a.id === answer.id ? { ...a, hidden: value } : a)) }
          : prev,
      )
    apply(hidden)
    try {
      await setAnswerHidden(password, answer.id, hidden)
    } catch (error) {
      apply(!hidden)
      if (error instanceof UnauthorizedError) return logout()
      toast.error('No se pudo cambiar. Intenta de nuevo.')
    }
  }

  const totalVotes = VOTE_QUESTIONS.length
  const progressOf = (name: string) => answered?.get(name) ?? 0
  const done = links.filter((link) => progressOf(link.name) >= totalVotes)
  const pending = links.filter((link) => progressOf(link.name) < totalVotes)

  return (
    <div className="admin-page">
      <AdminTopBar>
        <Button variant="ghost" size="sm" onClick={logout}>
          <LogOut />
          Salir
        </Button>
      </AdminTopBar>

      <main className="admin-results">
        <div className="results-heading">
          <div>
            <p className="eyebrow">LOS PREMIOS DE LA POSADA</p>
            <h1>Panel del organizador</h1>
            <p>
              {answered ? `${done.length} de ${links.length} ya terminaron su boleta.` : 'Cargando participación…'}
            </p>
          </div>
          <div className="admin-actions">
            <Button variant="outline" size="lg" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={loading ? 'animate-spin' : ''} />
              Actualizar
            </Button>
            <Button size="lg" onClick={() => navigate('/revelacion')}>
              <Trophy />
              Entrar al modo revelación
            </Button>
          </div>
        </div>

        <section className="admin-section">
          <div className="admin-section-heading">
            <h2>Participación</h2>
            <p>Cuenta solo las {totalVotes} preguntas de voto. Las abiertas no cuentan para no delatar a nadie.</p>
          </div>
          <div className="participation-columns">
            <div>
              <p className="eyebrow">YA TERMINARON · {done.length}</p>
              <div className="name-chips">
                {done.map((link) => (
                  <span key={link.name} className="name-chip done">
                    <CheckCheck size={13} />
                    {link.name}
                  </span>
                ))}
                {answered && done.length === 0 && <span className="muted-line">Nadie todavía.</span>}
              </div>
            </div>
            <div>
              <p className="eyebrow">LES FALTA · {pending.length}</p>
              <div className="name-chips">
                {pending.map((link) => (
                  <span key={link.name} className="name-chip">
                    {link.name} <small>{progressOf(link.name)}/{totalVotes}</small>
                  </span>
                ))}
                {answered && pending.length === 0 && <span className="muted-line">¡Todos votaron! 🥂</span>}
              </div>
            </div>
          </div>
        </section>

        <section className="admin-section">
          <div className="admin-section-heading">
            <h2>Links de votación</h2>
            <p>Cada link es personal: quien lo tenga vota como esa persona. Mándalo por privado.</p>
          </div>
          <div className="result-grid">
            {links.map((link) => {
              const count = progressOf(link.name)
              const finished = count >= totalVotes
              return (
                <article key={link.name} className="result-item link-card">
                  <div className="link-card-top">
                    <h3>{link.name}</h3>
                    <span className={cn('status-pill', finished && 'done')}>
                      {finished ? (
                        <>
                          <CheckCheck size={12} /> Terminó
                        </>
                      ) : (
                        `${count}/${totalVotes}`
                      )}
                    </span>
                  </div>
                  <progress value={count} max={totalVotes} />
                  <code className="link-url">{ballotUrl(link.token)}</code>
                  <div className="link-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void copyText(ballotUrl(link.token)).then(() => toast.success(`Link de ${link.name} copiado`))
                      }
                    >
                      <Copy />
                      Copiar
                    </Button>
                    <a
                      className={cn(buttonVariants({ size: 'sm' }), 'whatsapp-button')}
                      href={whatsappUrl(link.name, link.token)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle />
                      WhatsApp
                    </a>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="admin-section">
          <div className="admin-section-heading">
            <h2>Moderar respuestas abiertas</h2>
            <p>
              Vista previa, sin autor y en orden aleatorio. Aquí no se proyecta nada: lo que dejes visible aparece
              en /revelacion; lo oculto se salta.
            </p>
          </div>
          {TEXT_QUESTIONS.map((question) => {
            const list = answers?.[question.id] ?? []
            const visible = list.filter((answer) => !answer.hidden).length
            return (
              <div key={question.id} className="moderation-group">
                <h3>
                  {question.text}
                  <small>
                    {visible} de {list.length} visibles
                  </small>
                </h3>
                {list.length === 0 ? (
                  <p className="empty-results">{answers ? 'Todavía nadie ha escrito aquí.' : 'Cargando…'}</p>
                ) : (
                  <ul className="moderation-list">
                    {list.map((answer) => (
                      <li key={answer.id} className={cn('moderation-item', answer.hidden && 'is-hidden')}>
                        <p>{answer.body}</p>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={answer.hidden}
                          className="hide-switch"
                          onClick={() => void toggleHidden(question.id, answer)}
                        >
                          <span className="switch-track">
                            <span className="switch-thumb" />
                          </span>
                          <EyeOff size={14} />
                          {answer.hidden ? 'Oculta' : 'Ocultar'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </section>
      </main>
    </div>
  )
}
