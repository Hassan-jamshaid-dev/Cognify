import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '@/components/field'
import { FormError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { errorMessage, api } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import type { User } from '@/types/api'

const nameSchema = z.object({
  full_name: z.string().trim().min(2, 'Use at least 2 characters.').max(120, 'Use 120 characters or fewer.'),
})

const passwordSchema = z.object({
  current_password: z.string().min(1, 'Enter your current password.').max(128),
  new_password: z.string().min(8, 'Use at least 8 characters.').max(128),
})

type NameValues = z.infer<typeof nameSchema>
type PasswordValues = z.infer<typeof passwordSchema>

export function AccountForms({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const nameForm = useForm<NameValues>({
    resolver: zodResolver(nameSchema),
    defaultValues: { full_name: user.full_name },
  })
  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '' },
  })

  const nameMutation = useMutation({
    mutationFn: (values: NameValues) => api<User>('/api/auth/me', { method: 'PATCH', json: values }),
    onSuccess: (next) => {
      if (next && typeof next === 'object' && 'full_name' in next) {
        queryClient.setQueryData(qk.me, next)
        nameForm.reset({ full_name: next.full_name })
      } else {
        queryClient.setQueryData<User>(qk.me, { ...user, full_name: nameForm.getValues('full_name') })
      }
      queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
      queryClient.invalidateQueries({ queryKey: qk.studentDashboard })
    },
  })

  const passwordMutation = useMutation({
    mutationFn: (values: PasswordValues) => api('/api/auth/password', { method: 'POST', json: values }),
    onSuccess: () => passwordForm.reset({ current_password: '', new_password: '' }),
  })

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-lg font-semibold text-ink">Account</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="font-medium text-ink">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted">Role</dt>
            <dd className="font-medium capitalize text-ink">{user.role}</dd>
          </div>
        </dl>
        <form className="mt-6 space-y-4" onSubmit={nameForm.handleSubmit((values) => nameMutation.mutate(values))}>
          <Field label="Name" htmlFor="full_name" error={nameForm.formState.errors.full_name?.message}>
            <Input id="full_name" autoComplete="name" {...nameForm.register('full_name')} />
          </Field>
          <FormError message={nameMutation.isError ? errorMessage(nameMutation.error) : null} />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={nameMutation.isPending}>
              {nameMutation.isPending ? 'Saving…' : 'Save name'}
            </Button>
            {nameMutation.isSuccess ? <p className="text-sm text-muted">Name saved.</p> : null}
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold text-ink">Password</h2>
        <form
          className="mt-4 space-y-4"
          onSubmit={passwordForm.handleSubmit((values) => passwordMutation.mutate(values))}
        >
          <Field
            label="Current password"
            htmlFor="current_password"
            error={passwordForm.formState.errors.current_password?.message}
          >
            <Input id="current_password" type="password" autoComplete="current-password" {...passwordForm.register('current_password')} />
          </Field>
          <Field label="New password" htmlFor="new_password" error={passwordForm.formState.errors.new_password?.message}>
            <Input id="new_password" type="password" autoComplete="new-password" {...passwordForm.register('new_password')} />
          </Field>
          <FormError message={passwordMutation.isError ? errorMessage(passwordMutation.error) : null} />
          <div className="flex items-center gap-3">
            <Button type="submit" variant="outline" disabled={passwordMutation.isPending}>
              {passwordMutation.isPending ? 'Updating…' : 'Change password'}
            </Button>
            {passwordMutation.isSuccess ? <p className="text-sm text-muted">Password updated.</p> : null}
          </div>
        </form>
      </Card>
    </div>
  )
}
