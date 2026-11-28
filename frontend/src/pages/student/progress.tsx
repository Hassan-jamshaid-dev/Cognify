import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { ErrorState, LoadingState } from '@/components/states'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { Progress } from '@/types/api'

export function ProgressPage() {
  useDocumentTitle('Progress')
  const query = useQuery({
    queryKey: qk.progress,
    queryFn: () => api<Progress>('/api/student/progress'),
  })
  if (query.isLoading) return <LoadingState label="Loading progress" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  const progress = query.data
  return (
    <div className="space-y-10">
      <PageHeader
        title="Progress"
        description="These notes describe your explanations. They are not grades or scores."
      />
      <section>
        <h2 className="text-lg font-semibold">Completed explanations</h2>
        {progress.completed.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing completed yet.</p> : null}
        <div className="mt-3 space-y-3">
          {progress.completed.map((item) => (
            <Card key={item.assessment_id}>
              <p className="font-semibold">{item.title}</p>
              <p className="text-sm text-muted">
                {item.classroom_name} · {item.topic}
              </p>
              <Link
                to={`/student/assignments/${item.assessment_id}/feedback`}
                className="mt-3 inline-block text-sm font-semibold text-electric hover:underline"
              >
                Read feedback
              </Link>
            </Card>
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-semibold">What your explanations showed</h2>
        {progress.demonstrated.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing demonstrated yet.</p> : null}
        <div className="mt-3 space-y-3">
          {progress.demonstrated.map((item, index) => (
            <Card key={`${item.concept_name}-${index}`}>
              <p className="font-semibold">{item.concept_name}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">{item.message}</p>
            </Card>
          ))}
        </div>
      </section>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Worth another look</h2>
          <Link to="/student/feedback" className="text-sm font-medium text-electric hover:underline">
            Open concept feedback
          </Link>
        </div>
        {progress.revisit.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing to revisit.</p> : null}
        <div className="mt-3 space-y-3">
          {progress.revisit.map((item, index) => (
            <Card key={`${item.concept_name}-revisit-${index}`}>
              <p className="font-semibold">{item.concept_name}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">{item.message}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}
