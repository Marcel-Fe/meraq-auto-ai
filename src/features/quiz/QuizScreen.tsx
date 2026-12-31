import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Check, X } from 'lucide-react'
import { Page, PageHeader } from '../../app/AppShell'
import { Symbol3D, type SymbolName } from '../../components/Symbol'
import { Button, SectionTitle, cn } from '../../components/ui'
import { ROUND_SIZE, roundFor } from '../../data/quiz'
import { useAppStore } from '../../store/useAppStore'
import { isoDay } from '../../lib/entryForm'
import { todayIso } from '../../lib/format'

const VERDICT = [
  'Heute war nicht Dein Tag',
  'Ein Anfang ist gemacht',
  'Da geht noch was',
  'Gut gefahren',
  'Fast perfekt',
  'Volle Punktzahl!',
]

/** Fünf Fragen am Tag. Keine Serien, keine Erinnerungen: Wer einen Tag auslässt, verliert nichts. */
export default function QuizScreen() {
  const quiz = useAppStore((s) => s.quiz)
  const answerQuiz = useAppStore((s) => s.answerQuiz)
  // Beim Öffnen festgehalten – sonst wechselten um Mitternacht mitten in der Runde die Fragen
  const [today] = useState(() => isoDay(todayIso()))
  const [round] = useState(() => roundFor(new Date()))
  const answers = quiz.day === today ? quiz.answers : []
  const [step, setStep] = useState(answers.length)
  const next = useRef<HTMLDivElement>(null)

  const question = round[step]
  const given = answers[step]
  const hit = given != null && given === question?.correct
  const right = answers.filter((a, i) => a === round[i].correct).length

  // Auf kleinen Handys läge die Erklärung sonst unter der Leiste
  useEffect(() => {
    if (given != null) next.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [given])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])

  return (
    <Page>
      <PageHeader title="Auto-Quiz" subtitle="Fünf Fragen am Tag" backTo="/" />
      {question ? (
        <div key={question.id} className="anim-fade-up space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-1 gap-1.5" aria-hidden>
              {round.map((q, i) => (
                <span
                  key={q.id}
                  className={cn(
                    'h-2 flex-1 rounded-full transition',
                    answers[i] != null
                      ? answers[i] === q.correct
                        ? 'bg-ok shadow-[0_0_12px_rgba(34,197,94,.7)]'
                        : 'bg-danger'
                      : i === step
                        ? 'brand-gradient'
                        : 'bg-white/12',
                  )}
                />
              ))}
            </div>
            <p className="tnum shrink-0 text-[12.5px] font-medium text-ink-muted">
              Frage {step + 1} von {ROUND_SIZE}
            </p>
          </div>

          <div className="glow-aura relative overflow-hidden rounded-[26px] px-5 pt-3 pb-5 text-center">
            <Stage symbol={question.symbol} size={124} sparks={hit} />
            <h2 className="relative mt-1 text-[20px] leading-snug font-bold text-balance">{question.question}</h2>
          </div>

          <div className="space-y-2.5">
            {question.answers.map((answer, i) => {
              const isRight = given != null && i === question.correct
              const isWrong = given === i && i !== question.correct
              return (
                <button
                  key={answer}
                  data-answer={i}
                  type="button"
                  disabled={given != null}
                  onClick={() => answerQuiz(today, i, i === question.correct)}
                  className={cn(
                    'flex min-h-[58px] w-full items-center gap-3.5 rounded-[18px] px-3 py-2.5 text-left text-[15px] font-semibold transition active:scale-[.98]',
                    isRight
                      ? 'glow-ok anim-pop'
                      : isWrong
                        ? 'glow-danger anim-shake'
                        : cn('glass', given != null && 'opacity-55'),
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-[12px] text-[14px] font-bold',
                      isRight ? 'bg-ok text-bg' : isWrong ? 'bg-danger text-white' : 'icon-well text-brand-teal',
                    )}
                  >
                    {isRight ? <Check size={20} strokeWidth={3} /> : isWrong ? <X size={20} strokeWidth={3} /> : 'ABC'[i]}
                  </span>
                  <span className="flex-1">{answer}</span>
                  {(isRight || isWrong) && <span className="sr-only">{isRight ? 'richtig' : 'falsch'}</span>}
                </button>
              )
            })}
          </div>

          {given != null && (
            <div ref={next} role="status" className="anim-fade-up scroll-mb-28 space-y-3.5">
              <div className={cn('flex items-start gap-3.5 rounded-[20px] p-4', hit ? 'glow-ok' : 'glow-blue')}>
                <Symbol3D name={hit ? 'medaille' : 'strom'} size={46} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15.5px] font-bold">{hit ? 'Richtig!' : 'Leider falsch.'}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed">{question.why}</p>
                </div>
              </div>
              <Button full size="lg" onClick={() => setStep((s) => s + 1)}>
                {step + 1 < ROUND_SIZE ? 'Nächste Frage' : 'Ergebnis ansehen'}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="anim-fade-up space-y-5">
          <div className="glow-aura relative overflow-hidden rounded-[26px] px-5 pt-4 pb-6 text-center">
            <Stage symbol={right >= 3 ? 'pokal' : 'medaille'} size={164} sparks={right >= 3} />
            <p className="relative text-[15px] font-semibold text-brand-teal">{VERDICT[right]}</p>
            <p className="tnum relative mt-1 text-[30px] leading-tight font-bold">
              {right} von {ROUND_SIZE} richtig
            </p>
            <p className="relative mt-2 text-[13.5px] text-ink-muted">Morgen warten neue Fragen.</p>
          </div>

          <section>
            <SectionTitle title="Deine Runde" />
            <ul className="glass divide-y divide-white/8 rounded-[20px]">
              {round.map((q, i) => (
                <li key={q.id} className="flex items-center gap-3 px-3.5 py-3">
                  <Symbol3D name={q.symbol} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] leading-snug text-ink-muted">{q.question}</span>
                    <span className="mt-0.5 block text-[14px] leading-snug font-semibold">{q.answers[q.correct]}</span>
                  </span>
                  {answers[i] === q.correct ? (
                    <Check size={20} className="shrink-0 text-ok" aria-label="richtig beantwortet" />
                  ) : (
                    <X size={20} className="shrink-0 text-danger" aria-label="falsch beantwortet" />
                  )}
                </li>
              ))}
            </ul>
          </section>

          <div className="glow-teal rounded-[20px] p-4">
            <p className="flex justify-between gap-3 text-[14px] font-semibold">
              Dein Autowissen
              <span className="tnum font-normal text-ink-muted">
                Insgesamt {quiz.right} von {quiz.played} richtig
              </span>
            </p>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/12">
              <div className="brand-gradient h-full rounded-full" style={{ width: `${(quiz.right / Math.max(1, quiz.played)) * 100}%` }} />
            </div>
          </div>

          <Link to="/" className="glass flex h-12 items-center justify-center rounded-2xl text-[15px] font-semibold active:scale-[.98]">
            Zur Startseite
          </Link>
        </div>
      )}
    </Page>
  )
}

const SPARK_COLORS = ['bg-brand-teal', 'bg-brand-blue', 'bg-brand-violet', 'bg-warn']

/** Bühne mit Lichtkreisen. Die Funken kommen nur, wenn es etwas zu feiern gibt */
function Stage({ symbol, size, sparks }: { symbol: SymbolName; size: number; sparks: boolean }) {
  return (
    <div className="relative mx-auto grid place-items-center" style={{ height: size + 22 }}>
      <span aria-hidden className="symbol-glow absolute h-[300px] w-[300px] rounded-full" />
      <span aria-hidden className="absolute rounded-full border border-brand-teal/25" style={{ width: size * 1.35, height: size * 1.35 }} />
      <span aria-hidden className="absolute rounded-full border border-brand-violet/20" style={{ width: size * 1.8, height: size * 1.8 }} />
      <Symbol3D name={symbol} size={size} className="anim-float relative" />
      {sparks &&
        Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn('anim-spark absolute h-2.5 w-1.5 rounded-full', SPARK_COLORS[i % 4])}
            style={{ '--a': `${i * 20}deg`, '--d': `${-105 - (i % 3) * 26}px` } as CSSProperties}
          />
        ))}
    </div>
  )
}
