import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { SampleBadge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { sentenceCase } from '@/lib/utils'
import type { AssignmentSummary } from '@/types/api'

export function StudentAssignmentsPage() {
  useDocumentTitle('Assignments')
  const query = useQuery({
    queryKey: qk.studentAssignments,
    queryFn: () => api<AssignmentSummary[]>('/api/student/assignments'),
  })
  if (query.isLoading) return <LoadingState label="Loading assignments" />
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  const items = query.data ?? []
  // "closed" means the teacher closed the assessment before this student started it.
  const pending = items.filter((item) => item.status !== 'completed' && item.status !== 'closed')
  const done = items.filter((item) => item.status === 'completed')
  const closed = items.filter((item) => item.status === 'closed')
  return (
    <div>
      <PageHeader title="Assignments" description="Open one when you are ready to explain it in your own words." />
      {items.length === 0 ? <EmptyState title="No assignments yet" detail="When your teacher publishes one for your class, it will show up here." /> : null}
      <AssignmentGroup title="To do" items={pending} empty={items.length ? 'You are caught up.' : ''} />
      <div className="mt-8">
        <AssignmentGroup title="Completed" items={done} empty={items.length ? 'None completed yet.' : ''} done />
      </div>
      {closed.length > 0 ? (
        <div className="mt-8">
          <AssignmentGroup title="Closed" items={closed} empty="" locked />
        </div>
      ) : null}
    </div>
  )
}

function AssignmentGroup({
  title,
  items,
  empty,
  done = false,
  locked = false,
}: {
  title: string
  items: AssignmentSummary[]
  empty: string
  done?: boolean
  locked?: boolean
}) {
  if (!empty && items.length === 0) return null
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-muted">{empty}</p> : null}
      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.assessment_id}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold">{item.title}</h3>
              {item.is_demo ? <SampleBadge /> : null}
            </div>
            <p className="mt-1 text-sm text-muted">
              {item.classroom_name} · {item.topic}
            </p>
            <p className="mt-1 text-sm text-muted">
              {sentenceCase(item.status)}
              {item.due_date ? ` · Due ${formatDate(item.due_date)}` : ''}
            </p>
            {locked ? (
              <p className="mt-3 text-sm text-muted">Your teacher closed this before you started, so it no longer takes explanations.</p>
            ) : (
              <Link
                to={done ? `/student/assignments/${item.assessment_id}/feedback` : `/student/assignments/${item.assessment_id}`}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-electric hover:underline"
              >
                {done ? 'Read feedback' : item.status === 'awaiting_follow_up' ? 'Continue' : 'Open'}
              </Link>
            )}
          </Card>
        ))}
      </div>
    </section>
  )
}
