import { useQuery } from '@tanstack/react-query'
import { PageHeader } from '@/components/page-header'
import { ErrorState, LoadingState } from '@/components/states'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { FeedbackItem, Progress } from '@/types/api'

export function ConceptFeedbackPage() {
  useDocumentTitle('Concept feedback')
  const query = useQuery({
    queryKey: qk.progress,
    queryFn: () => api<Progress>('/api/student/progress'),
  })
  if (query.isLoading) return <LoadingState label="Loading concept feedback" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  return (
    <div className="space-y-10">
      <PageHeader
        title="Concept feedback"
        description="A reading of the ideas in your explanations. There is no score here."
      />
      <FeedbackList
        title="What you demonstrated"
        items={query.data.demonstrated}
        empty="When an explanation shows an idea clearly, it will be named here."
      />
      <FeedbackList
        title="A concept to revisit"
        items={query.data.revisit}
        empty="Nothing is waiting for another look."
      />
    </div>
  )
}

function FeedbackList({ title, items, empty }: { title: string; items: FeedbackItem[]; empty: string }) {
  return (
    <section>
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{title}</h2>
      {items.length === 0 ? <p className="mt-3 text-muted">{empty}</p> : null}
      <div className="mt-4 space-y-4">
        {items.map((item, index) => (
          <Card key={`${item.concept_name}-${index}`}>
            <h3 className="text-xl font-semibold">{item.concept_name}</h3>
            <p className="mt-3 whitespace-pre-wrap leading-7 text-ink">{item.message}</p>
          </Card>
        ))}
      </div>
    </section>
  )
}
