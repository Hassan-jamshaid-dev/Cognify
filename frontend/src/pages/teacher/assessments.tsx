import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { StatusBadge } from '@/components/status-badge'
import { SampleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { AssessmentStatus, AssessmentSummary, Classroom } from '@/types/api'

export function AssessmentsPage() {
  useDocumentTitle('Assessments')
  const [params, setParams] = useSearchParams()
  const classroomId = params.get('classroom_id') ?? ''
  const status = params.get('status') ?? ''
  const rooms = useQuery({
    queryKey: qk.classrooms,
    queryFn: () => api<Classroom[]>('/api/classrooms'),
  })
  const query = useQuery({
    queryKey: qk.assessments({ classroomId, status }),
    queryFn: () => {
      const search = new URLSearchParams()
      if (classroomId) search.set('classroom_id', classroomId)
      if (status) search.set('status', status)
      const qs = search.toString()
      return api<AssessmentSummary[]>(`/api/assessments${qs ? `?${qs}` : ''}`)
    },
  })

  function update(key: 'classroom_id' | 'status', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  const rows = [...(query.data ?? [])].sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at))

  return (
    <div>
      <PageHeader
        title="Assessments"
        description="Drafts stay private until you publish. Published work collects explanations."
        action={
          <Button asChild>
            <Link to="/teacher/assessments/new">New assessment</Link>
          </Button>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-ink">
          Classroom
          <Select className="mt-1.5" value={classroomId} onChange={(event) => update('classroom_id', event.target.value)}>
            <option value="">All classrooms</option>
            {(rooms.data ?? []).map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-sm font-medium text-ink">
          Status
          <Select className="mt-1.5" value={status} onChange={(event) => update('status', event.target.value)}>
            <option value="">All statuses</option>
            {(['draft', 'published', 'closed'] as AssessmentStatus[]).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {query.isLoading ? <LoadingState label="Loading assessments" /> : null}
      {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
      {query.data && rows.length === 0 ? (
        <EmptyState
          title={classroomId || status ? 'Nothing matches these filters' : 'No assessments yet'}
          detail={classroomId || status ? 'Clear a filter or start a new draft.' : 'Create a draft, shape the concept model, then publish it.'}
          action={
            <Button asChild>
              <Link to="/teacher/assessments/new">Create assessment</Link>
            </Button>
          }
        />
      ) : null}
      <div className="grid gap-3">
        {rows.map((item) => (
          <Link key={item.id} to={`/teacher/assessments/${item.id}`} className="block rounded-card focus-visible:outline-none">
            <Card interactive className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink">{item.title}</h2>
                  {item.is_demo ? <SampleBadge /> : null}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {item.classroom_name} · {item.topic}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {item.submission_count} submitted · {item.enrolled_count} enrolled
                  {item.due_date ? ` · Due ${formatDate(item.due_date)}` : ''}
                </p>
              </div>
              <StatusBadge status={item.status} />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
