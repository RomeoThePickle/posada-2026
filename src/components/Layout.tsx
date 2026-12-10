import { CalendarDays, Heart, Mic, Settings, Sparkles, Trophy, VenetianMask, Wine } from 'lucide-react'
import type { LucideProps } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import heroArt from '@/assets/fiesta-posada.webp'
import { PARTICIPANT_NAMES } from '@/data/participants'
import { QUESTIONS, type CategoryIcon as CategoryIconName } from '@/data/questions'

const CATEGORY_ICONS = {
  sparkles: Sparkles,
  calendar: CalendarDays,
  trophy: Trophy,
  mask: VenetianMask,
  mic: Mic,
} satisfies Record<CategoryIconName, unknown>

export function CategoryIcon({ icon, ...props }: { icon: CategoryIconName } & LucideProps) {
  const Icon = CATEGORY_ICONS[icon]
  return <Icon {...props} />
}

export function SiteHeader({ homeHref = '/' }: { homeHref?: string }) {
  return (
    <header className="site-header">
      <Link to={homeHref} className="brand-small">
        <span className="brand-icon">
          <Sparkles size={20} />
        </span>
        EXCESO DE ENTUSIASMO
      </Link>
      <div className="header-right">
        <span className="header-edition">LA POSADA · 2026</span>
        <Link
          to="/admin"
          className="inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-accent hover:text-accent-foreground"
          title="Panel del organizador"
          aria-label="Panel del organizador"
        >
          <Settings size={19} />
        </Link>
      </div>
    </header>
  )
}

export function FiestaHero() {
  return (
    <section className="fiesta-hero">
      <img className="fiesta-art" src={heroArt} alt="Papel picado multicolor y una piñata de estrella para la posada" />
      <div className="hero-content">
        <div className="date-tag">
          <CalendarDays size={14} /> DOMINGO 13 DE DICIEMBRE
        </div>
        <p className="hero-eyebrow">LOS PREMIOS MÁS ESPERADOS DEL GRUPO</p>
        <h1>
          Exceso de
          <br />
          Entusiasmo
          <span className="hero-year">
            2026<span>✦</span>
          </span>
        </h1>
        <p className="hero-description">
          Grandes amigos. Dudosos méritos.
          <br />
          Una noche para premiarlos a todos.
        </p>
        <div className="hero-bottom">
          <span>
            <Trophy size={17} />
            {QUESTIONS.length} categorías
          </span>
          <span>
            <Heart size={17} />
            {PARTICIPANT_NAMES.length} amigos
          </span>
          <span>
            <Wine size={17} />
            Cero impunidad
          </span>
        </div>
      </div>
      <div className="hero-stamp">
        <span>EDICIÓN</span>
        <strong>POSADA</strong>
        <span>ENTUSIASMO DE SOBRA</span>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <span>Hecho para el grupo, con exceso de entusiasmo.</span>
      <span>
        POSADA 2026 <Sparkles size={14} />
      </span>
    </footer>
  )
}

/** Header + hero + contenido + footer, como la página original. */
export function PosadaPage({ homeHref, children }: { homeHref?: string; children: ReactNode }) {
  return (
    <div className="posada-app">
      <SiteHeader homeHref={homeHref} />
      <FiestaHero />
      {children}
      <SiteFooter />
    </div>
  )
}

/** Panel centrado con el estilo del "success-panel" original. */
export function NoticePanel({
  icon,
  eyebrow,
  title,
  children,
}: {
  icon: ReactNode
  eyebrow: string
  title: string
  children?: ReactNode
}) {
  return (
    <main className="notice-layout">
      <section className="success-panel notice-panel">
        <div className="success-icon notice-icon">{icon}</div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {children}
        <span className="success-stars">✦ ✧ ✦</span>
      </section>
    </main>
  )
}
