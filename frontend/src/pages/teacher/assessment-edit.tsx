import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Field } from '@/components/field'
import { FormError } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select, Textarea } from '@/components/ui/input'
import { InfoFields } from '@/pages/teacher/assessment-new'
import {
  blankConcept,
  blankMisconception,
  emptyInfo,
  emptyModel,
  infoFromAssessment,
  infoSchema,
  modelFromAssessment,
  modelSchema,
  objectiveSchema,
  toConceptModel,
  toUpdateInput,
  type InfoValues,
  type ModelValues,
  type ObjectiveValues,
} from '@/features/assessment/model'
import { api, errorMessage } from '@/lib/api'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { cn } from '@/lib/utils'
import type { Assessment, Classroom, GeneratedModel, ObjectivesInput } from '@/types/api'
import { ErrorState, LoadingState } from '@/components/states'

const stepNames = ['Information', 'Objectives', 'Concept model', 'Questions', 'Review']

function clampStep(value: string | null) {
  const number = Number(value || '1')
  if (!Number.isInteger(number)) return 1
  return Math.min(5, Math.max(1, number))
}

function arrayMessage(error: unknown) {
  if (!error || typeof error !== 'object') return undefined
  if ('message' in error && typeof error.message === 'string') return error.message
  if ('root' in error && error.root && typeof error.root === 'object' && 'message' in error.root) {
    const message = (error.root as { message?: unknown }).message
    return typeof message === 'string' ? message : undefined
  }
  return undefined
}

export function AssessmentEditPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const step = clampStep(params.get('step'))
  const [notice, setNotice] = useState<{ warning: string; provider: string } | null>(null)
  const [confirmGenerate, setConfirmGenerate] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const assessmentQuery = useQuery({
    queryKey: qk.assessment(id),
    queryFn: () => api<Assessment>(`/api/assessments/${id}`),
    enabled: Boolean(id),
  })
  const rooms = useQuery({
    queryKey: qk.classrooms,
    queryFn: () => api<Classroom[]>('/api/classrooms'),
  })
  useDocumentTitle(assessmentQuery.data ? `Edit ${assessmentQuery.data.title}` : 'Edit assessment')

  const infoForm = useForm<InfoValues>({ resolver: zodResolver(infoSchema), defaultValues: emptyInfo() })
  const objectiveForm = useForm<ObjectiveValues>({
    resolver: zodResolver(objectiveSchema),
    defaultValues: { objectives: [] },
  })
  const modelForm = useForm<ModelValues>({ resolver: zodResolver(modelSchema), defaultValues: emptyModel() })
  const objectives = useFieldArray({ control: objectiveForm.control, name: 'objectives' })
  const concepts = useFieldArray({ control: modelForm.control, name: 'concepts' })
  const relationships = useFieldArray({ control: modelForm.control, name: 'relationships' })
  const misconceptions = useFieldArray({ control: modelForm.control, name: 'misconceptions' })
  const questions = useFieldArray({ control: modelForm.control, name: 'questions' })

  useEffect(() => {
    const raw = sessionStorage.getItem(`explainback:generator:${id}`)
    if (!raw) return
    try {
      const parsed = JSON.parse(raw) as { warning?: string; provider?: string }
      setNotice({ warning: parsed.warning ?? '', provider: parsed.provider ?? '' })
    } catch {
      sessionStorage.removeItem(`explainback:generator:${id}`)
    }
  }, [id])

  const hydratedId = useRef<string | null>(null)
  useEffect(() => {
    const assessment = assessmentQuery.data
    if (!assessment || hydratedId.current === assessment.id) return
    hydratedId.current = assessment.id
    infoForm.reset(infoFromAssessment(assessment))
    objectiveForm.reset({
      objectives: [...assessment.objectives].sort((a, b) => a.position - b.position).map((item) => ({ text: item.text })),
    })
    modelForm.reset(modelFromAssessment(assessment))
  }, [assessmentQuery.data, infoForm, modelForm, objectiveForm])

  function setStep(next: number) {
    setParams({ step: String(next) }, { replace: true })
  }

  async function refreshAssessment() {
    await queryClient.invalidateQueries({ queryKey: qk.assessment(id) })
    await queryClient.invalidateQueries({ queryKey: ['assessments'] })
    await queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
  }

  const saveInfoMutation = useMutation({
    mutationFn: (values: InfoValues) => api<Assessment>(`/api/assessments/${id}`, { method: 'PATCH', json: toUpdateInput(values) }),
    onSuccess: refreshAssessment,
  })
  const saveObjectivesMutation = useMutation({
    mutationFn: (values: ObjectiveValues) => {
      const body: ObjectivesInput = { objectives: values.objectives.map((item) => item.text.trim()) }
      return api<Assessment>(`/api/assessments/${id}/objectives`, { method: 'PUT', json: body })
    },
    onSuccess: refreshAssessment,
  })
  const saveModelMutation = useMutation({
    mutationFn: (values: ModelValues) =>
      api<Assessment>(`/api/assessments/${id}/concept-model`, { method: 'PUT', json: toConceptModel(values) }),
    onSuccess: refreshAssessment,
  })
  const generateMutation = useMutation({
    mutationFn: () => api<GeneratedModel>(`/api/assessments/${id}/generate-concept-model`, { method: 'POST' }),
    onSuccess: async (result) => {
      modelForm.reset(modelFromAssessment(result.assessment))
      queryClient.setQueryData(qk.assessment(id), result.assessment)
      const next = { warning: result.warning ?? '', provider: result.provider ?? '' }
      setNotice(next)
      try {
        sessionStorage.setItem(`explainback:generator:${id}`, JSON.stringify(next))
      } catch {
        // The warning still shows for this visit if storage is blocked.
      }
      await refreshAssessment()
    },
  })
  const publishMutation = useMutation({
    mutationFn: () => api(`/api/assessments/${id}/publish`, { method: 'POST' }),
    onSuccess: async () => {
      await refreshAssessment()
      navigate(`/teacher/assessments/${id}`)
    },
  })
  const closeMutation = useMutation({
    mutationFn: () => api(`/api/assessments/${id}/close`, { method: 'POST' }),
    onSuccess: async () => {
      await refreshAssessment()
      navigate(`/teacher/assessments/${id}`)
    },
  })
  const deleteMutation = useMutation({
    mutationFn: () => api(`/api/assessments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      // Leave first so this page does not refetch a draft that no longer exists.
      setConfirmDelete(false)
      navigate('/teacher/assessments', { replace: true })
      void queryClient.invalidateQueries({ queryKey: ['assessments'], refetchType: 'none' })
      void queryClient.invalidateQueries({ queryKey: ['classrooms'] })
      void queryClient.invalidateQueries({ queryKey: qk.teacherDashboard })
    },
    onError: () => setConfirmDelete(false),
  })

  async function saveInfo() {
    const valid = await infoForm.trigger()
    if (!valid) {
      setStep(1)
      return false
    }
    try {
      await saveInfoMutation.mutateAsync(infoForm.getValues())
      return true
    } catch {
      setStep(1)
      return false
    }
  }

  async function saveObjectives() {
    const valid = await objectiveForm.trigger()
    if (!valid) {
      setStep(2)
      return false
    }
    try {
      await saveObjectivesMutation.mutateAsync(objectiveForm.getValues())
      return true
    } catch {
      setStep(2)
      return false
    }
  }

  async function saveModel() {
    if (objectiveForm.formState.isDirty) {
      const saved = await saveObjectives()
      if (!saved) return false
    }
    const parsed = modelSchema.safeParse(modelForm.getValues())
    if (!parsed.success) {
      await modelForm.trigger()
      const onQuestions = parsed.error.issues.every((issue) => issue.path[0] === 'questions')
      setStep(onQuestions ? 4 : 3)
      return false
    }
    try {
      await saveModelMutation.mutateAsync(parsed.data)
      return true
    } catch {
      return false
    }
  }

  async function continueFromConcepts() {
    const values = modelForm.getValues()
    const parsed = modelSchema.safeParse(values)
    if (!parsed.success) {
      const conceptIssues = parsed.error.issues.filter((issue) => issue.path[0] !== 'questions')
      if (conceptIssues.length > 0) {
        await modelForm.trigger()
        return
      }
      setStep(4)
      await modelForm.trigger()
      return
    }
    const saved = await saveModel()
    if (saved) setStep(4)
  }

  async function publish() {
    const infoOk = await saveInfo()
    if (!infoOk) return
    const modelOk = await saveModel()
    if (!modelOk) return
    publishMutation.mutate()
  }

  async function requestGenerate() {
    const filled = objectiveForm.getValues().objectives.some((item) => item.text.trim())
    if (!filled) {
      setStep(2)
      await objectiveForm.trigger()
      return
    }
    if (modelForm.getValues().concepts.length > 0) {
      setConfirmGenerate(true)
      return
    }
    const saved = await saveObjectives()
    if (saved) generateMutation.mutate()
  }

  if (assessmentQuery.isLoading) return <LoadingState label="Loading the draft" />
  if (assessmentQuery.isError || !assessmentQuery.data) {
    return <ErrorState message={errorMessage(assessmentQuery.error)} onRetry={() => void assessmentQuery.refetch()} />
  }

  const assessment = assessmentQuery.data
  if (assessment.status !== 'draft') {
    return (
      <Card>
        <h1 className="text-2xl font-semibold text-ink">{assessment.title}</h1>
        <p className="mt-2 text-muted">
          This assessment is {assessment.status}. Published and closed assessments stay as they were when students saw them.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to={`/teacher/assessments/${assessment.id}`}>Back to assessment</Link>
          </Button>
          {assessment.status === 'published' ? (
            <Button onClick={() => closeMutation.mutate()} disabled={closeMutation.isPending}>
              {closeMutation.isPending ? 'Closing…' : 'Close assessment'}
            </Button>
          ) : null}
        </div>
        <FormError message={closeMutation.isError ? errorMessage(closeMutation.error) : null} />
      </Card>
    )
  }

  const roomOptions = (rooms.data ?? []).filter((room) => !room.archived || room.id === assessment.classroom_id)
  const conceptWatch = modelForm.watch('concepts')
  const objectiveWatch = objectiveForm.watch('objectives')
  const infoPreview = infoForm.watch()
  const modelPreview = modelForm.watch()
  const conceptKeys = conceptWatch.map((concept) => concept.key).filter(Boolean)

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-electric">Draft</p>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">{assessment.title || 'Untitled assessment'}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Saving stores this draft on the server. A refresh brings back the last saved version.
          </p>
        </div>
        <Button asChild variant="ghost">
          <Link to={`/teacher/assessments/${id}`}>View assessment</Link>
        </Button>
      </div>

      <ol className="mb-6 flex gap-2 overflow-x-auto pb-1">
        {stepNames.map((name, index) => {
          const number = index + 1
          const active = step === number
          return (
            <li key={name}>
              <button
                type="button"
                onClick={() => setStep(number)}
                className={cn(
                  'min-h-10 whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium transition-colors duration-200',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric/50 focus-visible:ring-offset-2',
                  active ? 'bg-navy text-white' : 'bg-white text-muted hover:bg-mist hover:text-ink',
                )}
              >
                {number}. {name}
              </button>
            </li>
          )
        })}
      </ol>

      {step === 1 ? (
        <Card>
          <form
            className="space-y-4"
            onSubmit={infoForm.handleSubmit(async () => {
              const saved = await saveInfo()
              if (saved) setStep(2)
            })}
          >
            <h2 className="text-lg font-semibold">Information</h2>
            <InfoFields form={infoForm} rooms={roomOptions} />
            <FormError message={saveInfoMutation.isError ? errorMessage(saveInfoMutation.error) : null} />
            <Button type="submit" disabled={saveInfoMutation.isPending}>
              {saveInfoMutation.isPending ? 'Saving…' : 'Save and continue'}
            </Button>
          </form>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <form
            className="space-y-4"
            onSubmit={objectiveForm.handleSubmit(async () => {
              const saved = await saveObjectives()
              if (saved) setStep(3)
            })}
          >
            <h2 className="text-lg font-semibold">Learning objectives</h2>
            <p className="text-sm text-muted">Add the ideas students should be able to explain. You can attach concepts to these in the next step.</p>
            {arrayMessage(objectiveForm.formState.errors.objectives) ? (
              <FormError message={arrayMessage(objectiveForm.formState.errors.objectives)} />
            ) : null}
            <div className="space-y-3">
              {objectives.fields.map((field, index) => (
                <div key={field.id} className="flex flex-col gap-2 sm:flex-row">
                  <div className="flex-1">
                    <label className="sr-only" htmlFor={`objective-${index}`}>
                      Objective {index + 1}
                    </label>
                    <Input
                      id={`objective-${index}`}
                      {...objectiveForm.register(`objectives.${index}.text`)}
                      aria-invalid={Boolean(objectiveForm.formState.errors.objectives?.[index]?.text)}
                    />
                    {objectiveForm.formState.errors.objectives?.[index]?.text ? (
                      <p className="mt-1 text-sm text-[#8C3A3A]">{objectiveForm.formState.errors.objectives[index]?.text?.message}</p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => objectives.move(index, index - 1)} disabled={index === 0}>
                      Up
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => objectives.move(index, index + 1)}
                      disabled={index === objectives.fields.length - 1}
                    >
                      Down
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => objectives.remove(index)}>
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" onClick={() => objectives.append({ text: '' })}>
              Add objective
            </Button>
            <FormError message={saveObjectivesMutation.isError ? errorMessage(saveObjectivesMutation.error) : null} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="submit" disabled={saveObjectivesMutation.isPending}>
                {saveObjectivesMutation.isPending ? 'Saving…' : 'Save and continue'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Concept model</h2>
            <p className="text-sm text-muted">
              Generate a starting model from the objectives, then edit concepts, indicators, probes, misconceptions, and interventions. This does not publish the assessment.
            </p>
            <Button type="button" onClick={() => void requestGenerate()} disabled={generateMutation.isPending || saveObjectivesMutation.isPending}>
              {generateMutation.isPending ? 'Generating…' : conceptWatch.length ? 'Generate again' : 'Generate concept model'}
            </Button>
            <FormError message={generateMutation.isError ? errorMessage(generateMutation.error) : null} />
            {notice?.provider ? <p className="text-sm text-muted">Generated with {notice.provider}.</p> : null}
            {notice?.warning ? (
              <div className="rounded-2xl border border-line bg-[#FFF6E0] px-4 py-3 text-sm text-ink">{notice.warning}</div>
            ) : null}
          </Card>

          {arrayMessage(modelForm.formState.errors.concepts) ? <FormError message={arrayMessage(modelForm.formState.errors.concepts)} /> : null}

          {concepts.fields.map((field, index) => {
            const errors = modelForm.formState.errors.concepts?.[index]
            return (
              <Card key={field.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Concept {index + 1}</h3>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => concepts.move(index, index - 1)} disabled={index === 0}>
                      Up
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => concepts.move(index, index + 1)} disabled={index === concepts.fields.length - 1}>
                      Down
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => concepts.remove(index)}>
                      Remove
                    </Button>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Name" htmlFor={`concept-name-${index}`} error={errors?.name?.message}>
                    <Input id={`concept-name-${index}`} {...modelForm.register(`concepts.${index}.name`)} />
                  </Field>
                  <Field label="Key" htmlFor={`concept-key-${index}`} error={errors?.key?.message} hint="Used to link questions and misconceptions.">
                    <Input id={`concept-key-${index}`} {...modelForm.register(`concepts.${index}.key`)} />
                  </Field>
                </div>
                <Field label="Description" htmlFor={`concept-description-${index}`} error={errors?.description?.message}>
                  <Textarea id={`concept-description-${index}`} {...modelForm.register(`concepts.${index}.description`)} />
                </Field>
                <Field label="Expected explanation" htmlFor={`concept-expected-${index}`} error={errors?.expected_explanation?.message}>
                  <Textarea id={`concept-expected-${index}`} {...modelForm.register(`concepts.${index}.expected_explanation`)} />
                </Field>
                <Field label="Strong indicators" htmlFor={`concept-strong-${index}`} hint="One indicator per line." error={errors?.strong_indicators_text?.message}>
                  <Textarea id={`concept-strong-${index}`} {...modelForm.register(`concepts.${index}.strong_indicators_text`)} />
                </Field>
                <Field label="Partial indicators" htmlFor={`concept-partial-${index}`} hint="One indicator per line." error={errors?.partial_indicators_text?.message}>
                  <Textarea id={`concept-partial-${index}`} {...modelForm.register(`concepts.${index}.partial_indicators_text`)} />
                </Field>
                <Field label="Probe question" htmlFor={`concept-probe-${index}`} error={errors?.probe_question?.message}>
                  <Textarea id={`concept-probe-${index}`} {...modelForm.register(`concepts.${index}.probe_question`)} />
                </Field>
                <Field label="Why this probe" htmlFor={`concept-reason-${index}`} error={errors?.probe_reason?.message}>
                  <Textarea id={`concept-reason-${index}`} {...modelForm.register(`concepts.${index}.probe_reason`)} />
                </Field>
                <Field label="Linked objective" htmlFor={`concept-objective-${index}`} error={errors?.objective_index?.message}>
                  <Select id={`concept-objective-${index}`} {...modelForm.register(`concepts.${index}.objective_index`)}>
                    <option value="">No linked objective</option>
                    {objectiveWatch.map((objective, objectiveIndex) => (
                      <option key={`${field.id}-objective-${objectiveIndex}`} value={String(objectiveIndex)}>
                        {objective.text || `Objective ${objectiveIndex + 1}`}
                      </option>
                    ))}
                  </Select>
                </Field>
              </Card>
            )
          })}

          <Button
            type="button"
            variant="outline"
            onClick={() => concepts.append(blankConcept(conceptKeys))}
          >
            Add concept
          </Button>

          <Card className="space-y-4">
            <h3 className="font-semibold">Relationships</h3>
            {relationships.fields.map((field, index) => (
              <div key={field.id} className="grid gap-3 border-b border-line pb-4 last:border-b-0 md:grid-cols-4">
                <Select aria-label="From concept" {...modelForm.register(`relationships.${index}.from_key`)}>
                  <option value="">From</option>
                  {conceptKeys.map((key) => (
                    <option key={`from-${field.id}-${key}`} value={key}>
                      {key}
                    </option>
                  ))}
                </Select>
                <Select aria-label="Relation" {...modelForm.register(`relationships.${index}.relation`)}>
                  <option value="prerequisite">prerequisite</option>
                  <option value="related">related</option>
                  <option value="contrasts">contrasts</option>
                </Select>
                <Select aria-label="To concept" {...modelForm.register(`relationships.${index}.to_key`)}>
                  <option value="">To</option>
                  {conceptKeys.map((key) => (
                    <option key={`to-${field.id}-${key}`} value={key}>
                      {key}
                    </option>
                  ))}
                </Select>
                <Button type="button" variant="ghost" onClick={() => relationships.remove(index)}>
                  Remove
                </Button>
                <Input className="md:col-span-4" placeholder="Description" aria-label="Relationship description" {...modelForm.register(`relationships.${index}.description`)} />
                {modelForm.formState.errors.relationships?.[index]?.from_key ? (
                  <p className="text-sm text-[#8C3A3A] md:col-span-4">{modelForm.formState.errors.relationships[index]?.from_key?.message}</p>
                ) : null}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                relationships.append({
                  from_key: conceptKeys[0] ?? '',
                  to_key: conceptKeys[1] ?? conceptKeys[0] ?? '',
                  relation: 'related',
                  description: '',
                })
              }
              disabled={conceptKeys.length === 0}
            >
              Add relationship
            </Button>
          </Card>

          <Card className="space-y-4">
            <h3 className="font-semibold">Misconceptions and interventions</h3>
            {misconceptions.fields.map((field, index) => {
              const errors = modelForm.formState.errors.misconceptions?.[index]
              return (
                <div key={field.id} className="space-y-3 border-b border-line pb-4 last:border-b-0">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Name" htmlFor={`mis-${index}-name`} error={errors?.name?.message}>
                      <Input id={`mis-${index}-name`} {...modelForm.register(`misconceptions.${index}.name`)} />
                    </Field>
                    <Field label="Key" htmlFor={`mis-${index}-key`} error={errors?.key?.message}>
                      <Input id={`mis-${index}-key`} {...modelForm.register(`misconceptions.${index}.key`)} />
                    </Field>
                  </div>
                  <Field label="Concept" htmlFor={`mis-${index}-concept`} error={errors?.concept_key?.message}>
                    <Select id={`mis-${index}-concept`} {...modelForm.register(`misconceptions.${index}.concept_key`)}>
                      <option value="">Not tied to one concept</option>
                      {conceptKeys.map((key) => (
                        <option key={`${field.id}-${key}`} value={key}>
                          {key}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Description" htmlFor={`mis-${index}-description`} error={errors?.description?.message}>
                    <Textarea id={`mis-${index}-description`} {...modelForm.register(`misconceptions.${index}.description`)} />
                  </Field>
                  <Field label="Indicators" htmlFor={`mis-${index}-indicators`} hint="One per line." error={errors?.indicators_text?.message}>
                    <Textarea id={`mis-${index}-indicators`} {...modelForm.register(`misconceptions.${index}.indicators_text`)} />
                  </Field>
                  <Field label="Intervention" htmlFor={`mis-${index}-intervention`} error={errors?.intervention?.message}>
                    <Textarea id={`mis-${index}-intervention`} {...modelForm.register(`misconceptions.${index}.intervention`)} />
                  </Field>
                  <Button type="button" variant="ghost" size="sm" onClick={() => misconceptions.remove(index)}>
                    Remove misconception
                  </Button>
                </div>
              )
            })}
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                misconceptions.append(blankMisconception(modelForm.getValues().misconceptions.map((item) => item.key)))
              }
            >
              Add misconception
            </Button>
          </Card>

          <Card>
            <Field label="Success criteria" htmlFor="criteria" hint="One criterion per line. Optional." error={modelForm.formState.errors.criteria_text?.message}>
              <Textarea id="criteria" {...modelForm.register('criteria_text')} />
            </Field>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button type="button" variant="outline" onClick={() => void saveModel()} disabled={saveModelMutation.isPending}>
              {saveModelMutation.isPending ? 'Saving…' : 'Save concept model'}
            </Button>
            <Button type="button" onClick={() => void continueFromConcepts()}>
              Continue to questions
            </Button>
          </div>
          <FormError message={saveModelMutation.isError ? errorMessage(saveModelMutation.error) : null} />
        </div>
      ) : null}

      {step === 4 ? (
        <div className="space-y-4">
          <Card>
            <h2 className="text-lg font-semibold">Questions</h2>
            <p className="mt-2 text-sm text-muted">Students see these prompts. One explanation covers the questions you list.</p>
            {arrayMessage(modelForm.formState.errors.questions) ? (
              <div className="mt-3">
                <FormError message={arrayMessage(modelForm.formState.errors.questions)} />
              </div>
            ) : null}
          </Card>
          {questions.fields.map((field, index) => (
            <Card key={field.id} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Question {index + 1}</h3>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => questions.move(index, index - 1)} disabled={index === 0}>
                    Up
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => questions.move(index, index + 1)} disabled={index === questions.fields.length - 1}>
                    Down
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => questions.remove(index)}>
                    Remove
                  </Button>
                </div>
              </div>
              <Field label="Prompt" htmlFor={`question-${index}`} error={modelForm.formState.errors.questions?.[index]?.prompt?.message}>
                <Textarea id={`question-${index}`} {...modelForm.register(`questions.${index}.prompt`)} />
              </Field>
              <fieldset>
                <legend className="text-sm font-medium text-ink">Concepts this question asks about</legend>
                <div className="mt-2 space-y-2">
                  {conceptKeys.length === 0 ? <p className="text-sm text-muted">Add concepts before linking them.</p> : null}
                  {conceptKeys.map((key) => {
                    const selected = modelForm.watch(`questions.${index}.concept_keys`).includes(key)
                    return (
                      <label key={`${field.id}-${key}`} className="flex min-h-11 items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-navy"
                          checked={selected}
                          onChange={() => {
                            const current = modelForm.getValues(`questions.${index}.concept_keys`)
                            const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
                            modelForm.setValue(`questions.${index}.concept_keys`, next, { shouldDirty: true })
                          }}
                        />
                        {key}
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            </Card>
          ))}
          <Button type="button" variant="outline" onClick={() => questions.append({ prompt: '', concept_keys: [] })}>
            Add question
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button
              type="button"
              onClick={() =>
                void (async () => {
                  const saved = await saveModel()
                  if (saved) setStep(5)
                })()
              }
              disabled={saveModelMutation.isPending}
            >
              {saveModelMutation.isPending ? 'Saving…' : 'Save and review'}
            </Button>
          </div>
          <FormError message={saveModelMutation.isError ? errorMessage(saveModelMutation.error) : null} />
        </div>
      ) : null}

      {step === 5 ? (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold">Review</h2>
            <p className="text-sm text-muted">
              {infoPreview.title} · {infoPreview.topic} · {roomOptions.find((room) => room.id === infoPreview.classroom_id)?.name}
            </p>
            <p className="whitespace-pre-wrap text-sm text-ink/90">{infoPreview.instructions || 'No extra instructions.'}</p>
            <div>
              <h3 className="text-sm font-semibold">Objectives</h3>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {objectiveWatch.filter((item) => item.text.trim()).map((item, index) => (
                  <li key={`${item.text}-${index}`}>{item.text}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-semibold">Concepts</h3>
              <ul className="mt-2 space-y-2 text-sm">
                {modelPreview.concepts.map((concept) => (
                  <li key={concept.key}>
                    <span className="font-medium">{concept.name || concept.key}</span>
                    <span className="text-muted"> · {concept.key}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
          <Card className="bg-canvas">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Student preview</p>
            <p className="mt-4 text-sm text-muted">{infoPreview.instructions || 'No extra instructions.'}</p>
            <div className="mt-5 space-y-4">
              {modelPreview.questions.length === 0 ? <p className="text-ink">No question yet.</p> : null}
              {modelPreview.questions.map((question, index) => (
                <p key={`${question.prompt}-${index}`} className="text-2xl font-semibold leading-snug text-ink">
                  {question.prompt || 'Empty prompt'}
                </p>
              ))}
            </div>
            <div className="mt-6 rounded-2xl border border-dashed border-line bg-white px-4 py-6 text-sm text-muted">
              Students write their explanation here.
            </div>
            <p className="mt-3 text-sm text-muted">Preview only. This does not send anything to the model.</p>
          </Card>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep(4)}>
              Back
            </Button>
            <Button type="button" variant="outline" onClick={() => void saveModel()} disabled={saveModelMutation.isPending}>
              {saveModelMutation.isPending ? 'Saving…' : 'Save draft'}
            </Button>
            <Button type="button" onClick={() => void publish()} disabled={publishMutation.isPending}>
              {publishMutation.isPending ? 'Publishing…' : 'Publish'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)}>
              Delete draft
            </Button>
          </div>
          <FormError message={publishMutation.isError ? errorMessage(publishMutation.error) : null} />
          <FormError message={saveModelMutation.isError ? errorMessage(saveModelMutation.error) : null} />
          <FormError message={deleteMutation.isError ? errorMessage(deleteMutation.error) : null} />
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmGenerate}
        title="Generate again?"
        description="This replaces the concepts, questions, misconceptions, and relationships on this draft."
        confirmLabel="Generate again"
        pending={generateMutation.isPending}
        onOpenChange={setConfirmGenerate}
        onConfirm={() =>
          void (async () => {
            const saved = await saveObjectives()
            if (!saved) {
              setConfirmGenerate(false)
              return
            }
            generateMutation.mutate(undefined, { onSettled: () => setConfirmGenerate(false) })
          })()
        }
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete this draft?"
        description="The draft and its concept model will be removed."
        confirmLabel="Delete draft"
        pending={deleteMutation.isPending}
        onOpenChange={setConfirmDelete}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  )
}
