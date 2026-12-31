'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { fetchAllRows } from '@/lib/supabase/fetchAll'
import Nav from '@/components/layout/Nav'


export default function LeaderboardPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [entries, setEntries] = useState<any[]>([])
  const [weeksElapsed, setWeeksElapsed] = useState(0)

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }

      const { data: membership } = await supabase
        .from('group_members').select('*')
        .eq('group_id', params.id).eq('user_id', session.user.id).single()
      if (!membership) { router.push('/dashboard'); return }

      // Numbers only, from the server: `users` rows also hold email addresses
      const res = await fetch(`/api/groups/${params.id}/members`)
      const members: { user_id: string; member_number: number | null }[] = res.ok ? await res.json() : []
      // scores gets a row per member per week regardless of hit or miss, so
      // it outgrows Supabase's per-request row cap long before the other
      // tables here do (see lib/supabase/fetchAll.ts) — page through it
      // rather than trusting a single .select() to return everything.
      const scores = await fetchAllRows<any>((from, to) =>
        supabase.from('scores').select('*').eq('group_id', params.id).order('id').range(from, to)
      )
      const { data: weeks } = await supabase
        .from('weeks').select('*').eq('group_id', params.id)

      const now = new Date()
      // The epilogue (letter-less week) isn't scored, so it doesn't count
      // toward "weeks elapsed" or the streak either.
      const revealedWeeks = (weeks || []).filter((w: any) => w.letter && w.revealed_at && new Date(w.revealed_at) < now)
      setWeeksElapsed(revealedWeeks.length)

      const sortedWeeks = [...revealedWeeks].sort((a: any, b: any) => b.week_num - a.week_num)

      const leaderboard = (members || []).map((m: any) => {
        const userScores = scores.filter((s: any) => s.user_id === m.user_id)
        const total = userScores.reduce((sum: number, s: any) => sum + s.score, 0)
        let streak = 0
        for (const week of sortedWeeks) {
          const s = userScores.find((sc: any) => sc.week_id === week.id)
          if (s && s.score === 1 && !s.is_late) streak++
          else break
        }
        return { name: `Member #${m.member_number ?? '?'}`, total, streak, userId: m.user_id }
      }).sort((a: any, b: any) => b.total - a.total || b.streak - a.streak)

      setEntries(leaderboard)
      setLoading(false)
    }
    init()
  }, [])

  if (loading) return (
    <div style={{ minHeight: '100vh' }}>
      <Nav />
      <div style={{ padding: '40px', fontSize: 13, color: '#999' }}>Loading...</div>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Nav />

      <main className="page-main">

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', alignItems: 'center', marginBottom: 24 }}>
          <div>
            <Link href={`/groups/${params.id}`} className="pill-hover" style={{ fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              GO BACK
            </Link>
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 400, color: '#C85A5A', letterSpacing: '0.15em', textTransform: 'uppercase', margin: 0, textAlign: 'center', fontFamily: 'inherit' }}>
            LEADERBOARD
          </h1>
          <div />
        </div>

        {weeksElapsed === 0 ? (
          <div style={{ border: '1px solid #ccc', padding: '40px', textAlign: 'center', fontSize: 13, color: '#666', letterSpacing: '0.05em' }}>
            The leaderboard will appear after the first week's reveal on Wednesday.
          </div>
        ) : (
          <div style={{ border: '1px solid #000', overflow: 'hidden' }}>
            {entries.map((entry, i) => (
              <div key={entry.userId} style={{
                display: 'flex', alignItems: 'center',
                padding: '12px 20px', gap: 12,
                borderBottom: i < entries.length - 1 ? '1px solid #e0e0e0' : 'none',
              }}>
                <span style={{ flex: 1, fontSize: 13, letterSpacing: '0.05em' }}>{entry.name}</span>
                <span style={{ border: '1px solid #000', padding: '2px 10px', fontSize: 12, letterSpacing: '0.05em', minWidth: 64, textAlign: 'center' }}>
                  {entry.total}/{weeksElapsed}
                </span>
                {entry.streak > 0 ? (
                  <span style={{ border: '1px solid #000', padding: '2px 10px', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    STREAK
                  </span>
                ) : (
                  <span style={{ border: '1px solid transparent', padding: '2px 10px', fontSize: 11, minWidth: 60 }} />
                )}
              </div>
            ))}
          </div>
        )}
      </main>

    </div>
  )
}
