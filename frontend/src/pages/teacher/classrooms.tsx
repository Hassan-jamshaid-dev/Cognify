import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, FormError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { SampleBadge } from '@/components/ui/badge'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { plural } from '@/lib/utils'
import type { Classroom } from '@/types/api'

const schema = z.object({
  name: z.string().trim().min(2, 'Use at least 2 characters.').max(160),
  description: z.string().max(2000),
  subject: z.string().trim().min(2, 'Use at least 2 characters.').max(80),
  grade_level: z.string().trim().min(1, 'Add a grade level.').max(40),
})

type Values = z.infer<typeof schema>

export function ClassroomsPage() {
  useDocumentTitle('Classrooms')
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [archiveTarget, setArchiveTarget] = useState<Classroom | null>(null)
  const query = useQuery({
    queryKey: qk.classrooms,
    queryFn: () => api<Classroom[]>('/api/classrooms'),
  })
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '', subject: '', grade_level: '' },
  })
  const create = useMutation({
    mutationFn: (values: Values) => api<Classroom>('/api/classrooms', { method: 'POST', json: values }),
    onSuccess: () => {
      form.reset()
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      void queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
  })
  const archive = useMutation({
    mutationFn: (id: string) => api(`/api/classrooms/${id}/archive`, { method: 'POST' }),
    onSuccess: () => {
      setArchiveTarget(null)
      void queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      void queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
  })

  return (
    <div>
      <PageHeader
        title="Classrooms"
        description="Create a class, share the join code, and open the room when you are ready to look closer."
        action={<Button onClick={() => setOpen(true)}>New classroom</Button>}
      />
      {query.isLoading ? <LoadingState label="Loading classrooms" /> : null}
      {query.isError ? <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} /> : null}
      {query.data && query.data.length === 0 ? (
        <EmptyState
          title="No classrooms yet"
          detail="Create one and share the join code with your students."
          action={<Button onClick={() => setOpen(true)}>Create a classroom</Button>}
        />
      ) : null}
      {query.data && query.data.length > 0 ? (
        <div className="space-y-8">
          <ClassroomGroup
            title="Active"
            rooms={query.data.filter((room) => !room.archived)}
            empty="Active classrooms will show here."
            onArchive={setArchiveTarget}
          />
          <ClassroomGroup
            title="Archived"
            rooms={query.data.filter((room) => room.archived)}
            empty="Archived classrooms stay here."
            onArchive={setArchiveTarget}
          />
        </div>
      ) : null}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) {
            form.reset()
            create.reset()
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New classroom</DialogTitle>
            <DialogDescription>Students join with the code ExplainBack creates for this room.</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
            <Field label="Name" htmlFor="room-name" error={form.formState.errors.name?.message}>
              <Input id="room-name" {...form.register('name')} />
            </Field>
            <Field label="Subject" htmlFor="room-subject" error={form.formState.errors.subject?.message}>
              <Input id="room-subject" {...form.register('subject')} />
            </Field>
            <Field label="Grade level" htmlFor="room-grade" error={form.formState.errors.grade_level?.message}>
              <Input id="room-grade" {...form.register('grade_level')} />
            </Field>
            <Field label="Description" htmlFor="room-description" error={form.formState.errors.description?.message}>
              <Textarea id="room-description" {...form.register('description')} />
            </Field>
            <FormError message={create.isError ? errorMessage(create.error) : null} />
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create classroom'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive this classroom?"
        description={archiveTarget ? `${archiveTarget.name} will move to the archived list.` : ''}
        confirmLabel="Archive"
        pending={archive.isPending}
        onConfirm={() => archiveTarget && archive.mutate(archiveTarget.id)}
        onOpenChange={(next) => {
          if (!next) setArchiveTarget(null)
        }}
      />
    </div>
  )
}

function ClassroomGroup({
  title,
  rooms,
  empty,
  onArchive,
}: {
  title: string
  rooms: Classroom[]
  empty: string
  onArchive: (room: Classroom) => void
}) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.14em] text-muted">{title}</h2>
      {rooms.length === 0 ? <p className="text-sm text-muted">{empty}</p> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {rooms.map((room) => (
          <Card key={room.id} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-semibold text-ink">{room.name}</h3>
              {room.is_demo ? <SampleBadge /> : null}
            </div>
            <p className="text-sm text-muted">
              {room.subject} · {room.grade_level}
            </p>
            {room.description ? <p className="line-clamp-3 text-sm text-ink/80">{room.description}</p> : null}
            <p className="text-sm text-muted">
              {plural(room.student_count, 'student')} · {plural(room.assessment_count, 'assessment')}
            </p>
            <p className="text-sm text-ink">
              Join code <span className="font-semibold tracking-wide">{room.join_code}</span>
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to={`/teacher/classrooms/${room.id}`}>Open</Link>
              </Button>
              {room.archived ? null : (
                <Button size="sm" variant="outline" onClick={() => onArchive(room)}>
                  Archive
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}
