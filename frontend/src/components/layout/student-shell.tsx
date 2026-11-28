import { BookOpen, Home, LineChart, UserRound, Users } from 'lucide-react'
import { NavLink, Outlet, useMatch } from 'react-router-dom'
import { BoltMark, WorkspaceWash } from '@/components/brand'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

const links = [
  { to: '/student', label: 'Home', icon: Home, end: true },
  { to: '/student/classrooms', label: 'Classes', icon: Users, end: false },
  { to: '/student/assignments', label: 'Tasks', icon: BookOpen, end: false },
  { to: '/student/progress', label: 'Progress', icon: LineChart, end: false },
  { to: '/student/profile', label: 'Profile', icon: UserRound, end: false },
]

export function StudentShell() {
  const taking = useMatch({ path: '/student/assignments/:id', end: true })
  const { user } = useAuth()

  if (taking) return <Outlet />

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 hidden border-b border-line bg-white/85 backdrop-blur lg:block">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <NavLink to="/student" className="flex items-center gap-2 font-semibold text-ink">
            <BoltMark className="h-5 w-5 text-bolt" />
            ExplainBack
          </NavLink>
          <nav className="flex items-center gap-1" aria-label="Student">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/50',
                    isActive ? 'bg-mist text-electric' : 'text-muted hover:text-ink',
                  )
                }
              >
                {link.label === 'Tasks' ? 'Assignments' : link.label === 'Classes' ? 'Classrooms' : link.label}
              </NavLink>
            ))}
            <NavLink
              to="/student/feedback"
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/50',
                  isActive ? 'bg-mist text-electric' : 'text-muted hover:text-ink',
                )
              }
            >
              Feedback
            </NavLink>
          </nav>
          <span className="max-w-[10rem] truncate text-sm text-muted">{user?.full_name}</span>
        </div>
      </header>
      <div className="relative min-h-screen">
        <WorkspaceWash />
        <main className="relative mx-auto max-w-3xl px-4 pb-28 pt-6 sm:px-6 lg:pb-16 lg:pt-10">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <BoltMark className="h-5 w-5 text-bolt" />
            <span className="font-semibold">ExplainBack</span>
          </div>
          <Outlet />
        </main>
      </div>
      <nav
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 backdrop-blur lg:hidden"
        aria-label="Student"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="grid grid-cols-5">
          {links.map((link) => (
            <li key={link.to}>
              <NavLink
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium',
                    isActive ? 'text-electric' : 'text-muted',
                  )
                }
              >
                <link.icon className="h-5 w-5" aria-hidden />
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
