import {
  BarChart3,
  ClipboardList,
  Home,
  LogOut,
  Menu,
  Settings,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { BoltMark, Wordmark, WorkspaceWash } from '@/components/brand'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { SampleBadge } from '@/components/ui/badge'
import { useAuth } from '@/lib/auth'
import { cn, initials } from '@/lib/utils'

const links = [
  { to: '/teacher', label: 'Dashboard', icon: Home, end: true },
  { to: '/teacher/classrooms', label: 'Classrooms', icon: Users, end: false },
  { to: '/teacher/assessments', label: 'Assessments', icon: ClipboardList, end: false },
  { to: '/teacher/insights', label: 'Insights', icon: BarChart3, end: false },
  { to: '/teacher/settings', label: 'Settings', icon: Settings, end: false },
]

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="space-y-1" aria-label="Teacher">
      {links.map((link) => (
        <NavLink
          key={link.to}
          to={link.to}
          end={link.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-dark',
              isActive ? 'bg-electric text-white' : 'text-white/75 hover:bg-white/10 hover:text-white active:bg-white/15',
            )
          }
        >
          <link.icon className="h-[18px] w-[18px]" aria-hidden />
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}

function AccountBlock({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth()
  if (!user) return null
  return (
    <div className="space-y-3 border-t border-white/10 px-3 pt-4">
      <div className="flex items-center gap-3 px-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white">
          {initials(user.full_name)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-white">{user.full_name}</span>
          <span className="flex items-center gap-2 text-xs text-white/60">
            Teacher
            {user.is_demo ? <SampleBadge /> : null}
          </span>
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          onNavigate?.()
          void logout()
        }}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-white/75 transition-colors duration-200 hover:bg-white/10 hover:text-white active:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/45 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-dark"
      >
        <LogOut className="h-[18px] w-[18px]" aria-hidden />
        Log out
      </button>
    </div>
  )
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-navy-dark text-white">
      <div className="px-5 pb-7 pt-7">
        <Wordmark light stacked />
      </div>
      <div className="flex-1 px-3">
        <NavLinks onNavigate={onNavigate} />
      </div>
      <div className="pb-4">
        <AccountBlock onNavigate={onNavigate} />
      </div>
    </div>
  )
}

export function TeacherShell() {
  const [open, setOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">
        <SidebarBody />
      </aside>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy/40 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 h-full w-60 focus:outline-none lg:hidden">
            <DialogPrimitive.Title className="sr-only">Navigation</DialogPrimitive.Title>
            <SidebarBody onNavigate={() => setOpen(false)} />
            <DialogPrimitive.Close className="absolute right-3 top-5 min-h-11 rounded-full bg-white/10 px-3 py-2 text-sm text-white transition-colors duration-200 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50">
              Close
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-white/85 px-4 py-3 backdrop-blur lg:hidden">
          <span className="flex items-center gap-2 font-semibold text-ink">
            <BoltMark className="h-5 w-5 text-bolt" />
            ExplainBack
          </span>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors duration-200 hover:bg-mist active:bg-[#dce7ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/50 focus-visible:ring-offset-2"
            aria-label="Open navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>
        <main className="relative min-h-screen">
          <WorkspaceWash />
          <div className="relative mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6 lg:px-10 lg:py-10">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
