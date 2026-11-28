import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, FormError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatWhen } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { useState } from 'react'
import type { JoinInput, StudentClassroom } from '@/types/api'

const schema = z.object({
  code: z.string().trim().min(4, 'Enter the class code.').max(12, 'That code is too long.'),
})

type Values = z.infer<typeof schema>

export function StudentClassroomsPage() {
  useDocumentTitle('Classrooms')
  const queryClient = useQueryClient()
  const [leaving, setLeaving] = useState<StudentClassroom | null>(null)
  const query = useQuery({
    queryKey: qk.studentClassrooms,
    queryFn: () => api<StudentClassroom[]>('/api/student/classrooms'),
  })
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { code: '' } })
  const join = useMutation({
    mutationFn: (values: Values) => {
      const body: JoinInput = { code: values.code.trim() }
      return api('/api/classrooms/join', { method: 'POST', json: body })
    },
    onSuccess: async () => {
      form.reset()
      await queryClient.invalidateQueries({ queryKey: qk.studentClassrooms })
      await queryClient.invalidateQueries({ queryKey: qk.studentDashboard })
      await queryClient.invalidateQueries({ queryKey: qk.studentAssignments })
    },
  })
  const leave = useMutation({
    mutationFn: (id: string) => api(`/api/classrooms/${id}/leave`, { method: 'POST' }),
    onSuccess: async () => {
      setLeaving(null)
      await queryClient.invalidateQueries({ queryKey: qk.studentClassrooms })
      await queryClient.invalidateQueries({ queryKey: qk.studentDashboard })
      await queryClient.invalidateQueries({ queryKey: qk.studentAssignments })
      await queryClient.invalidateQueries({ queryKey: qk.progress })
    },
  })

  return (
    <div>
      <PageHeader title="Classrooms" description="Join with the code from your teacher. You can leave a class from here." />
      <Card className="mb-8">
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => join.mutate(values))}>
          <Field label="Class code" htmlFor="code" error={form.formState.errors.code?.message}>
            <Input id="code" autoCapitalize="characters" autoComplete="off" {...form.register('code')} />
          </Field>
          <FormError message={join.isError ? errorMessage(join.error) : null} />
          <Button type="submit" disabled={join.isPending}>
            {join.isPending ? 'Joining…' : 'Join classroom'}
          </Button>
          {join.isSuccess ? <p className="text-sm text-muted">You joined the class.</p> : null}
        </form>
      </Card>
      {query.isLoading ? <LoadingState label="Loading classrooms" /> : null}
      {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
      {query.data && query.data.length === 0 ? (
        <EmptyState title="No classes yet" detail="When you have a code, enter it above." />
      ) : null}
      <div className="space-y-3">
        {(query.data ?? []).map((room) => (
          <Card key={room.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">{room.name}</h2>
              <p className="text-sm text-muted">
                {room.subject} · {room.grade_level} · {room.teacher_name}
              </p>
              {room.description ? <p className="mt-2 text-sm text-ink/80">{room.description}</p> : null}
              <p className="mt-2 text-xs text-muted">Joined {formatWhen(room.joined_at)}</p>
            </div>
            <Button variant="outline" onClick={() => setLeaving(room)}>
              Leave
            </Button>
          </Card>
        ))}
      </div>
      <ConfirmDialog
        open={Boolean(leaving)}
        title="Leave this class?"
        description={leaving ? `You will leave ${leaving.name}.` : ''}
        confirmLabel="Leave class"
        pending={leave.isPending}
        onConfirm={() => leaving && leave.mutate(leaving.id)}
        onOpenChange={(open) => {
          if (!open) setLeaving(null)
        }}
      />
      {leave.isError ? <p className="mt-3 text-sm text-[#8C3A3A]">{errorMessage(leave.error)}</p> : null}
    </div>
  )
}
