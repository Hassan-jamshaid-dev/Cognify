import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { GuestOnly, HomeRedirect, RequireRole } from '@/components/layout/guards'
import { StudentShell } from '@/components/layout/student-shell'
import { TeacherShell } from '@/components/layout/teacher-shell'
import { Button } from '@/components/ui/button'
import { LoginPage } from '@/pages/login'
import { RegisterPage } from '@/pages/register'
import { AssessmentDetailPage } from '@/pages/teacher/assessment-detail'
import { AssessmentEditPage } from '@/pages/teacher/assessment-edit'
import { AssessmentNewPage } from '@/pages/teacher/assessment-new'
import { AssessmentsPage } from '@/pages/teacher/assessments'
import { ClassroomDetailPage } from '@/pages/teacher/classroom-detail'
import { ClassroomsPage } from '@/pages/teacher/classrooms'
import { TeacherDashboardPage } from '@/pages/teacher/dashboard'
import { EvidencePage } from '@/pages/teacher/evidence'
import { InsightsPage } from '@/pages/teacher/insights'
import { SettingsPage } from '@/pages/teacher/settings'
import { StudentAssignmentsPage } from '@/pages/student/assignments'
import { StudentClassroomsPage } from '@/pages/student/classrooms'
import { ConceptFeedbackPage } from '@/pages/student/concept-feedback'
import { AssignmentFeedbackPage } from '@/pages/student/feedback'
import { StudentHomePage } from '@/pages/student/home'
import { ProfilePage } from '@/pages/student/profile'
import { ProgressPage } from '@/pages/student/progress'
import { TakeAssignmentPage } from '@/pages/student/take'

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
      <h1 className="text-2xl font-semibold text-ink">That page is not here</h1>
      <p className="mt-2 text-muted">The address does not match a teacher or student page.</p>
      <Button asChild className="mt-6">
        <Link to="/">Go home</Link>
      </Button>
    </div>
  )
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route path="/" element={<HomeRedirect />} />
      <Route
        path="/teacher"
        element={
          <RequireRole role="teacher">
            <TeacherShell />
          </RequireRole>
        }
      >
        <Route index element={<TeacherDashboardPage />} />
        <Route path="classrooms" element={<ClassroomsPage />} />
        <Route path="classrooms/:id" element={<ClassroomDetailPage />} />
        <Route path="assessments" element={<AssessmentsPage />} />
        <Route path="assessments/new" element={<AssessmentNewPage />} />
        <Route path="assessments/:id" element={<AssessmentDetailPage />} />
        <Route path="assessments/:id/edit" element={<AssessmentEditPage />} />
        <Route path="submissions/:id" element={<EvidencePage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route
        path="/student"
        element={
          <RequireRole role="student">
            <StudentShell />
          </RequireRole>
        }
      >
        <Route index element={<StudentHomePage />} />
        <Route path="classrooms" element={<StudentClassroomsPage />} />
        <Route path="assignments" element={<StudentAssignmentsPage />} />
        <Route path="assignments/:id" element={<TakeAssignmentPage />} />
        <Route path="assignments/:id/feedback" element={<AssignmentFeedbackPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="feedback" element={<ConceptFeedbackPage />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<NotFound />} />
      <Route path="/home" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
