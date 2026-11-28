export const qk = {
  me: ['me'] as const,
  teacherDashboard: ['teacher', 'dashboard'] as const,
  classrooms: ['classrooms'] as const,
  classroom: (id: string) => ['classrooms', id] as const,
  classroomInsights: (id: string) => ['classrooms', id, 'insights'] as const,
  assessments: (filters: { classroomId?: string; status?: string } = {}) =>
    ['assessments', filters] as const,
  assessment: (id: string) => ['assessments', id] as const,
  results: (id: string) => ['assessments', id, 'results'] as const,
  assessmentInsights: (id: string) => ['assessments', id, 'insights'] as const,
  evidence: (id: string) => ['submissions', id, 'evidence'] as const,
  studentDashboard: ['student', 'dashboard'] as const,
  studentClassrooms: ['student', 'classrooms'] as const,
  studentAssignments: ['student', 'assignments'] as const,
  assignment: (id: string) => ['student', 'assignments', id] as const,
  studentSubmission: (id: string) => ['student', 'submissions', id] as const,
  progress: ['student', 'progress'] as const,
}
