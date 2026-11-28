import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHeader } from '@/components/page-header'
import { ErrorState, LoadingState } from '@/components/states'
import { StatusBadge } from '@/components/status-badge'
import { SampleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { formatDate, formatWhen } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { humanize } from '@/lib/utils'
import type { Assessment, AssessmentResults, InsightReport } from '@/types/api'

export function AssessmentDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const assessment = useQuery({
    queryKey: qk.assessment(id),
    queryFn: () => api<Assessment>(`/api/assessments/${id}`),
    enabled: Boolean(id),
  })
  useDocumentTitle(assessment.data?.title ?? 'Assessment')
  const live = assessment.data && assessment.data.status !== 'draft'
  const results = useQuery({
    queryKey: qk.results(id),
    queryFn: () => api<AssessmentResults>(`/api/assessments/${id}/results`),
    enabled: Boolean(id) && Boolean(live),
  })
  const insights = useQuery({
    queryKey: qk.assessmentInsights(id),
    queryFn: () => api<InsightReport>(`/api/assessments/${id}/insights`),
    enabled: Boolean(id) && Boolean(live),
  })
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const close = useMutation({
    mutationFn: () => api(`/api/assessments/${id}/close`, { method: 'POST' }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['assessments'] })
      await queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      await queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
    onSettled: () => setConfirmClose(false),
  })
  const remove = useMutation({
    mutationFn: () => api(`/api/assessments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      // Leave first so this page does not refetch an assessment that no longer exists.
      navigate('/teacher/assessments', { replace: true })
      void queryClient.invalidateQueries({ queryKey: ['assessments'], refetchType: 'none' })
      void queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      void queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
    onError: () => setConfirmDelete(false),
  })

  if (assessment.isLoading) return <LoadingState label="Loading assessment" />
  if (assessment.isError || !assessment.data) {
    return <ErrorState message={errorMessage(assessment.error)} onRetry={() => void assessment.refetch()} />
  }

  const item = assessment.data
  return (
    <div>
      <PageHeader
        eyebrow={item.classroom_name}
        title={item.title}
        description={item.topic}
        action={
          <div className="flex flex-wrap gap-2">
            {item.is_demo ? <SampleBadge /> : null}
            <StatusBadge status={item.status} />
            {item.status === 'draft' ? (
              <Button asChild>
                <Link to={`/teacher/assessments/${item.id}/edit`}>Continue editing</Link>
              </Button>
            ) : null}
            {item.status === 'published' ? (
              <Button variant="outline" onClick={() => setConfirmClose(true)} disabled={close.isPending}>
                Close
              </Button>
            ) : null}
            {item.status === 'draft' ? (
              <Button variant="ghost" onClick={() => setConfirmDelete(true)} disabled={remove.isPending}>
                Delete draft
              </Button>
            ) : null}
          </div>
        }
      />
      {close.isError ? <p className="mb-4 text-sm text-[#8C3A3A]">{errorMessage(close.error)}</p> : null}
      {remove.isError ? <p className="mb-4 text-sm text-[#8C3A3A]">{errorMessage(remove.error)}</p> : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-3 lg:col-span-3">
          <h2 className="text-lg font-semibold">For students</h2>
          <p className="whitespace-pre-wrap text-ink/90">{item.instructions || 'No extra instructions.'}</p>
          {item.description ? <p className="whitespace-pre-wrap text-sm text-muted">{item.description}</p> : null}
          <p className="text-sm text-muted">
            {item.due_date ? `Due ${formatDate(item.due_date)}` : 'No due date'} · {item.max_follow_ups} follow-up
            {item.max_follow_ups === 1 ? '' : 's'}
          </p>
          <div>
            <h3 className="text-sm font-semibold text-ink">Learning objectives</h3>
            {item.objectives.length === 0 ? <p className="mt-2 text-sm text-muted">None yet.</p> : null}
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {[...item.objectives]
                .sort((a, b) => a.position - b.position)
                .map((objective) => (
                  <li key={objective.id}>{objective.text}</li>
                ))}
            </ul>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="text-lg font-semibold">Participation</h2>
          {item.status === 'draft' ? (
            <p className="mt-3 text-sm text-muted">Participation appears after you publish.</p>
          ) : results.isLoading ? (
            <p className="mt-3 text-sm text-muted">Loading participation…</p>
          ) : results.isError ? (
            <p className="mt-3 text-sm text-[#8C3A3A]">{errorMessage(results.error)}</p>
          ) : results.data ? (
            <div className="mt-3 space-y-2 text-sm">
              <p>{results.data.enrolled_count} enrolled</p>
              <p>{results.data.started_count} started</p>
              <p>{results.data.completed_count} completed</p>
            </div>
          ) : null}
        </Card>
      </div>

      {live ? (
        <Card className="mt-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-lg font-semibold">Insight summary</h2>
            <Link
              to={`/teacher/insights?classroom=${item.classroom_id}&assessment=${item.id}`}
              className="text-sm font-medium text-electric hover:underline"
            >
              Open the full insight
            </Link>
          </div>
          {insights.isLoading ? <p className="mt-3 text-sm text-muted">Reading the insight…</p> : null}
          {insights.isError ? <p className="mt-3 text-sm text-[#8C3A3A]">{errorMessage(insights.error)}</p> : null}
          {insights.data ? (
            <div className="mt-3 space-y-2">
              <p className="text-xl font-semibold text-ink">{insights.data.headline || 'No headline yet.'}</p>
              {insights.data.focus_concept_name ? (
                <p className="text-sm text-electric">{insights.data.focus_concept_name}</p>
              ) : null}
              <p className="text-sm leading-6 text-muted">{insights.data.detail || 'No summary yet.'}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      {results.data ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">Students</h2>
          {results.data.participants.length === 0 ? (
            <p className="text-sm text-muted">No one is on the roster for this assessment yet.</p>
          ) : (
            <Card className="p-0">
              <ul>
                {results.data.participants.map((person) => (
                  <li key={person.student_id} className="flex flex-col gap-2 border-b border-line px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">{person.student_name}</p>
                      <p className="text-sm capitalize text-muted">{humanize(person.status)}</p>
                      {person.completed_at ? <p className="text-xs text-muted">{formatWhen(person.completed_at)}</p> : null}
                    </div>
                    {person.submission_id ? (
                      <Link to={`/teacher/submissions/${person.submission_id}`} className="text-sm font-semibold text-electric hover:underline">
                        View evidence
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">No submission</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      ) : null}

      <ConfirmDialog
        open={confirmClose}
        title="Close this assessment?"
        description="Students who have not started will no longer be able to respond. This cannot be reopened."
        confirmLabel="Close assessment"
        pending={close.isPending}
        onConfirm={() => close.mutate()}
        onOpenChange={setConfirmClose}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this draft?"
        description="The draft and its concept model will be removed."
        confirmLabel="Delete draft"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
        onOpenChange={setConfirmDelete}
      />
    </div>
  )
}
