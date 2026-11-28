import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { z } from 'zod'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { ErrorState, FormError, LoadingState } from '@/components/states'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, Textarea } from '@/components/ui/input'
import { FeedbackView } from '@/features/feedback/view'
import { api, errorMessage } from '@/lib/api'
import { formatWhen } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { humanize } from '@/lib/utils'
import type { Evaluation, Evidence, ReviewInput } from '@/types/api'

const statuses = ['demonstrated', 'incomplete', 'misconception', 'uncertain'] as const

const reviewSchema = z.object({
  flagged: z.boolean(),
  corrected_status: z.union([z.literal(''), z.enum(statuses)]),
  note: z.string().max(2000, 'Use 2000 characters or fewer.'),
  clear_correction: z.boolean(),
})

type ReviewValues = z.infer<typeof reviewSchema>

function roleLabel(role: string) {
  const normalized = role.toLowerCase()
  if (normalized === 'student') return 'Student'
  if (normalized === 'question') return 'Question'
  if (normalized === 'follow_up') return 'Follow-up question'
  return humanize(role)
}

export function EvidencePage() {
  const { id = '' } = useParams()
  const query = useQuery({
    queryKey: qk.evidence(id),
    queryFn: () => api<Evidence>(`/api/submissions/${id}/evidence`),
    enabled: Boolean(id),
  })
  useDocumentTitle(query.data ? `${query.data.student_name} evidence` : 'Evidence')

  if (query.isLoading) return <LoadingState label="Loading evidence" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />

  const evidence = query.data
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={evidence.assessment_title}
        title={evidence.student_name}
        description={`Started ${formatWhen(evidence.started_at)}${evidence.completed_at ? ` · Completed ${formatWhen(evidence.completed_at)}` : ''}`}
        action={<StatusBadge status={evidence.status} />}
      />
      <Card className="space-y-2 text-sm text-muted">
        <p>
          Provider {evidence.provider || 'unknown'} · Prompt {evidence.prompt_version || 'unknown'}
          {evidence.model_name ? ` · Model ${evidence.model_name}` : ''}
        </p>
        {evidence.warning ? <p className="rounded-2xl bg-[#FFF6E0] px-3 py-2 text-ink">{evidence.warning}</p> : null}
        <Link to={`/teacher/assessments/${evidence.assessment_id}`} className="inline-block font-medium text-electric hover:underline">
          Back to the assessment
        </Link>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">What the student wrote</h2>
        {evidence.responses.length === 0 ? <p className="text-sm text-muted">No response text was stored.</p> : null}
        {evidence.responses.map((item, index) => (
          <Card
            key={`${item.role}-${index}`}
            className={item.role.toLowerCase() === 'student' ? undefined : 'border-dashed bg-canvas shadow-none'}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {roleLabel(item.role)}
              {item.pending ? ' · waiting' : ''}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-ink">{item.text}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Follow-ups</h2>
        {evidence.follow_ups.length === 0 ? <p className="text-sm text-muted">No follow-up was asked.</p> : null}
        {evidence.follow_ups.map((item) => (
          <Card key={item.id} className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {item.concept_name || 'Follow-up'}
            </p>
            <p className="whitespace-pre-wrap font-medium text-ink">{item.prompt}</p>
            {item.reason ? <p className="text-sm text-muted">{item.reason}</p> : null}
            <p className="whitespace-pre-wrap text-sm text-ink">{item.answer ?? 'No answer yet.'}</p>
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Claims</h2>
        {evidence.claims.length === 0 ? <p className="text-sm text-muted">No claims were recorded.</p> : null}
        {evidence.claims.map((claim) => (
          <Card key={claim.id} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={claim.classification} />
              {claim.concept_name ? <span className="text-sm text-muted">{claim.concept_name}</span> : null}
            </div>
            <p className="whitespace-pre-wrap text-ink">{claim.text}</p>
            {claim.evidence ? <p className="whitespace-pre-wrap text-sm text-muted">“{claim.evidence}”</p> : null}
          </Card>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Concept evaluations</h2>
        {evidence.evaluations.length === 0 ? <p className="text-sm text-muted">No concept was evaluated.</p> : null}
        {evidence.evaluations.map((evaluation) => (
          <EvaluationCard key={evaluation.id} evaluation={evaluation} submissionId={evidence.submission_id} />
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Feedback the student received</h2>
        {evidence.feedback ? (
          <Card>
            <FeedbackView feedback={evidence.feedback} />
          </Card>
        ) : (
          <p className="text-sm text-muted">
            {evidence.status === 'awaiting_follow_up'
              ? 'Feedback is written after the student answers the follow-up question.'
              : 'No feedback was stored for this submission.'}
          </p>
        )}
      </section>
    </div>
  )
}

function EvaluationCard({ evaluation, submissionId }: { evaluation: Evaluation; submissionId: string }) {
  const queryClient = useQueryClient()
  const form = useForm<ReviewValues>({
    resolver: zodResolver(reviewSchema),
    defaultValues: {
      flagged: evaluation.review?.flagged ?? false,
      corrected_status: evaluation.review?.corrected_status ?? '',
      note: evaluation.review?.note ?? '',
      clear_correction: false,
    },
  })
  const mutation = useMutation({
    mutationFn: (values: ReviewValues) => {
      const body: ReviewInput = {
        flagged: values.flagged,
        corrected_status: values.clear_correction || values.corrected_status === '' ? null : values.corrected_status,
        note: values.note,
        clear_correction: values.clear_correction,
      }
      return api<Evaluation>(`/api/evaluations/${evaluation.id}/review`, { method: 'POST', json: body })
    },
    onSuccess: async (saved) => {
      // Show what the server stored, so a cleared correction does not linger in the form.
      form.reset({
        flagged: saved.review?.flagged ?? false,
        corrected_status: saved.review?.corrected_status ?? '',
        note: saved.review?.note ?? '',
        clear_correction: false,
      })
      await queryClient.invalidateQueries({ queryKey: qk.evidence(submissionId) })
      await queryClient.invalidateQueries({ queryKey: ['assessments'] })
      await queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
      await queryClient.invalidateQueries({ queryKey: ['classrooms'] })
    },
  })

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{evaluation.concept_name}</h3>
        <span className="text-xs text-muted">Round {evaluation.round_number}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">AI status</p>
          <div className="mt-2">
            <StatusBadge status={evaluation.status} />
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Teacher correction</p>
          <div className="mt-2">
            {evaluation.review?.corrected_status ? (
              <StatusBadge status={evaluation.review.corrected_status} />
            ) : (
              <p className="text-sm text-muted">No correction yet.</p>
            )}
          </div>
        </div>
      </div>
      <p className="text-sm text-muted">
        Status used in insights: <span className="capitalize text-ink">{humanize(evaluation.effective_status)}</span>
      </p>
      <p className="whitespace-pre-wrap text-sm text-ink">{evaluation.reasoning}</p>
      {evaluation.evidence_summary ? (
        <blockquote className="border-l-2 border-bolt pl-3 text-sm text-ink">“{evaluation.evidence_summary}”</blockquote>
      ) : null}
      {evaluation.misconception_name ? (
        <p className="text-sm text-ink">
          Misconception: <span className="font-medium">{evaluation.misconception_name}</span>
        </p>
      ) : null}
      {evaluation.review?.note ? <p className="text-sm text-muted">Note on file: {evaluation.review.note}</p> : null}
      {evaluation.review?.flagged ? <p className="text-sm text-ink">Flagged for another look.</p> : null}

      <form className="space-y-3 border-t border-line pt-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-navy" {...form.register('flagged')} />
          Flag this evaluation
        </label>
        <Field label="Corrected status" htmlFor={`status-${evaluation.id}`} error={form.formState.errors.corrected_status?.message}>
          <Select id={`status-${evaluation.id}`} {...form.register('corrected_status')}>
            <option value="">Keep the AI status</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {humanize(status)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Note" htmlFor={`note-${evaluation.id}`} error={form.formState.errors.note?.message}>
          <Textarea id={`note-${evaluation.id}`} {...form.register('note')} />
        </Field>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-navy" {...form.register('clear_correction')} />
          Clear the teacher correction
        </label>
        <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Save review'}
          </Button>
          {mutation.isSuccess ? <p className="text-sm text-muted">Review saved.</p> : null}
        </div>
      </form>
    </Card>
  )
}
