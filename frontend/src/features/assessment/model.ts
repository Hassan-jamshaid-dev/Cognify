import { z } from 'zod'
import { toDatetimeLocal } from '@/lib/format'
import { joinLines, slugKey, splitLines } from '@/lib/utils'
import type { Assessment, AssessmentInput, AssessmentUpdate, ConceptModelInput } from '@/types/api'

export const infoSchema = z.object({
  title: z.string().trim().min(3, 'Use at least 3 characters.').max(200),
  description: z.string().max(2000),
  classroom_id: z.string().uuid('Choose a classroom.'),
  subject: z
    .string()
    .trim()
    .max(80)
    .refine((value) => value.length === 0 || value.length >= 2, 'Use at least 2 characters.'),
  topic: z.string().trim().min(2, 'Use at least 2 characters.').max(160),
  grade_level: z.string().trim().max(40),
  instructions: z.string().max(2000),
  due_date: z.string(),
  max_follow_ups: z.enum(['0', '1', '2', '3']),
})

export type InfoValues = z.infer<typeof infoSchema>

export const objectiveSchema = z.object({
  objectives: z
    .array(
      z.object({
        text: z.string().trim().min(1, 'Write this objective or remove it.').max(1000, 'Use 1000 characters or fewer.'),
      }),
    )
    .min(1, 'Add at least one learning objective.')
    .max(12),
})

export type ObjectiveValues = z.infer<typeof objectiveSchema>

const lineList = (max: number, label: string) =>
  z.string().refine((value) => splitLines(value).length <= max, `${label} can include up to ${max} lines.`)

export const modelSchema = z
  .object({
    concepts: z
      .array(
        z.object({
          key: z.string().trim().min(1, 'Add a key.').max(80),
          name: z.string().trim().min(2, 'Use at least 2 characters.').max(160),
          description: z.string().max(2000),
          expected_explanation: z.string().max(2000),
          strong_indicators_text: lineList(24, 'Strong indicators'),
          partial_indicators_text: lineList(24, 'Partial indicators'),
          probe_question: z.string().max(500),
          probe_reason: z.string().max(500),
          objective_index: z.string(),
        }),
      )
      .min(1, 'Add at least one concept.')
      .max(12),
    relationships: z
      .array(
        z.object({
          from_key: z.string().min(1, 'Choose a concept.'),
          to_key: z.string().min(1, 'Choose a concept.'),
          relation: z.enum(['prerequisite', 'related', 'contrasts']),
          description: z.string().max(500),
        }),
      )
      .max(24),
    misconceptions: z
      .array(
        z.object({
          key: z.string().trim().min(1, 'Add a key.').max(80),
          concept_key: z.string(),
          name: z.string().trim().min(2, 'Use at least 2 characters.').max(160),
          description: z.string().max(2000),
          indicators_text: lineList(24, 'Indicators'),
          intervention: z.string().max(2000),
        }),
      )
      .max(12),
    questions: z
      .array(
        z.object({
          prompt: z.string().trim().min(8, 'Use at least 8 characters.').max(1000),
          concept_keys: z.array(z.string()),
        }),
      )
      .min(1, 'Add at least one question.')
      .max(8),
    criteria_text: lineList(8, 'Criteria'),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>()
    value.concepts.forEach((concept, index) => {
      if (seen.has(concept.key)) {
        ctx.addIssue({ code: 'custom', message: 'Concept keys must be unique.', path: ['concepts', index, 'key'] })
      }
      seen.add(concept.key)
      if (concept.objective_index !== '' && !Number.isInteger(Number(concept.objective_index))) {
        ctx.addIssue({ code: 'custom', message: 'Choose an objective.', path: ['concepts', index, 'objective_index'] })
      }
    })
    const misconceptionKeys = new Set<string>()
    value.misconceptions.forEach((item, index) => {
      if (misconceptionKeys.has(item.key)) {
        ctx.addIssue({ code: 'custom', message: 'Misconception keys must be unique.', path: ['misconceptions', index, 'key'] })
      }
      misconceptionKeys.add(item.key)
      if (item.concept_key && !seen.has(item.concept_key)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Choose a concept from this model.',
          path: ['misconceptions', index, 'concept_key'],
        })
      }
    })
    value.relationships.forEach((item, index) => {
      if (!seen.has(item.from_key) || !seen.has(item.to_key)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Use concept keys from this model.',
          path: ['relationships', index, 'from_key'],
        })
      }
    })
    value.questions.forEach((question, index) => {
      if (question.concept_keys.some((key) => !seen.has(key))) {
        ctx.addIssue({
          code: 'custom',
          message: 'A question links to a missing concept.',
          path: ['questions', index, 'prompt'],
        })
      }
    })
  })

export type ModelValues = z.infer<typeof modelSchema>

export function emptyInfo(): InfoValues {
  return {
    title: '',
    description: '',
    classroom_id: '',
    subject: '',
    topic: '',
    grade_level: '',
    instructions: '',
    due_date: '',
    max_follow_ups: '1',
  }
}

export function infoFromAssessment(assessment: Assessment): InfoValues {
  const follow = String(assessment.max_follow_ups)
  const maxFollow: InfoValues['max_follow_ups'] =
    follow === '0' || follow === '1' || follow === '2' || follow === '3' ? follow : '1'
  return {
    title: assessment.title,
    description: assessment.description ?? '',
    classroom_id: assessment.classroom_id,
    subject: assessment.subject ?? '',
    topic: assessment.topic,
    grade_level: assessment.grade_level ?? '',
    instructions: assessment.instructions ?? '',
    due_date: toDatetimeLocal(assessment.due_date),
    max_follow_ups: maxFollow,
  }
}

export function toCreateInput(values: InfoValues): AssessmentInput {
  return {
    title: values.title.trim(),
    description: values.description,
    classroom_id: values.classroom_id,
    subject: values.subject.trim(),
    topic: values.topic.trim(),
    grade_level: values.grade_level.trim(),
    instructions: values.instructions,
    due_date: values.due_date ? new Date(values.due_date).toISOString() : null,
    max_follow_ups: Number(values.max_follow_ups),
  }
}

export function toUpdateInput(values: InfoValues): AssessmentUpdate {
  return {
    title: values.title.trim(),
    description: values.description,
    classroom_id: values.classroom_id,
    subject: values.subject.trim(),
    topic: values.topic.trim(),
    grade_level: values.grade_level.trim(),
    instructions: values.instructions,
    due_date: values.due_date ? new Date(values.due_date).toISOString() : null,
    clear_due_date: values.due_date === '',
    max_follow_ups: Number(values.max_follow_ups),
  }
}

export function emptyModel(): ModelValues {
  return { concepts: [], relationships: [], misconceptions: [], questions: [], criteria_text: '' }
}

export function modelFromAssessment(assessment: Assessment): ModelValues {
  const objectiveIndex = new Map(assessment.objectives.map((objective, index) => [objective.id, String(index)]))
  const concepts = [...assessment.concepts].sort((a, b) => a.position - b.position)
  const questions = [...assessment.questions].sort((a, b) => a.position - b.position)
  return {
    concepts: concepts.map((concept) => ({
      key: concept.key,
      name: concept.name,
      description: concept.description ?? '',
      expected_explanation: concept.expected_explanation ?? '',
      strong_indicators_text: joinLines(concept.strong_indicators ?? []),
      partial_indicators_text: joinLines(concept.partial_indicators ?? []),
      probe_question: concept.probe_question ?? '',
      probe_reason: concept.probe_reason ?? '',
      objective_index: concept.objective_id ? (objectiveIndex.get(concept.objective_id) ?? '') : '',
    })),
    relationships: assessment.relationships.map((item) => ({
      from_key: item.from_key,
      to_key: item.to_key,
      relation: item.relation,
      description: item.description ?? '',
    })),
    misconceptions: assessment.misconceptions.map((item) => ({
      key: item.key,
      concept_key: item.concept_key ?? '',
      name: item.name,
      description: item.description ?? '',
      indicators_text: joinLines(item.indicators ?? []),
      intervention: item.intervention ?? '',
    })),
    questions: questions.map((question) => ({
      prompt: question.prompt,
      concept_keys: question.concept_keys ?? [],
    })),
    criteria_text: joinLines(assessment.criteria ?? []),
  }
}

export function toConceptModel(values: ModelValues): ConceptModelInput {
  return {
    concepts: values.concepts.map((concept) => ({
      key: concept.key.trim(),
      name: concept.name.trim(),
      description: concept.description,
      expected_explanation: concept.expected_explanation,
      strong_indicators: splitLines(concept.strong_indicators_text),
      partial_indicators: splitLines(concept.partial_indicators_text),
      probe_question: concept.probe_question,
      probe_reason: concept.probe_reason,
      objective_index: concept.objective_index === '' ? null : Number(concept.objective_index),
    })),
    relationships: values.relationships.map((item) => ({
      from_key: item.from_key,
      to_key: item.to_key,
      relation: item.relation,
      description: item.description,
    })),
    misconceptions: values.misconceptions.map((item) => ({
      key: item.key.trim(),
      concept_key: item.concept_key || null,
      name: item.name.trim(),
      description: item.description,
      indicators: splitLines(item.indicators_text),
      intervention: item.intervention,
    })),
    questions: values.questions.map((question) => ({
      prompt: question.prompt.trim(),
      concept_keys: question.concept_keys,
    })),
    criteria: splitLines(values.criteria_text),
  }
}

export function blankConcept(existing: string[]): ModelValues['concepts'][number] {
  return {
    key: slugKey('concept', existing),
    name: '',
    description: '',
    expected_explanation: '',
    strong_indicators_text: '',
    partial_indicators_text: '',
    probe_question: '',
    probe_reason: '',
    objective_index: '',
  }
}

export function blankMisconception(existing: string[]): ModelValues['misconceptions'][number] {
  return {
    key: slugKey('idea', existing),
    concept_key: '',
    name: '',
    description: '',
    indicators_text: '',
    intervention: '',
  }
}
