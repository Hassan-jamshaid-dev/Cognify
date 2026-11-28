import type { Feedback, FeedbackItem } from '@/types/api'

function Items({ items, empty }: { items: FeedbackItem[]; empty: string }) {
  if (items.length === 0) return <p className="mt-3 text-muted">{empty}</p>
  return (
    <ul className="mt-4 space-y-4">
      {items.map((item, index) => (
        <li key={`${item.concept_name}-${index}`}>
          <p className="font-semibold text-ink">{item.concept_name}</p>
          <p className="mt-1 whitespace-pre-wrap text-ink/90">{item.message}</p>
        </li>
      ))}
    </ul>
  )
}

export function FeedbackView({ feedback }: { feedback: Feedback }) {
  return (
    <div className="space-y-10">
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">What you demonstrated</h2>
        <Items items={feedback.demonstrated} empty="Nothing was marked as demonstrated in this explanation." />
      </section>
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">What needs more explanation</h2>
        <Items items={feedback.needs_explanation} empty="Nothing else was flagged for more explanation." />
      </section>
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">A concept to revisit</h2>
        <Items items={feedback.revisit} empty="No concept was marked to revisit." />
      </section>
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Next steps</h2>
        {feedback.next_steps.length === 0 ? (
          <p className="mt-3 text-muted">No next steps were added.</p>
        ) : (
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-ink">
            {feedback.next_steps.map((step, index) => (
              <li key={`${step}-${index}`}>{step}</li>
            ))}
          </ol>
        )}
      </section>
      {feedback.closing ? <p className="text-lg leading-relaxed text-ink">{feedback.closing}</p> : null}
    </div>
  )
}
