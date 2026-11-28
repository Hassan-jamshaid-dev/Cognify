import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Wordmark, WorkspaceWash } from '@/components/brand'
import { Field } from '@/components/field'
import { FormError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { homeFor } from '@/lib/auth'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { User } from '@/types/api'

const schema = z.object({
  email: z.string().trim().email('Enter a valid email.'),
  password: z.string().min(1, 'Enter your password.').max(128),
})

type Values = z.infer<typeof schema>

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<User>
  return (
    (record.role === 'teacher' || record.role === 'student') &&
    typeof record.full_name === 'string' &&
    typeof record.email === 'string'
  )
}

export function LoginPage() {
  useDocumentTitle('Sign in')
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  })
  const mutation = useMutation({
    mutationFn: (values: Values) => api<unknown>('/api/auth/login', { method: 'POST', json: values, skipAuthRedirect: true }),
    onSuccess: async (result) => {
      const from = (location.state as { from?: string } | null)?.from
      if (isUser(result)) {
        queryClient.setQueryData(qk.me, result)
        const home = homeFor(result.role)
        navigate(from && from.startsWith(home) ? from : home, { replace: true })
        return
      }
      await queryClient.invalidateQueries({ queryKey: qk.me })
      const me = await queryClient.fetchQuery({
        queryKey: qk.me,
        queryFn: () => api<User>('/api/auth/me', { skipAuthRedirect: true }),
      })
      const home = homeFor(me.role)
      navigate(from && from.startsWith(home) ? from : home, { replace: true })
    },
  })

  return (
    <div className="relative min-h-screen">
      <WorkspaceWash />
      <div className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <Wordmark />
        <Card className="mt-8">
          <h1 className="text-2xl font-semibold text-ink">Sign in</h1>
          <p className="mt-2 text-sm text-muted">Teachers and students use the same door. Your role opens the right workspace.</p>
          <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
            </Field>
            <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
              <Input id="password" type="password" autoComplete="current-password" {...form.register('password')} />
            </Field>
            <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {mutation.isPending ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted">
            New here?{' '}
            <Link to="/register" className="font-semibold text-electric hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
