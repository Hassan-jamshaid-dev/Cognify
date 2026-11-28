import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { BoltMark } from '@/components/brand'
import { Field } from '@/components/field'
import { ErrorState, FormError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { AssignmentDetail, ResponseInput, SubmissionState, TranscriptItem } from '@/types/api'

const schema = z.object({
  text: z.string().trim().min(2, 'Write a little more so there is something to read.').max(5000, 'Use 5000 characters or fewer.'),
})

type Values = z.infer<typeof schema>

export function TakeAssignmentPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: qk.assignment(id),
    queryFn: () => api<AssignmentDetail>(`/api/student/assignments/${id}`),
    enabled: Boolean(id),
  })
  useDocumentTitle(query.data?.title ?? 'Assignment')
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { text: '' } })
  const text = form.watch('text')

  useEffect(() => {
    if (query.data?.submission_status === 'completed') {
      navigate(`/student/assignments/${id}/feedback`, { replace: true })
    }
  }, [id, navigate, query.data?.submission_status])

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const body: ResponseInput = { text: values.text }
      return api<SubmissionState>(`/api/student/assignments/${id}/responses`, { method: 'POST', json: body })
    },
    onSuccess: async (state) => {
      queryClient.setQueryData<AssignmentDetail>(qk.assignment(id), (current) =>
        current
          ? {
              ...current,
              submission_id: state.submission_id,
              submission_status: state.status,
              transcript: state.transcript,
              feedback: state.feedback,
            }
          : current,
      )
      form.reset({ text: '' })
      await queryClient.invalidateQueries({ queryKey: qk.assignment(id) })
      await queryClient.invalidateQueries({ queryKey: qk.studentAssignments })
      await queryClient.invalidateQueries({ queryKey: qk.studentDashboard })
      await queryClient.invalidateQueries({ queryKey: qk.progress })
      if (state.submission_id) {
        await queryClient.invalidateQueries({ queryKey: qk.studentSubmission(state.submission_id) })
      }
      if (state.status === 'completed') navigate(`/student/assignments/${id}/feedback`)
    },
  })

  if (query.isLoading) return <LoadingState label="Opening the assignment" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />

  const assignment = query.data
  const awaiting = assignment.submission_status === 'awaiting_follow_up'
  const history = assignment.transcript.filter((item) => !item.pending)
  const pending = assignment.transcript.filter((item) => item.pending)
  const warning = mutation.data?.warning

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-4 py-6 sm:px-6 sm:py-10">
        <Link to="/student/assignments" className="text-sm font-medium text-electric hover:underline">
          Back to assignments
        </Link>
        <p className="mt-8 text-sm text-muted">{assignment.classroom_name}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{assignment.title}</h1>
        {assignment.due_date ? <p className="mt-2 text-sm text-muted">Due {formatDate(assignment.due_date)}</p> : null}
        {assignment.instructions ? <p className="mt-4 whitespace-pre-wrap text-ink/90">{assignment.instructions}</p> : null}

        {awaiting ? (
          <div className="mt-8 space-y-6">
            <details className="rounded-card border border-line bg-white p-5">
              <summary className="cursor-pointer text-sm font-medium text-ink">Your earlier explanation</summary>
              <div className="mt-4 space-y-4">
                {history.length === 0 ? <p className="text-sm text-muted">Nothing earlier was stored.</p> : null}
                {history.map((item, index) => (
                  <TranscriptBlock key={`${item.role}-${index}`} item={item} />
                ))}
              </div>
            </details>
            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
                <BoltMark className="h-3.5 w-3.5 text-bolt" />
                Follow-up question
              </p>
              {pending.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-lg text-ink">The follow-up question has not loaded yet.</p>
                  <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>
                    {query.isFetching ? 'Checking…' : 'Check again'}
                  </Button>
                </div>
              ) : (
                pending.map((item, index) => (
                  <h2 key={`${item.text}-${index}`} className="text-2xl font-semibold leading-snug text-ink">
                    {item.text}
                  </h2>
                ))
              )}
              <p className="mt-3 text-sm text-muted">This question is here to understand your thinking. It is not a hint.</p>
            </div>
          </div>
        ) : (
          <div className="mt-10 space-y-6">
            {assignment.questions.map((question, index) => (
              <h2 key={question.id} className="text-2xl font-semibold leading-snug text-ink sm:text-3xl">
                {assignment.questions.length > 1 ? <span className="mr-2 text-muted">{index + 1}.</span> : null}
                {question.prompt}
              </h2>
            ))}
            {assignment.questions.length > 1 ? (
              <p className="text-sm text-muted">Write one explanation that addresses these questions.</p>
            ) : null}
          </div>
        )}

        {warning ? <p className="mt-6 rounded-2xl bg-[#FFF6E0] px-4 py-3 text-sm text-ink">{warning}</p> : null}

        {mutation.isPending ? (
          <div className="mt-10 flex flex-col gap-3 py-6" role="status" aria-live="polite">
            <BoltMark className="h-6 w-6 text-bolt" />
            <p className="text-xl font-semibold text-ink">{awaiting ? 'Reading your answer' : 'Reading your explanation'}</p>
            <p className="text-sm text-muted">This can take a moment.</p>
          </div>
        ) : (
          <form className="mt-8 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <Field
              label={awaiting ? 'Your answer' : 'Your explanation'}
              htmlFor="explanation"
              error={form.formState.errors.text?.message}
              hint={`${text.trim().length} / 5000`}
            >
              <Textarea id="explanation" className="min-h-56 text-base leading-7" spellCheck {...form.register('text')} />
            </Field>
            <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
            <Button type="submit" size="lg" disabled={mutation.isPending || (awaiting && pending.length === 0)}>
              {awaiting ? 'Send your answer' : 'Share your explanation'}
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}

function TranscriptBlock({ item }: { item: TranscriptItem }) {
  const role = item.role.toLowerCase()
  const label = role === 'student' ? 'You' : role === 'follow_up' ? 'Follow-up question' : 'Question'
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{item.text}</p>
    </div>
  )
}
