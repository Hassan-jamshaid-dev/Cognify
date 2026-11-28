import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { Field } from '@/components/field'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, FormError, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select, Textarea } from '@/components/ui/input'
import { emptyInfo, infoSchema, toCreateInput, type InfoValues } from '@/features/assessment/model'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { Assessment, Classroom } from '@/types/api'

export function AssessmentNewPage() {
  useDocumentTitle('New assessment')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const rooms = useQuery({
    queryKey: qk.classrooms,
    queryFn: () => api<Classroom[]>('/api/classrooms'),
  })
  const form = useForm<InfoValues>({
    resolver: zodResolver(infoSchema),
    defaultValues: emptyInfo(),
  })
  const mutation = useMutation({
    mutationFn: (values: InfoValues) => api<Assessment>('/api/assessments', { method: 'POST', json: toCreateInput(values) }),
    onSuccess: async (assessment) => {
      await queryClient.invalidateQueries({ queryKey: ['assessments'] })
      if (assessment?.id) navigate(`/teacher/assessments/${assessment.id}/edit`, { replace: true })
    },
  })

  if (rooms.isLoading) return <LoadingState label="Loading classrooms" />
  if (rooms.isError) return <ErrorState message={errorMessage(rooms.error)} onRetry={() => void rooms.refetch()} />

  const active = (rooms.data ?? []).filter((room) => !room.archived)
  if (active.length === 0) {
    return (
      <EmptyState
        title="Create a classroom first"
        detail="An assessment belongs to a class."
        action={
          <Button asChild>
            <Link to="/teacher/classrooms">Go to classrooms</Link>
          </Button>
        }
      />
    )
  }

  return (
    <div>
      <PageHeader
        title="New assessment"
        description="Start with the task students will see. You can shape objectives and the concept model on the next screens."
      />
      <Card>
        <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <InfoFields
            form={form}
            rooms={active}
            onClassroom={(roomId) => {
              const room = active.find((item) => item.id === roomId)
              form.setValue('classroom_id', roomId, { shouldValidate: true })
              if (!room) return
              if (!form.getValues('subject')) form.setValue('subject', room.subject)
              if (!form.getValues('grade_level')) form.setValue('grade_level', room.grade_level)
            }}
          />
          <FormError message={mutation.isError ? errorMessage(mutation.error) : null} />
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating…' : 'Continue to the builder'}
          </Button>
        </form>
      </Card>
    </div>
  )
}

export function InfoFields({
  form,
  rooms,
  onClassroom,
}: {
  form: import('react-hook-form').UseFormReturn<InfoValues>
  rooms: Classroom[]
  onClassroom?: (id: string) => void
}) {
  const errors = form.formState.errors
  return (
    <>
      <Field label="Title" htmlFor="title" error={errors.title?.message}>
        <Input id="title" {...form.register('title')} />
      </Field>
      <Field label="Topic" htmlFor="topic" error={errors.topic?.message}>
        <Input id="topic" {...form.register('topic')} />
      </Field>
      <Field label="Classroom" htmlFor="classroom_id" error={errors.classroom_id?.message}>
        <Select
          id="classroom_id"
          {...form.register('classroom_id', {
            onChange: (event) => onClassroom?.(event.target.value),
          })}
        >
          <option value="">Choose a classroom</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {room.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject" htmlFor="subject" error={errors.subject?.message}>
          <Input id="subject" {...form.register('subject')} />
        </Field>
        <Field label="Grade level" htmlFor="grade_level" error={errors.grade_level?.message}>
          <Input id="grade_level" {...form.register('grade_level')} />
        </Field>
      </div>
      <Field label="Description" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" {...form.register('description')} />
      </Field>
      <Field label="Instructions for students" htmlFor="instructions" error={errors.instructions?.message}>
        <Textarea id="instructions" {...form.register('instructions')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Due date" htmlFor="due_date" error={errors.due_date?.message} hint="Optional. Leave blank if there is no due date.">
          <Input id="due_date" type="datetime-local" {...form.register('due_date')} />
        </Field>
        <Field label="Follow-up questions" htmlFor="max_follow_ups" error={errors.max_follow_ups?.message} hint="How many times ExplainBack may ask a student to say more. 0 to 3.">
          <Select id="max_follow_ups" {...form.register('max_follow_ups')}>
            <option value="0">0</option>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </Select>
        </Field>
      </div>
    </>
  )
}
