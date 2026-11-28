import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { FeedbackView } from '@/features/feedback/view'
import { ErrorState, LoadingState } from '@/components/states'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { AssignmentDetail, SubmissionState } from '@/types/api'

export function AssignmentFeedbackPage() {
  const { id = '' } = useParams()
  const assignment = useQuery({
    queryKey: qk.assignment(id),
    queryFn: () => api<AssignmentDetail>(`/api/student/assignments/${id}`),
    enabled: Boolean(id),
  })
  const submissionId = assignment.data?.submission_id ?? ''
  const submission = useQuery({
    queryKey: qk.studentSubmission(submissionId),
    queryFn: () => api<SubmissionState>(`/api/student/submissions/${submissionId}`),
    enabled: Boolean(submissionId),
  })
  useDocumentTitle(assignment.data ? `${assignment.data.title} feedback` : 'Feedback')

  if (assignment.isLoading) return <LoadingState label="Opening feedback" />
  if (assignment.isError || !assignment.data) {
    return <ErrorState message={errorMessage(assignment.error)} onRetry={() => void assignment.refetch()} />
  }

  const detail = assignment.data
  const feedback = submission.data?.feedback ?? detail.feedback
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-muted">{detail.classroom_name}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">{detail.title}</h1>
        <p className="mt-3 text-sm text-muted">This is about your explanation. It is not a score.</p>
      </div>
      {submission.isLoading && submissionId ? <LoadingState label="Reading feedback" /> : null}
      {submission.isError ? (
        <div className="space-y-3">
          <p className="text-sm text-[#8C3A3A]">{errorMessage(submission.error)}</p>
          {detail.feedback ? <FeedbackView feedback={detail.feedback} /> : null}
        </div>
      ) : null}
      {!submission.isLoading && !feedback ? (
        <div className="rounded-card border border-line bg-white p-6">
          <p className="text-ink">Feedback appears here after your explanation is complete.</p>
          <Link to={`/student/assignments/${id}`} className="mt-4 inline-block text-sm font-semibold text-electric hover:underline">
            Return to the question
          </Link>
        </div>
      ) : null}
      {feedback && !submission.isError ? <FeedbackView feedback={feedback} /> : null}
      {submission.data?.warning ? <p className="text-sm text-muted">{submission.data.warning}</p> : null}
      <Link to="/student/assignments" className="inline-block text-sm font-medium text-electric hover:underline">
        All assignments
      </Link>
    </div>
  )
}
