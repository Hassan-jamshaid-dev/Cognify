import { AccountForms } from '@/features/account/forms'
import { PageHeader } from '@/components/page-header'
import { LoadingState } from '@/components/states'
import { useAuth } from '@/lib/auth'
import { useDocumentTitle } from '@/lib/title'

export function SettingsPage() {
  useDocumentTitle('Settings')
  const { user, loading } = useAuth()
  if (loading || !user) return <LoadingState label="Loading settings" />
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" description="Your name is what students and the dashboard greeting use." />
      <AccountForms user={user} />
      <aside className="mt-6 border-l-2 border-bolt pl-4 text-sm leading-6 text-muted">
        AI classifications are evidence for you to review. They are not grades.
      </aside>
    </div>
  )
}
