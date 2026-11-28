import { useQuery } from '@tanstack/react-query'
import { ArrowRight, BarChart3, ClipboardList, GraduationCap, Lightbulb, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BoltMark, BulbArt, HeroBolt } from '@/components/brand'
import { ErrorState, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { formatWhen, greeting } from '@/lib/format'
import { qk } from '@/lib/query-keys'
import { useDocumentTitle } from '@/lib/title'
import { gapPhrase, humanize, initials } from '@/lib/utils'
import type { KeyInsight, TeacherDashboard } from '@/types/api'

const legendDots = ['bg-navy', 'bg-bolt', 'bg-[#7EB0FF]']

// The key insight is computed for the whole focus classroom, so open that same report.
function insightHref(insight: KeyInsight) {
  if (insight.classroom_id) return `/teacher/insights?classroom=${insight.classroom_id}`
  if (insight.assessment_id) return `/teacher/assessments/${insight.assessment_id}`
  return '/teacher/insights'
}

function Headline({ headline, concept }: { headline: string; concept: string }) {
  if (!concept) return headline
  const index = headline.toLowerCase().indexOf(concept.toLowerCase())
  if (index < 0) return headline
  return (
    <>
      {headline.slice(0, index)}
      <span className="text-[#C98500]">{headline.slice(index, index + concept.length)}</span>
      {headline.slice(index + concept.length)}
    </>
  )
}

function Donut({ demonstrated, total }: { demonstrated: number; total: number }) {
  const size = 168
  const stroke = 16
  const radius = (size - stroke) / 2
  const circ = 2 * Math.PI * radius
  const pct = Math.min(100, Math.round((demonstrated / total) * 100))
  const dash = (pct / 100) * circ
  return (
    <div className="relative h-44 w-44 shrink-0 lg:h-36 lg:w-36 xl:h-44 xl:w-44">
      <svg className="h-full w-full" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${pct} percent of concept checks demonstrated`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#E6EEF8" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#10264A"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tracking-tight text-ink">{pct}%</span>
        <span className="mt-0.5 text-center text-xs leading-4 text-muted">
          Concept
          <br />
          Mastery
        </span>
      </div>
    </div>
  )
}

export function TeacherDashboardPage() {
  useDocumentTitle('Dashboard')
  const query = useQuery({
    queryKey: qk.teacherDashboard,
    queryFn: () => api<TeacherDashboard>('/api/teacher/dashboard'),
    refetchInterval: 30_000,
  })

  if (query.isLoading) return <LoadingState label="Loading your dashboard" />
  if (query.isError || !query.data) {
    return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  }

  const data = query.data
  const hello = `${greeting()}, ${data.full_name}!`

  return (
    <div className="relative">
      <HeroBolt className="pointer-events-none absolute -right-4 -top-16 hidden h-64 w-64 sm:block" />
      <header className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl">
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl sm:leading-tight">{hello}</h1>
          <p className="mt-2 text-lg leading-relaxed text-muted">
            Let&apos;s uncover what your students <span className="underline decoration-bolt decoration-2 underline-offset-4">truly</span> understand.
          </p>
        </div>
        <Button asChild className="relative z-10 w-full shrink-0 sm:w-auto">
          <Link to="/teacher/assessments/new">
            <Plus className="h-4 w-4" />
            Create Assessment
          </Link>
        </Button>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 shrink-0 text-navy" aria-hidden />
            <h2 className="text-lg font-semibold leading-snug text-ink">Classroom Overview</h2>
          </div>
          {data.focus_classroom_name ? <p className="mt-1.5 text-sm text-muted">{data.focus_classroom_name}</p> : null}
          {data.evidence_total === 0 ? (
            <div className="py-8">
              <p className="text-lg font-semibold text-ink">No concept checks yet</p>
              <p className="mt-2 max-w-md text-sm text-muted">
                When students explain their thinking, this shows the share of concept checks with sufficient evidence. It is not a grade.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-center lg:gap-4 xl:gap-6">
                <Donut demonstrated={data.evidence_demonstrated} total={data.evidence_total} />
                {data.legend.length > 0 ? (
                  <ul className="min-w-0 flex-1 space-y-3 md:border-l md:border-line md:pl-6 lg:pl-4 xl:pl-6">
                    {data.legend.map((item, index) => (
                      <li key={`${item.label}-${index}`} className="flex items-start gap-3">
                        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${legendDots[index % legendDots.length]}`} />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-ink">{item.label}</span>
                          <span className="text-xs text-muted">
                            {item.demonstrated} of {item.assessed} demonstrated
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <p className="mt-5 text-sm text-muted">Share of concept checks with sufficient evidence. Not a grade.</p>
            </>
          )}
        </Card>

        <Card className="relative overflow-hidden lg:col-span-5">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 shrink-0 text-bolt" aria-hidden />
            <h2 className="text-lg font-semibold leading-snug text-ink">Key Insight</h2>
          </div>
          {data.key_insight ? (
            <div className="relative z-10 mt-4 max-w-sm md:pr-32 lg:pr-0 xl:pr-28">
              <p className="text-balance text-xl font-semibold leading-snug text-ink sm:text-[1.375rem]">
                <Headline headline={data.key_insight.headline} concept={data.key_insight.concept_name} />
              </p>
              <p className="mt-3 text-sm leading-relaxed text-muted">{data.key_insight.detail}</p>
              <Button asChild variant="yellow" className="mt-5">
                <Link to={insightHref(data.key_insight)}>
                  View Details
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          ) : (
            <p className="mt-6 max-w-sm text-sm leading-6 text-muted">
              A key insight will appear here after students explain their thinking.
            </p>
          )}
          <BulbArt className="pointer-events-none absolute bottom-4 right-3 hidden h-32 w-28 md:block lg:hidden xl:block" />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="p-0 lg:col-span-7">
          <div className="flex items-center justify-between gap-3 px-6 pt-6">
            <div className="flex min-w-0 items-center gap-2">
              <ClipboardList className="h-5 w-5 shrink-0 text-navy" aria-hidden />
              <h2 className="text-lg font-semibold leading-snug text-ink">Recent Assessment Results</h2>
            </div>
            <Link to="/teacher/assessments" className="link-brand inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium">
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recent_results.length === 0 ? (
            <p className="px-6 py-10 text-sm leading-relaxed text-muted">Recent results will list here after an assessment gets responses.</p>
          ) : (
            <>
              {/* The table needs room: beside the sidebar at lg the card is narrow, so the stacked list is used until xl. */}
              <div className="mt-4 hidden md:block lg:hidden xl:block">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canvas text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-6 py-3 font-medium">Assessment</th>
                      <th scope="col" className="px-3 py-3 font-medium">Date</th>
                      <th scope="col" className="px-3 py-3 font-medium">Key Findings</th>
                      <th scope="col" className="px-6 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent_results.map((result) => (
                      <tr key={result.assessment_id} className="interactive-row border-t border-line">
                        <td className="px-6 py-4">
                          <span className="flex items-center gap-2 font-medium text-ink">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-electric" />
                            {result.title}
                          </span>
                          <span className="mt-1 block pl-4 text-xs text-muted">
                            {result.classroom_name} · {result.submission_count} submitted
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-muted">{formatWhen(result.occurred_at)}</td>
                        <td className="px-3 py-4">
                          <span className="inline-flex whitespace-nowrap rounded-full bg-mist px-3 py-1 text-xs font-medium text-ink">
                            {gapPhrase(result.gap_count)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            to={`/teacher/assessments/${result.assessment_id}`}
                            className="link-brand inline-flex min-h-10 items-center gap-1 font-medium"
                          >
                            Review
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 space-y-3 px-4 pb-2 md:hidden lg:block xl:hidden">
                {data.recent_results.map((result) => (
                  <li key={result.assessment_id}>
                    <Link to={`/teacher/assessments/${result.assessment_id}`} className="block">
                      <div className="result-tile">
                        <p className="font-semibold text-ink">{result.title}</p>
                        <p className="mt-1 text-sm text-muted">
                          {result.classroom_name} · {formatWhen(result.occurred_at)}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span className="inline-flex rounded-full bg-mist px-3 py-1 text-xs font-medium text-ink">
                            {gapPhrase(result.gap_count)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-sm font-semibold text-electric">
                            Review
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          {data.recent_activity.length > 0 ? (
            <ul className="space-y-0.5 border-t border-line px-6 pb-5 pt-3 text-sm text-muted">
              {data.recent_activity.slice(0, 3).map((item) => (
                <li key={item.submission_id}>
                  <Link to={`/teacher/submissions/${item.submission_id}`} className="interactive-list-item block">
                    <span className="text-ink">{item.student_name}</span>
                    {' · '}
                    {item.assessment_title}
                    {' · '}
                    {formatWhen(item.occurred_at)}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="h-2" />
          )}
        </Card>

        <Card className="lg:col-span-5">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 shrink-0 text-navy" aria-hidden />
            <h2 className="text-lg font-semibold leading-snug text-ink">Student Example</h2>
          </div>
          {data.student_example ? (
            <div className="mt-5">
              <div className="flex items-start gap-4">
                <span
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-mist text-base font-semibold text-navy"
                  aria-hidden
                >
                  {initials(data.student_example.student_name)}
                </span>
                <div className="min-w-0">
                  <blockquote className="line-clamp-6 whitespace-pre-wrap italic leading-relaxed text-ink">
                    “{data.student_example.quote}”
                  </blockquote>
                  <p className="mt-2 text-sm text-muted">{data.student_example.student_name}</p>
                </div>
              </div>
              <p className="mt-4 inline-flex max-w-full items-start gap-2 rounded-2xl bg-[#FFF6E0] px-3 py-2 text-sm leading-snug text-ink">
                <BoltMark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-bolt" />
                <span>{humanize(data.student_example.gap_label)}</span>
              </p>
              <Link
                to={`/teacher/submissions/${data.student_example.submission_id}`}
                className="link-brand mt-4 inline-flex min-h-10 items-center text-sm font-medium"
              >
                Read the evidence
              </Link>
            </div>
          ) : (
            <p className="mt-6 text-sm leading-relaxed text-muted">
              When a response is missing an idea, an example will appear here for you to read.
            </p>
          )}
        </Card>
      </div>
    </div>
  )
}
