import type { SVGProps } from 'react'
import { cn } from '@/lib/utils'

export function BoltMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('h-5 w-5', className)} {...props}>
      <path fill="currentColor" d="M13.2 1.2 4.2 13.4h6.2L8.8 22.8 19.8 9.4h-6.3L13.2 1.2z" />
    </svg>
  )
}

export function Wordmark({ light = false, stacked = false }: { light?: boolean; stacked?: boolean }) {
  return (
    <span className={cn('flex', stacked ? 'flex-col items-start gap-1.5' : 'items-center gap-2')}>
      <BoltMark className={cn('text-bolt', stacked ? 'h-9 w-9' : 'h-6 w-6')} />
      <span className={cn('text-lg font-semibold tracking-tight', light ? 'text-white' : 'text-ink')}>ExplainBack</span>
    </span>
  )
}

export function WorkspaceWash() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="h-full w-full" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
        <ellipse cx="1080" cy="40" rx="340" ry="220" fill="#EAF1FF" />
        <ellipse cx="80" cy="760" rx="280" ry="180" fill="#EAF1FF" opacity="0.85" />
        <path d="M180 140h220l-40 70h90L250 420l50-130h-80z" fill="#F4F7FC" />
      </svg>
    </div>
  )
}

export function HeroBolt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('text-[#FFE3A3]', className)}>
      <path fill="currentColor" d="M13.2 1.2 4.2 13.4h6.2L8.8 22.8 19.8 9.4h-6.3L13.2 1.2z" />
    </svg>
  )
}

export function BulbArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 140" aria-hidden className={className}>
      <path
        d="M60 12c-24 0-40 18-40 40 0 16 8 28 18 36v10c0 4 4 8 8 8h28c4 0 8-4 8-8V88c10-8 18-20 18-36 0-22-16-40-40-40z"
        fill="none"
        stroke="#10264A"
        strokeWidth="3.5"
      />
      <path d="M48 112h24M50 122h20" stroke="#10264A" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M60 38v28" stroke="#FFC247" strokeWidth="4" strokeLinecap="round" />
      <path d="M48 50h24" stroke="#FFC247" strokeWidth="4" strokeLinecap="round" />
      <path d="M44 28l-8-8M76 28l8-8M36 48H24M96 48h-12" stroke="#2864C5" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
