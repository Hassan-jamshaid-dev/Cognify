import type { ReactNode } from 'react'
import { BoltMark } from '@/components/brand'
import { Button } from '@/components/ui/button'

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-muted" role="status">
      <BoltMark className="h-4 w-4 animate-pulse text-bolt" />
      <span>{label}</span>
    </div>
  )
}

export function LoadingScreen({ label = 'Checking your session' }: { label?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas text-muted">
      <div className="flex items-center gap-3" role="status">
        <BoltMark className="h-5 w-5 text-bolt" />
        <span>{label}</span>
      </div>
    </div>
  )
}

export function EmptyState({
  title,
  detail,
  action,
}: {
  title: string
  detail?: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-card border border-dashed border-line bg-white px-6 py-12 text-center">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      {detail ? <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{detail}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-card border border-line bg-white px-6 py-10" role="alert">
      <h2 className="text-lg font-semibold text-ink">Something needs another look</h2>
      <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">{message}</p>
      {onRetry ? (
        <Button className="mt-5" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-[#8C3A3A]">
      {message}
    </p>
  )
}
