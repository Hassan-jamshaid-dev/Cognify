import { Badge, type BadgeTone } from '@/components/ui/badge'
import { humanize } from '@/lib/utils'
import type { AssessmentStatus, EvidenceStatus, SubmissionStatus } from '@/types/api'

const known: Record<string, BadgeTone> = {
  demonstrated: 'demonstrated',
  incomplete: 'incomplete',
  misconception: 'misconception',
  uncertain: 'uncertain',
  draft: 'draft',
  published: 'published',
  closed: 'closed',
  awaiting_follow_up: 'awaiting_follow_up',
  completed: 'completed',
  supported: 'demonstrated',
  partial: 'incomplete',
  contradicted: 'misconception',
  unrelated: 'uncertain',
}

export function StatusBadge({ status }: { status: AssessmentStatus | EvidenceStatus | SubmissionStatus | string }) {
  const tone = known[status] ?? 'neutral'
  return <Badge tone={tone}>{humanize(status)}</Badge>
}
