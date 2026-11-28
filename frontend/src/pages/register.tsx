import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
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
import { cn } from '@/lib/utils'
import { useDocumentTitle } from '@/lib/title'
import type { User, UserRole } from '@/types/api'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Use at least 2 characters.').max(120),
  email: z.string().trim().email('Enter a valid email.'),
  password: z.string().min(8, 'Use at least 8 characters.').max(128),
  role: z.enum(['teacher', 'student']),
})

type Values = z.infer<typeof schema>

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<User>
  return record.role === 'teacher' || record.role === 'student'
}

export function RegisterPage() {
  useDocumentTitle('Create account')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { full_name: '', email: '', password: '', role: 'teacher' },
  })
  const role = form.watch('role')
  const mutation = useMutation({
    mutationFn: (values: Values) =>
      api<unknown>('/api/auth/register', { method: 'POST', json: values, skipAuthRedirect: true }),
    onSuccess: async (result) => {
      if (isUser(result)) {
        queryClient.setQueryData(qk.me, result)
        navigate(homeFor(result.role), { replace: true })
        return
      }
      try {
        const me = await api<User>('/api/auth/me', { skipAuthRedirect: true })
        queryClient.setQueryData(qk.me, me)
        navigate(homeFor(me.role), { replace: true })
      } catch {
        navigate('/login', { replace: true })
      }
    },
  })

  return (
    <div className="relative min-h-screen">
      <WorkspaceWash />
      <div className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <Wordmark />
        <Card className="mt-8">
          <h1 className="text-2xl font-semibold text-ink">Create an account</h1>
          <p className="mt-2 text-sm text-muted">Choose the workspace you will use. You can join a class after you sign in as a student.</p>
          <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <fieldset>
              <legend className="text-sm font-medium text-ink">I am a</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(['teacher', 'student'] as UserRole[]).map((option) => (
                  <label
                    key={option}
                    className={cn(
                      'flex min-h-11 cursor-pointer items-center justify-center rounded-full border text-sm font-semibold capitalize',
                      role === option ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink',
                    )}
                  >
                    <input type="radio" value={option} className="sr-only" {...form.register('role')} />
                    {option}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Full name" htmlFor="full_name" error={form.formState.errors.full_name?.message}>
              <Input id="full_name" autoComplete="name" {...form.register('full_name')} />
            </Field>
            <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
              <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
            </Field>
            <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message} hint="At least 8 characters.">
              <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
            </Field>
            <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating…' : 'Create account'}
            </Button>
          </form>
          <p className="mt-6 text-sm text-muted">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-electric hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
