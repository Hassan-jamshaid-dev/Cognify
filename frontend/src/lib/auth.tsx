import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { User } from '@/types/api'
import { ApiError, api, setUnauthorizedHandler } from '@/lib/api'
import { qk } from '@/lib/query-keys'

type AuthContextValue = {
  user: User | null
  loading: boolean
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const me = useQuery({
    queryKey: qk.me,
    retry: false,
    queryFn: async () => {
      try {
        return await api<User>('/api/auth/me', { skipAuthRedirect: true })
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
  })

  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.setQueryData(qk.me, null)
      const path = window.location.pathname
      if (path !== '/login' && path !== '/register') {
        window.location.assign('/login')
      }
    })
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      user: me.data ?? null,
      loading: me.isLoading,
      logout: async () => {
        try {
          await api('/api/auth/logout', { method: 'POST' })
        } finally {
          queryClient.clear()
          navigate('/login', { replace: true })
        }
      },
    }),
    [me.data, me.isLoading, navigate, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}

export function homeFor(role: User['role']) {
  return role === 'teacher' ? '/teacher' : '/student'
}
