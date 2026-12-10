import { Check, LoaderCircle, TriangleAlert } from 'lucide-react'
import { memo, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { TEXT_MAX_LENGTH, type NumberedQuestion } from '@/data/questions'
import type { SaveStatus } from '@/hooks/useBallot'
import type { Participant } from '@/lib/supabase'

const pad = (n: number) => String(n).padStart(2, '0')

function QuestionLegend({ question, answered, extra }: { question: NumberedQuestion; answered: boolean; extra?: ReactNode }) {
  return (
    <legend>
      <span className="question-number">{pad(question.number)}</span>
      <span>{question.text}</span>
      {answered ? <Check size={17} className="question-check" /> : extra}
    </legend>
  )
}

export const VoteQuestion = memo(function VoteQuestion({
  question,
  participants,
  selected,
  disabled,
  onVote,
}: {
  question: NumberedQuestion
  participants: Participant[]
  selected: number | undefined
  disabled: boolean
  onVote: (questionId: string, nomineeId: number) => void
}) {
  return (
    <fieldset className={`question-item ${selected !== undefined ? 'answered' : ''}`}>
      <QuestionLegend question={question} answered={selected !== undefined} />
      <div className="friend-options" role="radiogroup" aria-label={question.text}>
        {participants.map((person) => {
          const isSelected = selected === person.id
          return (
            <Button
              key={person.id}
              variant="outline"
              role="radio"
              aria-checked={isSelected}
              className={`friend-option ${isSelected ? 'selected' : ''}`}
              onClick={() => {
                if (!isSelected) onVote(question.id, person.id)
              }}
              disabled={disabled}
            >
              <span className="radio-dot">{isSelected && <Check size={10} />}</span>
              {person.name}
            </Button>
          )
        })}
      </div>
    </fieldset>
  )
})

function SaveIndicator({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'saving' || status === 'pending') {
    return (
      <span className="save-status" aria-live="polite">
        <LoaderCircle size={13} className={status === 'saving' ? 'animate-spin' : ''} />
        {status === 'saving' ? 'Guardando…' : 'Escribiendo…'}
      </span>
    )
  }
  if (status === 'saved') {
    return (
      <span className="save-status saved" aria-live="polite">
        <Check size={13} />
        Guardado
      </span>
    )
  }
  if (status === 'error') {
    return (
      <button type="button" className="save-status failed" onClick={onRetry}>
        <TriangleAlert size={13} />
        No se guardó · reintentar
      </button>
    )
  }
  return <span className="save-status" />
}

export const TextQuestion = memo(function TextQuestion({
  question,
  value,
  status,
  disabled,
  onChange,
  onBlur,
  onRetry,
}: {
  question: NumberedQuestion
  value: string
  status: SaveStatus
  disabled: boolean
  onChange: (questionId: string, value: string) => void
  onBlur: (questionId: string) => void
  onRetry: (questionId: string) => void
}) {
  const answered = value.trim() !== ''
  const fieldId = `answer-${question.id}`
  return (
    <fieldset className={`question-item text-question ${answered ? 'answered' : ''}`}>
      <QuestionLegend question={question} answered={answered} extra={<span className="optional-tag">Opcional</span>} />
      {question.hint && <p className="question-hint">{question.hint}</p>}
      <textarea
        id={fieldId}
        className="answer-input"
        value={value}
        rows={4}
        maxLength={TEXT_MAX_LENGTH}
        placeholder={disabled ? 'Sin respuesta.' : 'Escribe aquí… (opcional)'}
        readOnly={disabled}
        aria-label={question.text}
        onChange={(event) => onChange(question.id, event.target.value)}
        onBlur={() => onBlur(question.id)}
      />
      <div className="answer-meta">
        <SaveIndicator status={status} onRetry={() => onRetry(question.id)} />
        <span className={`char-count ${value.length >= TEXT_MAX_LENGTH - 20 ? 'near-limit' : ''}`}>
          {value.length} / {TEXT_MAX_LENGTH}
        </span>
      </div>
    </fieldset>
  )
})
