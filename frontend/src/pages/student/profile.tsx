import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AccountForms } from '@/features/account/forms'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import type { StudentClassroom } from '@/types/api'

export function ProfilePage() {
  useDocumentTitle('Profile')
  const { user, loading, logout } = useAuth()
  const queryClient = useQueryClient()
  const [leaving, setLeaving] = useState<StudentClassroom | null>(null)
  const rooms = useQuery({
    queryKey: qk.studentClassrooms,
    queryFn: () => api<StudentClassroom[]>('/api/student/classrooms'),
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

  if (loading || !user) return <LoadingState label="Loading profile" />

  return (
    <div className="space-y-8">
      <PageHeader title="Profile" description="Your account and the classes you have joined." />
      <AccountForms user={user} />
      <section>
        <h2 className="mb-3 text-lg font-semibold">Enrolled classrooms</h2>
        {rooms.isLoading ? <LoadingState label="Loading classrooms" /> : null}
        {rooms.isError ? <ErrorState message={errorMessage(rooms.error)} onRetry={() => void rooms.refetch()} /> : null}
        {rooms.data && rooms.data.length === 0 ? (
          <EmptyState title="No classes yet" detail="Join one from Classrooms with the code your teacher shared." />
        ) : null}
        <div className="space-y-3">
          {(rooms.data ?? []).map((room) => (
            <Card key={room.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{room.name}</p>
                <p className="text-sm text-muted">
                  {room.subject} · {room.teacher_name}
                </p>
              </div>
              <Button variant="outline" onClick={() => setLeaving(room)}>
                Leave
              </Button>
            </Card>
          ))}
        </div>
        {leave.isError ? <p className="mt-3 text-sm text-[#8C3A3A]">{errorMessage(leave.error)}</p> : null}
      </section>
      <Button variant="ghost" onClick={() => void logout()}>
        Log out
      </Button>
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
    </div>
  )
}
