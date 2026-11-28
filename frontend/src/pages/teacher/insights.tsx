import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { StatusBadge } from '@/components/status-badge'
import { Card } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { Classroom, ClassroomDetail, InsightReport } from '@/types/api'

export function InsightsPage() {
  useDocumentTitle('Insights')
  const [params, setParams] = useSearchParams()
  const rooms = useQuery({
    queryKey: qk.classrooms,
    queryFn: () => api<Classroom[]>('/api/classrooms'),
  })
  const activeRooms = rooms.data?.filter((room) => !room.archived) ?? []
  const preferredRoom =
    activeRooms
      .filter((room) => room.assessment_count > 0)
      .slice()
      .sort((a, b) => b.assessment_count - a.assessment_count)[0] ??
    activeRooms[0] ??
    rooms.data?.[0]
  const classroomId = params.get('classroom') || preferredRoom?.id || ''
  const assessmentId = params.get('assessment') || ''
  const detail = useQuery({
    queryKey: qk.classroom(classroomId),
    queryFn: () => api<ClassroomDetail>(`/api/classrooms/${classroomId}`),
    enabled: Boolean(classroomId),
  })
  const report = useQuery({
    queryKey: assessmentId ? qk.assessmentInsights(assessmentId) : qk.classroomInsights(classroomId),
    queryFn: () =>
      assessmentId
        ? api<InsightReport>(`/api/assessments/${assessmentId}/insights`)
        : api<InsightReport>(`/api/classrooms/${classroomId}/insights`),
    enabled: Boolean(classroomId),
  })

  function chooseClassroom(id: string) {
    const next = new URLSearchParams(params)
    next.set('classroom', id)
    next.delete('assessment')
    setParams(next)
  }

  function chooseAssessment(id: string) {
    const next = new URLSearchParams(params)
    if (classroomId) next.set('classroom', classroomId)
    if (id) next.set('assessment', id)
    else next.delete('assessment')
    setParams(next)
  }

  return (
    <div>
      <PageHeader
        title="Insights"
        description="These notes describe patterns in student explanations. Counts are concept checks, not grades."
      />
      {rooms.isLoading ? <LoadingState label="Loading classrooms" /> : null}
      {rooms.isError ? <ErrorState message={errorMessage(rooms.error)} onRetry={() => void rooms.refetch()} /> : null}
      {rooms.data && rooms.data.length === 0 ? (
        <EmptyState title="No classrooms yet" detail="Insights appear after a class has student explanations." />
      ) : null}
      {rooms.data && rooms.data.length > 0 ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium text-ink">
            Classroom
            <Select className="mt-1.5" value={classroomId} onChange={(event) => chooseClassroom(event.target.value)}>
              {rooms.data.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                  {room.archived ? ' (archived)' : ''}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-sm font-medium text-ink">
            Assessment
            <Select className="mt-1.5" value={assessmentId} onChange={(event) => chooseAssessment(event.target.value)}>
              <option value="">Whole classroom</option>
              {(detail.data?.assessments ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </Select>
          </label>
        </div>
      ) : null}
      {report.isLoading && classroomId ? <LoadingState label="Reading insights" /> : null}
      {report.isError ? <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} /> : null}
      {report.data ? <InsightBody report={report.data} /> : null}
    </div>
  )
}

function InsightBody({ report }: { report: InsightReport }) {
  const empty = report.concepts.length === 0 && report.patterns.length === 0 && !report.headline
  if (empty) {
    return <EmptyState title="No insight yet" detail="Publish an assessment and read a few explanations. Findings will gather here." />
  }
  return (
    <div className="space-y-6">
      <Card>
        <p className="text-2xl font-semibold text-ink">{report.headline || 'No headline yet.'}</p>
        {report.focus_concept_name ? <p className="mt-2 text-electric">{report.focus_concept_name}</p> : null}
        {report.detail ? <p className="mt-3 leading-7 text-muted">{report.detail}</p> : null}
      </Card>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Concepts</h2>
        {report.concepts.length === 0 ? <p className="text-sm text-muted">No concept findings yet.</p> : null}
        {report.concepts.map((concept) => (
          <Card key={concept.concept_id} className="space-y-3">
            <h3 className="text-xl font-semibold">{concept.concept_name}</h3>
            {concept.description ? <p className="text-sm text-muted">{concept.description}</p> : null}
            <p className="text-sm text-ink">
              {concept.assessed_count} checked · {concept.demonstrated} demonstrated · {concept.incomplete} incomplete ·{' '}
              {concept.misconception} misconception · {concept.uncertain} uncertain
            </p>
            {concept.finding ? <p className="leading-7 text-ink">{concept.finding}</p> : null}
            {concept.intervention ? (
              <p className="text-sm text-ink">
                <span className="font-semibold">Try next: </span>
                {concept.intervention}
              </p>
            ) : null}
            {concept.examples.length > 0 ? (
              <ul className="space-y-3">
                {concept.examples.map((example) => (
                  <li key={example.submission_id} className="border-l-2 border-bolt pl-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{example.student_name}</span>
                      <StatusBadge status={example.status} />
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-ink">“{example.quote}”</p>
                    <Link to={`/teacher/submissions/${example.submission_id}`} className="text-sm font-medium text-electric hover:underline">
                      Read the evidence
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        ))}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Misconception patterns</h2>
        {report.patterns.length === 0 ? <p className="text-sm text-muted">No shared misconception pattern yet.</p> : null}
        {report.patterns.map((pattern) => (
          <Card key={pattern.key} className="space-y-3">
            <h3 className="text-xl font-semibold">{pattern.name}</h3>
            <p className="text-sm text-muted">{pattern.count} noticed</p>
            {pattern.description ? <p className="text-ink">{pattern.description}</p> : null}
            {pattern.intervention ? (
              <p className="text-sm">
                <span className="font-semibold">Try next: </span>
                {pattern.intervention}
              </p>
            ) : null}
            <ul className="space-y-3">
              {pattern.examples.map((example) => (
                <li key={`${pattern.key}-${example.submission_id}`} className="border-l-2 border-line pl-3">
                  <p className="text-sm font-medium">{example.student_name}</p>
                  <p className="whitespace-pre-wrap text-sm">“{example.quote}”</p>
                  <Link to={`/teacher/submissions/${example.submission_id}`} className="text-sm font-medium text-electric hover:underline">
                    Read the evidence
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </section>
    </div>
  )
}
