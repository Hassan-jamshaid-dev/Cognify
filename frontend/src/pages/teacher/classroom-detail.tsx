import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, FormError, LoadingState } from '@/components/states'
import { StatusBadge } from '@/components/status-badge'
import { SampleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input, Textarea } from '@/components/ui/input'
import { api, errorMessage } from '@/lib/api'
import { formatDate, formatWhen } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { ClassroomDetail, StudentBrief } from '@/types/api'

const schema = z.object({
  name: z.string().trim().min(2, 'Use at least 2 characters.').max(160),
  description: z.string().max(2000),
  subject: z.string().trim().min(2, 'Use at least 2 characters.').max(80),
  grade_level: z.string().trim().min(1, 'Add a grade level.').max(40),
})

type Values = z.infer<typeof schema>

export function ClassroomDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [editing, setEditing] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<StudentBrief | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const navigate = useNavigate()
  const query = useQuery({
    queryKey: qk.classroom(id),
    queryFn: () => api<ClassroomDetail>(`/api/classrooms/${id}`),
    enabled: Boolean(id),
  })
  useDocumentTitle(query.data?.name ?? 'Classroom')
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: query.data
      ? {
          name: query.data.name,
          description: query.data.description,
          subject: query.data.subject,
          grade_level: query.data.grade_level,
        }
      : undefined,
  })

  const save = useMutation({
    mutationFn: (values: Values) => api(`/api/classrooms/${id}`, { method: 'PATCH', json: values }),
    onSuccess: async () => {
      setEditing(false)
      await queryClient.invalidateQueries({ queryKey: ['classrooms'] })
    },
  })
  const archive = useMutation({
    mutationFn: () => api(`/api/classrooms/${id}/archive`, { method: 'POST' }),
    onSuccess: async () => {
      setArchiveOpen(false)
      await queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      await queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
  })
  const remove = useMutation({
    mutationFn: () => api(`/api/classrooms/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      // Leave first so this page does not refetch a classroom that no longer exists.
      setDeleteOpen(false)
      navigate('/teacher/classrooms', { replace: true })
      void queryClient.invalidateQueries({ queryKey: ['classrooms'], refetchType: 'none' })
      void queryClient.invalidateQueries({ queryKey: ['assessments'] })
      void queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
    onError: () => setDeleteOpen(false),
  })
  const removeStudent = useMutation({
    mutationFn: (studentId: string) => api(`/api/classrooms/${id}/students/${studentId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setRemoveTarget(null)
      await queryClient.invalidateQueries({ queryKey: qk.classroom(id) })
      await queryClient.invalidateQueries({ queryKey: qk.classrooms })
    },
  })

  if (query.isLoading) return <LoadingState label="Loading classroom" />
  if (query.isError || !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />

  const room = query.data

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(room.join_code)
      setCopyError('')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopyError('Copy the code manually. The browser blocked clipboard access.')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={room.archived ? 'Archived' : room.subject}
        title={room.name}
        description={`${room.subject} · ${room.grade_level}`}
        action={
          <div className="flex flex-wrap gap-2">
            {room.is_demo ? <SampleBadge /> : null}
            <Button variant="outline" onClick={() => setEditing(true)}>
              Edit details
            </Button>
            {room.archived ? null : (
              <Button variant="outline" onClick={() => setArchiveOpen(true)}>
                Archive
              </Button>
            )}
            <Button variant="ghost" onClick={() => setDeleteOpen(true)}>
              Delete
            </Button>
          </div>
        }
      />
      {archive.isError ? <p role="alert" className="mb-4 text-sm text-[#8C3A3A]">{errorMessage(archive.error)}</p> : null}
      {remove.isError ? <p role="alert" className="mb-4 text-sm text-[#8C3A3A]">{errorMessage(remove.error)}</p> : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h2 className="text-lg font-semibold text-ink">About this class</h2>
          <p className="mt-3 whitespace-pre-wrap text-ink/90">{room.description || 'No description yet.'}</p>
        </Card>
        <Card className="lg:col-span-2">
          <h2 className="text-lg font-semibold text-ink">Join code</h2>
          <p className="mt-3 font-mono text-2xl font-semibold tracking-wide text-ink">{room.join_code}</p>
          <Button className="mt-4" variant="outline" onClick={() => void copyCode()}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy code'}
          </Button>
          {copyError ? <p className="mt-2 text-sm text-[#8C3A3A]">{copyError}</p> : null}
          <p className="mt-4 text-sm text-muted">Created {formatDate(room.created_at)}</p>
        </Card>
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-ink">Students</h2>
        {room.students.length === 0 ? (
          <EmptyState title="No students yet" detail="Share the join code. Students appear here after they join." />
        ) : (
          <Card className="p-0">
            <ul>
              {room.students.map((student) => (
                <li key={student.id} className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium text-ink">{student.full_name}</p>
                    <p className="text-sm text-muted">{student.email}</p>
                    <p className="text-xs text-muted">Joined {formatWhen(student.joined_at)}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setRemoveTarget(student)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink">Assessments</h2>
          <Button asChild size="sm" variant="outline">
            <Link to={`/teacher/assessments/new`}>New assessment</Link>
          </Button>
        </div>
        {room.assessments.length === 0 ? (
          <EmptyState title="No assessments in this class" detail="Create one when you know the idea you want students to explain." />
        ) : (
          <div className="grid gap-3">
            {room.assessments.map((assessment) => (
              <Link key={assessment.id} to={`/teacher/assessments/${assessment.id}`} className="block rounded-card focus-visible:outline-none">
                <Card interactive className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-ink">{assessment.title}</p>
                    <p className="text-sm text-muted">
                      {assessment.topic} · {assessment.submission_count} submitted · Updated {formatWhen(assessment.updated_at)}
                    </p>
                  </div>
                  <StatusBadge status={assessment.status} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit classroom</DialogTitle>
          </DialogHeader>
          <form className="space-y-4" onSubmit={form.handleSubmit((values) => save.mutate(values))}>
            <Field label="Name" htmlFor="edit-name" error={form.formState.errors.name?.message}>
              <Input id="edit-name" {...form.register('name')} />
            </Field>
            <Field label="Subject" htmlFor="edit-subject" error={form.formState.errors.subject?.message}>
              <Input id="edit-subject" {...form.register('subject')} />
            </Field>
            <Field label="Grade level" htmlFor="edit-grade" error={form.formState.errors.grade_level?.message}>
              <Input id="edit-grade" {...form.register('grade_level')} />
            </Field>
            <Field label="Description" htmlFor="edit-description" error={form.formState.errors.description?.message}>
              <Textarea id="edit-description" {...form.register('description')} />
            </Field>
            <FormError message={save.isError ? errorMessage(save.error) : null} />
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove this student?"
        description={removeTarget ? `${removeTarget.full_name} will leave ${room.name}.` : ''}
        confirmLabel="Remove student"
        pending={removeStudent.isPending}
        onConfirm={() => removeTarget && removeStudent.mutate(removeTarget.id)}
        onOpenChange={(next) => {
          if (!next) setRemoveTarget(null)
        }}
      />
      {removeStudent.isError ? <p className="mt-3 text-sm text-[#8C3A3A]">{errorMessage(removeStudent.error)}</p> : null}

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this classroom?"
        description={`${room.name} will move out of the active list.`}
        confirmLabel="Archive"
        pending={archive.isPending}
        onConfirm={() => archive.mutate()}
        onOpenChange={setArchiveOpen}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this classroom?"
        description={`${room.name}, its roster, and its assessments will be removed. A classroom with student submissions cannot be deleted. Archive it instead.`}
        confirmLabel="Delete classroom"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
        onOpenChange={setDeleteOpen}
      />
    </div>
  )
}
