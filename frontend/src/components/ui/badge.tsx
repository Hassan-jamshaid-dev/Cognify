import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

const tones = {
  demonstrated: 'bg-mist text-electric',
  incomplete: 'bg-[#FFF6E0] text-[#8A5A00]',
  misconception: 'bg-navy/10 text-navy',
  uncertain: 'bg-[#EEF2F7] text-muted',
  draft: 'bg-[#EEF2F7] text-muted',
  published: 'bg-mist text-electric',
  closed: 'bg-navy/10 text-navy',
  awaiting_follow_up: 'bg-[#FFF6E0] text-[#8A5A00]',
  completed: 'bg-mist text-electric',
  neutral: 'bg-mist text-ink',
} as const

export type BadgeTone = keyof typeof tones

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize', tones[tone], className)}
      {...props}
    />
  )
}

export function SampleBadge() {
  return <Badge tone="neutral">Sample</Badge>
}
