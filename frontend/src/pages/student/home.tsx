import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ErrorState, LoadingState } from '@/components/states'
import { SampleBadge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { formatDate, greeting } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { sentenceCase } from '@/lib/utils'
import type { AssignmentSummary, StudentDashboard } from '@/types/api'

export function StudentHomePage() {
  useDocumentTitle('Home')
  const query = useQuery({
    queryKey: qk.studentDashboard,
    queryFn: () => api<StudentDashboard>('/api/student/dashboard'),
    refetchInterval: 30_000,
  })
  if (query.isLoading) return <LoadingState label="Loading your home" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  const data = query.data
  return (
    <div className="space-y-8 sm:space-y-10">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl sm:leading-tight">
          {greeting()}, {data.full_name}.
        </h1>
        <p className="mt-2 text-base leading-relaxed text-muted">
          Explain an idea in your own words. Your teacher reads what you meant.
        </p>
      </header>
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Your classrooms</h2>
          <Link to="/student/classrooms" className="link-brand text-sm font-medium">
            See all
          </Link>
        </div>
        {data.classrooms.length === 0 ? (
          <p className="text-sm text-muted">
            You have not joined a class yet.{' '}
            <Link to="/student/classrooms" className="link-brand font-medium">
              Use a join code
            </Link>
            .
          </p>
        ) : (
          <div className="grid gap-3">
            {data.classrooms.map((room) => (
              <Card key={room.id}>
                <p className="font-semibold">{room.name}</p>
                <p className="text-sm text-muted">
                  {room.subject} · {room.teacher_name}
                </p>
              </Card>
            ))}
          </div>
        )}
      </section>
      <AssignmentBlock title="Ready for you" items={data.pending} empty="Nothing is waiting on you." />
      <AssignmentBlock title="Completed" items={data.completed} empty="Completed explanations will gather here." done />
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Worth another look</h2>
          <Link to="/student/feedback" className="link-brand text-sm font-medium">
            Concept feedback
          </Link>
        </div>
        {data.revisit.length === 0 ? <p className="text-sm text-muted">Nothing to revisit right now.</p> : null}
        <div className="space-y-3">
          {data.revisit.map((item, index) => (
            <Card key={`${item.concept_name}-${index}`}>
              <p className="font-semibold">{item.concept_name}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink/90">{item.message}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  )
}

function AssignmentBlock({
  title,
  items,
  empty,
  done = false,
}: {
  title: string
  items: AssignmentSummary[]
  empty: string
  done?: boolean
}) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-ink">{title}</h2>
      {items.length === 0 ? <p className="text-sm text-muted">{empty}</p> : null}
      <div className="space-y-3">
        {items.map((item) => (
          <Card key={item.assessment_id}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{item.title}</p>
              {item.is_demo ? <SampleBadge /> : null}
            </div>
            <p className="mt-1 text-sm text-muted">
              {item.classroom_name} · {item.topic}
            </p>
            <p className="mt-1 text-sm text-muted">
              {sentenceCase(item.status)}
              {item.due_date ? ` · Due ${formatDate(item.due_date)}` : ''}
            </p>
            <Link
              to={done || item.status === 'completed' ? `/student/assignments/${item.assessment_id}/feedback` : `/student/assignments/${item.assessment_id}`}
              className="link-brand mt-3 inline-block text-sm font-semibold"
            >
              {done || item.status === 'completed' ? 'Read feedback' : item.status === 'awaiting_follow_up' ? 'Continue' : 'Start'}
            </Link>
          </Card>
        ))}
      </div>
    </section>
  )
}
