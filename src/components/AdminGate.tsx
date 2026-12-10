import { ArrowRight, LockKeyhole, Trophy, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { ApiError, fetchLinks, forgetPassword, loadPassword, savePassword, UnauthorizedError } from '@/lib/admin'

export function AdminTopBar({ label = 'ORGANIZADOR', children }: { label?: string; children?: ReactNode }) {
  return (
    <div className="admin-top">
      <span className="brand-small">
        <Trophy size={20} /> EXCESO DE ENTUSIASMO <span> / {label}</span>
      </span>
      <div className="flex items-center gap-1">
        {children}
        <Link
          to="/"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-accent-foreground"
          aria-label="Cerrar panel"
        >
          <X size={18} />
        </Link>
      </div>
    </div>
  )
}

function loginError(err: unknown) {
  if (err instanceof UnauthorizedError) return 'Esa no es la contraseña.'
  // 503 solo sale después de validar la contraseña: lo que falta es Supabase.
  if (err instanceof ApiError && err.status === 503) {
    return `La contraseña es correcta, pero no se pudo abrir el panel. ${err.message}`
  }
  if (err instanceof ApiError) return err.message
  return 'No pudimos entrar. Intenta de nuevo.'
}

/**
 * Pide ADMIN_PASSWORD una vez por pestaña (sessionStorage) y la valida contra
 * /api/links antes de mostrar el contenido.
 */
export function AdminGate({
  label,
  children,
}: {
  label?: string
  children: (password: string, logout: () => void) => ReactNode
}) {
  const [password, setPassword] = useState(loadPassword)
  const [verified, setVerified] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const logout = useCallback(() => {
    forgetPassword()
    setPassword('')
    setVerified(false)
  }, [])

  const verify = useCallback(async (candidate: string) => {
    setBusy(true)
    setError('')
    try {
      await fetchLinks(candidate)
      savePassword(candidate)
      setPassword(candidate)
      setVerified(true)
    } catch (err) {
      forgetPassword()
      setPassword('')
      setError(loginError(err))
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const stored = loadPassword()
    if (stored) void verify(stored)
  }, [verify])

  if (password && verified) return <>{children(password, logout)}</>

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (draft) void verify(draft)
  }

  return (
    <div className="admin-page">
      <AdminTopBar label={label} />
      <form className="admin-login" onSubmit={onSubmit}>
        <div className="section-icon">
          <LockKeyhole />
        </div>
        <p className="eyebrow">SOLO PARA EL ORGANIZADOR</p>
        <h1>Los secretos están aquí.</h1>
        <p className="text-muted-foreground">Entra para consultar los votos y preparar la gran revelación.</p>
        <label htmlFor="admin-password">Contraseña</label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          maxLength={256}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          required
          autoFocus
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button size="lg" type="submit" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar al panel'}
          <ArrowRight />
        </Button>
      </form>
    </div>
  )
}
