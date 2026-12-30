import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Trophy, X } from 'lucide-react'
import { Page, PageHeader } from '../../app/AppShell'
import { Button, Card, cn } from '../../components/ui'
import { ROUND_SIZE, roundFor } from '../../data/quiz'
import { useAppStore } from '../../store/useAppStore'
import { isoDay } from '../../lib/entryForm'
import { todayIso } from '../../lib/format'

/** Fünf Fragen am Tag. Keine Serien, keine Erinnerungen: Wer einen Tag auslässt, verliert nichts. */
export default function QuizScreen() {
  const quiz = useAppStore((s) => s.quiz)
  const answerQuiz = useAppStore((s) => s.answerQuiz)
  // Beim Öffnen festgehalten – sonst wechselten um Mitternacht mitten in der Runde die Fragen
  const [today] = useState(() => isoDay(todayIso()))
  const [round] = useState(() => roundFor(new Date()))
  const answers = quiz.day === today ? quiz.answers : []
  const [step, setStep] = useState(answers.length)

  const question = round[step]
  const given = answers[step]
  const right = answers.filter((a, i) => a === round[i].correct).length

  return (
    <Page>
      <PageHeader title="Auto-Quiz" subtitle="Fünf Fragen am Tag" backTo="/" />
      <div className="anim-fade-up space-y-5">
        {question ? (
          <>
            <div>
              <p className="tnum mb-2 text-[12.5px] text-ink-muted">Frage {step + 1} von {ROUND_SIZE}</p>
              <div className="flex gap-1.5" aria-hidden>
                {round.map((q, i) => (
                  <span
                    key={q.id}
                    className={cn(
                      'h-1.5 flex-1 rounded-full',
                      answers[i] == null ? 'bg-white/10' : answers[i] === q.correct ? 'bg-ok' : 'bg-danger',
                    )}
                  />
                ))}
              </div>
            </div>
            <h2 className="text-[20px] leading-snug font-bold">{question.question}</h2>
            <div className="space-y-2.5">
              {question.answers.map((answer, i) => {
                const isRight = given != null && i === question.correct
                const isWrong = given === i && i !== question.correct
                return (
                  <button
                    key={answer}
                    type="button"
                    disabled={given != null}
                    onClick={() => answerQuiz(today, i, i === question.correct)}
                    className={cn(
                      'flex min-h-14 w-full items-center gap-3 rounded-[16px] border px-4 py-3 text-left text-[15px] font-medium transition',
                      isRight
                        ? 'border-ok/50 bg-ok/15'
                        : isWrong
                          ? 'border-danger/50 bg-danger/15'
                          : 'border-white/12 bg-white/5',
                    )}
                  >
                    <span className="flex-1">{answer}</span>
                    {isRight && <Check size={19} className="shrink-0 text-ok" aria-label="richtig" />}
                    {isWrong && <X size={19} className="shrink-0 text-danger" aria-label="falsch" />}
                  </button>
                )
              })}
            </div>
            {given != null && (
              <div role="status" className="space-y-4">
                <Card>
                  <p className={cn('text-[14px] font-semibold', given === question.correct ? 'text-ok' : 'text-danger')}>
                    {given === question.correct ? 'Richtig!' : 'Leider falsch.'}
                  </p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-muted">{question.why}</p>
                </Card>
                <Button full size="lg" onClick={() => setStep((s) => s + 1)}>
                  {step + 1 < ROUND_SIZE ? 'Nächste Frage' : 'Ergebnis ansehen'}
                </Button>
              </div>
            )}
          </>
        ) : (
          <Card className="py-8 text-center">
            <span className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-brand-violet/18 text-brand-violet">
              <Trophy size={30} />
            </span>
            <p className="tnum text-[24px] font-bold">{right} von {ROUND_SIZE} richtig</p>
            <p className="mt-2 text-[13.5px] text-ink-muted">Morgen warten neue Fragen.</p>
            <p className="tnum mt-1 text-[12.5px] text-ink-faint">
              Insgesamt {quiz.right} von {quiz.played} richtig
            </p>
            <Link to="/" className="mt-5 inline-block py-2 text-[14px] font-medium text-brand-blue">
              Zur Startseite
            </Link>
          </Card>
        )}
      </div>
    </Page>
  )
}
