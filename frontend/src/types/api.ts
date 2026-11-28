export type UserRole = 'teacher' | 'student'
export type AssessmentStatus = 'draft' | 'published' | 'closed'
export type SubmissionStatus = 'awaiting_follow_up' | 'completed'
export type EvidenceStatus = 'demonstrated' | 'incomplete' | 'misconception' | 'uncertain'
export type ClaimClassification = 'supported' | 'partial' | 'contradicted' | 'unrelated'
export type RelationType = 'prerequisite' | 'related' | 'contrasts'

export type User = {
  id: string
  full_name: string
  email: string
  role: UserRole
  is_demo: boolean
}

export type RegisterInput = {
  full_name: string
  email: string
  password: string
  role: UserRole
}

export type LoginInput = {
  email: string
  password: string
}

export type ProfileInput = {
  full_name: string
}

export type PasswordInput = {
  current_password: string
  new_password: string
}

export type ClassroomInput = {
  name: string
  description: string
  subject: string
  grade_level: string
}

export type ClassroomUpdate = {
  name?: string
  description?: string
  subject?: string
  grade_level?: string
}

export type JoinInput = {
  code: string
}

export type StudentBrief = {
  id: string
  full_name: string
  email: string
  joined_at: string
}

export type AssessmentBrief = {
  id: string
  title: string
  status: AssessmentStatus
  topic: string
  due_date: string | null
  submission_count: number
  updated_at: string
}

export type Classroom = {
  id: string
  name: string
  description: string
  subject: string
  grade_level: string
  join_code: string
  archived: boolean
  is_demo: boolean
  student_count: number
  assessment_count: number
  created_at: string
}

export type ClassroomDetail = Classroom & {
  students: StudentBrief[]
  assessments: AssessmentBrief[]
}

export type Concept = {
  id: string
  key: string
  name: string
  description: string
  expected_explanation: string
  strong_indicators: string[]
  partial_indicators: string[]
  probe_question: string
  probe_reason: string
  position: number
  objective_id: string | null
}

export type Relationship = {
  id: string
  from_key: string
  to_key: string
  relation: RelationType
  description: string
}

export type Misconception = {
  id: string
  key: string
  concept_key: string | null
  name: string
  description: string
  indicators: string[]
  intervention: string
}

export type Question = {
  id: string
  prompt: string
  position: number
  concept_keys: string[]
}

export type Objective = {
  id: string
  text: string
  position: number
}

export type Assessment = {
  id: string
  classroom_id: string
  classroom_name: string
  title: string
  description: string
  subject: string
  topic: string
  grade_level: string
  instructions: string
  due_date: string | null
  status: AssessmentStatus
  max_follow_ups: number
  criteria: string[]
  is_demo: boolean
  created_at: string
  updated_at: string
  published_at: string | null
  objectives: Objective[]
  concepts: Concept[]
  relationships: Relationship[]
  misconceptions: Misconception[]
  questions: Question[]
  submission_count: number
  enrolled_count: number
}

export type AssessmentSummary = {
  id: string
  classroom_id: string
  classroom_name: string
  title: string
  topic: string
  status: AssessmentStatus
  due_date: string | null
  updated_at: string
  submission_count: number
  enrolled_count: number
  is_demo: boolean
}

export type AssessmentInput = {
  title: string
  description: string
  classroom_id: string
  subject: string
  topic: string
  grade_level: string
  instructions: string
  due_date: string | null
  max_follow_ups: number
}

export type AssessmentUpdate = {
  title?: string
  description?: string
  classroom_id?: string
  subject?: string
  topic?: string
  grade_level?: string
  instructions?: string
  due_date?: string | null
  max_follow_ups?: number
  clear_due_date?: boolean
}

export type ObjectivesInput = {
  objectives: string[]
}

export type ConceptInput = {
  key: string
  name: string
  description: string
  expected_explanation: string
  strong_indicators: string[]
  partial_indicators: string[]
  probe_question: string
  probe_reason: string
  objective_index: number | null
}

export type RelationshipInput = {
  from_key: string
  to_key: string
  relation: RelationType
  description: string
}

export type MisconceptionInput = {
  key: string
  concept_key: string | null
  name: string
  description: string
  indicators: string[]
  intervention: string
}

export type QuestionInput = {
  prompt: string
  concept_keys: string[]
}

export type ConceptModelInput = {
  concepts: ConceptInput[]
  relationships: RelationshipInput[]
  misconceptions: MisconceptionInput[]
  questions: QuestionInput[]
  criteria: string[]
}

export type GeneratedModel = {
  assessment: Assessment
  warning: string
  provider: string
}

export type ResponseInput = {
  text: string
}

export type FeedbackItem = {
  concept_name: string
  message: string
}

export type Feedback = {
  demonstrated: FeedbackItem[]
  needs_explanation: FeedbackItem[]
  revisit: FeedbackItem[]
  next_steps: string[]
  closing: string
}

/** The API sends role as a string: "question", "follow_up", or "student". */
export type TranscriptItem = {
  role: string
  text: string
  pending: boolean
}

export type StudentQuestion = {
  id: string
  prompt: string
}

export type AssignmentSummary = {
  assessment_id: string
  classroom_id: string
  classroom_name: string
  title: string
  topic: string
  due_date: string | null
  /** "not_started", "closed" (closed before the student started), or a SubmissionStatus. */
  status: string
  submission_id: string | null
  is_demo: boolean
}

export type AssignmentDetail = {
  assessment_id: string
  classroom_name: string
  title: string
  topic: string
  instructions: string
  due_date: string | null
  questions: StudentQuestion[]
  submission_id: string | null
  submission_status: SubmissionStatus | null
  transcript: TranscriptItem[]
  feedback: Feedback | null
}

export type SubmissionState = {
  submission_id: string
  assessment_id: string
  title: string
  status: SubmissionStatus
  transcript: TranscriptItem[]
  feedback: Feedback | null
  warning: string
}

export type Claim = {
  id: string
  text: string
  concept_name: string | null
  classification: ClaimClassification
  evidence: string
}

export type Review = {
  corrected_status: EvidenceStatus | null
  note: string
  flagged: boolean
}

export type Evaluation = {
  id: string
  concept_name: string
  status: EvidenceStatus
  effective_status: EvidenceStatus
  reasoning: string
  evidence_summary: string
  misconception_name: string | null
  round_number: number
  review: Review | null
}

export type FollowUp = {
  id: string
  prompt: string
  reason: string
  concept_name: string | null
  answer: string | null
}

export type Evidence = {
  submission_id: string
  assessment_id: string
  assessment_title: string
  student_id: string
  student_name: string
  status: SubmissionStatus
  warning: string
  provider: string
  prompt_version: string
  model_name: string
  started_at: string
  completed_at: string | null
  responses: TranscriptItem[]
  follow_ups: FollowUp[]
  claims: Claim[]
  evaluations: Evaluation[]
  feedback: Feedback | null
}

export type ReviewInput = {
  flagged: boolean
  corrected_status: EvidenceStatus | null
  note: string
  clear_correction: boolean
}

export type ParticipationRow = {
  student_id: string
  student_name: string
  /** "not_started" or a SubmissionStatus. */
  status: string
  submission_id: string | null
  completed_at: string | null
}

export type AssessmentResults = {
  assessment_id: string
  title: string
  enrolled_count: number
  started_count: number
  completed_count: number
  participants: ParticipationRow[]
}

export type ExampleQuote = {
  student_name: string
  quote: string
  status: EvidenceStatus
  submission_id: string
}

export type ConceptInsight = {
  concept_id: string
  concept_name: string
  description: string
  assessed_count: number
  demonstrated: number
  incomplete: number
  misconception: number
  uncertain: number
  finding: string
  intervention: string
  examples: ExampleQuote[]
}

export type Pattern = {
  key: string
  name: string
  description: string
  count: number
  intervention: string
  examples: ExampleQuote[]
}

export type InsightReport = {
  classroom_id: string | null
  assessment_id: string | null
  headline: string | null
  detail: string | null
  focus_concept_name: string | null
  concepts: ConceptInsight[]
  patterns: Pattern[]
}

export type LegendItem = {
  label: string
  demonstrated: number
  assessed: number
}

export type KeyInsight = {
  headline: string
  detail: string
  concept_name: string
  classroom_id: string | null
  assessment_id: string | null
}

export type RecentResult = {
  assessment_id: string
  title: string
  classroom_name: string
  occurred_at: string
  gap_count: number
  submission_count: number
}

export type StudentExample = {
  student_name: string
  quote: string
  gap_label: string
  submission_id: string
  assessment_id: string
}

export type ActivityItem = {
  student_name: string
  assessment_title: string
  occurred_at: string
  submission_id: string
}

export type TeacherDashboard = {
  full_name: string
  classroom_count: number
  student_count: number
  open_assessment_count: number
  evidence_total: number
  evidence_demonstrated: number
  focus_classroom_name: string | null
  legend: LegendItem[]
  key_insight: KeyInsight | null
  recent_results: RecentResult[]
  student_example: StudentExample | null
  recent_activity: ActivityItem[]
}

export type StudentClassroom = {
  id: string
  name: string
  description: string
  subject: string
  grade_level: string
  teacher_name: string
  joined_at: string
}

export type StudentDashboard = {
  full_name: string
  classrooms: StudentClassroom[]
  pending: AssignmentSummary[]
  completed: AssignmentSummary[]
  revisit: FeedbackItem[]
}

export type Progress = {
  completed: AssignmentSummary[]
  demonstrated: FeedbackItem[]
  revisit: FeedbackItem[]
}
