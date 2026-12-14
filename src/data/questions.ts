// Fuente única de las preguntas. El `id` es lo que se guarda en la base de datos:
// no lo cambies una vez que haya votos. La tabla `questions` de la migración
// debe tener exactamente estos ids y tipos (lo verifica `npm run test:db`).

export type QuestionType = 'vote' | 'text'

export interface Question {
  id: string
  type: QuestionType
  text: string
  /** Aclaración opcional que se muestra debajo de la pregunta. */
  hint?: string
}

export type CategoryIcon = 'sparkles' | 'calendar' | 'trophy' | 'mask' | 'mic'

export interface Category {
  id: string
  /** Texto corto para las pestañas de progreso. */
  label: string
  title: string
  subtitle: string
  icon: CategoryIcon
  questions: Question[]
}

export interface NumberedQuestion extends Question {
  /** Posición global, empezando en 1. */
  number: number
  categoryId: string
}

export const TEXT_MAX_LENGTH = 500

const vote = (id: string, text: string): Question => ({ id, type: 'vote', text })
const open = (id: string, text: string, hint?: string): Question => ({ id, type: 'text', text, hint })

export const CATEGORIES: Category[] = [
  {
    id: 'mas-probable',
    label: 'Más probable',
    title: '¿Quién es más probable que…?',
    subtitle: 'El futuro es incierto. Tus amigos, no tanto.',
    icon: 'sparkles',
    questions: [
      vote('boda-tarde', '…llegue tarde a su propia boda'),
      vote('dormido-antes-12', '…se quede dormido en la posada antes de las 12'),
      vote('apocalipsis-zombie', '…sobreviva a un apocalipsis zombie'),
      vote('dulces-pinata', '…se lleve los dulces de la piñata a su casa'),
      vote('viral-tiktok', '…se haga viral en TikTok'),
      vote('mensaje-ex-navidad', '…le mande mensaje a su ex esta Navidad'),
      vote('pierde-celular', '…pierda el celular en una fiesta'),
      vote('contacto-15-anos', '…esté en contacto con todos los del grupo en 15 años'),
      vote('ya-me-voy', '…diga «ya me voy» y siga ahí tres horas después'),
    ],
  },
  {
    id: 'este-ano',
    label: 'Este año',
    title: '¿Quién fue la persona que…?',
    subtitle: 'Lo que pasó en 2026 se queda en 2026. O no.',
    icon: 'calendar',
    questions: [
      vote('deja-en-visto', '…dejó en visto al grupo más veces'),
      vote('amor-intenso', '…tuvo la historia de amor más intensa'),
    ],
  },
  {
    id: 'el-mas',
    label: 'El más…',
    title: 'El más…',
    subtitle: 'Superlativos sin piedad, pero con mucho cariño.',
    icon: 'trophy',
    questions: [
      vote('mejores-outfits', 'Mejores outfits'),
      vote('mas-alcoholico', 'El más alcohólico'),
      vote('mas-nye', 'El más NyE (Naco y Estúpido)'),
      vote('mas-fresa', 'El más fresa'),
      vote('tweet-acaba-con-nosotros', 'El que con un tweet acaba con nosotros'),
      vote('mejores-nalgas', 'Mejores nalgas'),
      vote('mas-lgbt', 'El más LGBT'),
      vote('mas-punito', 'El más puñito'),
      vote('combo-3-qin', 'El que se chingaría un combo 3 del Qin sin pedos'),
      vote('mas-jariosos', 'Los más jariosos'),
      vote('peor-educacion-sexual', 'Los de peor educación sexual'),
      vote('mas-codo', 'El más codo'),
      vote('mas-imprudente', 'El más imprudente'),
      vote('mas-huevon', 'El más huevón'),
      vote('mas-puntual', 'El más puntual'),
      vote('sombrero-de-granjero', 'La más sombrero de granjero'),
      vote('mas-papalote', 'El más papalote (gasta como si fuera Luis Miguel)'),
      vote('mas-cuerneado', 'El más cuerneado'),
      vote('pelon-antes', 'El que se va a quedar pelón antes'),
    ],
  },
  {
    id: 'secretos-oscuros',
    label: 'Secretos',
    title: 'Secretos oscuros',
    subtitle: 'Lo que se vota en la posada, se queda en la posada.',
    icon: 'mask',
    questions: [
      vote('capturas-del-grupo', '…tiene capturas guardadas de este grupo por si algún día las necesita'),
      vote('grupo-paralelo', '…tiene un grupo de WhatsApp paralelo sin la mitad de nosotros'),
      vote('cuenta-alterna', '…tiene una cuenta alterna para stalkear a sus exes'),
      vote('revisa-celular', '…le ha revisado el celular a su pareja'),
      vote('chat-equivocado', '…mandó un mensaje al chat equivocado y nunca lo admitió'),
      vote('excusa-falsa', '…ha inventado una excusa falsa para no llegar a una peda del grupo'),
      vote('fuente-chismes', '…es la fuente original de todos los chismes del grupo'),
      vote('regresaria-con-ex', '…regresaría con su ex aunque todo el grupo se lo prohíba'),
    ],
  },
  {
    id: 'microfono-abierto',
    label: 'Micrófono',
    title: 'Micrófono abierto',
    subtitle: 'Aquí no se vota a nadie. Se confiesa.',
    icon: 'mic',
    questions: [
      open('mejor-anecdota', 'La mejor anécdota del grupo este año'),
      open(
        'secreto-anonimo',
        'Un secreto tuyo que nadie del grupo sabe',
        'Se lee en anónimo en la posada y todos adivinan de quién es.',
      ),
      open('prediccion-2027', 'Tu predicción para el grupo en 2027'),
    ],
  },
]

export const QUESTIONS: NumberedQuestion[] = CATEGORIES.flatMap((category) =>
  category.questions.map((question) => ({ ...question, categoryId: category.id, number: 0 })),
).map((question, index) => ({ ...question, number: index + 1 }))

export const VOTE_QUESTIONS = QUESTIONS.filter((q) => q.type === 'vote')
export const TEXT_QUESTIONS = QUESTIONS.filter((q) => q.type === 'text')

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]))
