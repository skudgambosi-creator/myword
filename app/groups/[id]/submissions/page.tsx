'use client'
import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Week, dayMonth, weekState } from '@/lib/groups/weeks'
import { Piece, PIECE_FIELDS, authorLabel, inOrder, mediaLabel, openingLines, topPick } from '@/lib/groups/pieces'
import { usePieceActions } from '@/components/gz/usePieceActions'
import Shell from '@/components/gz/Shell'

type Tab = 'all' | 'mine' | 'hearted'
const TABS: [Tab, string][] = [['all', 'ALL'], ['mine', 'MINE'], ['hearted', 'HEARTED']]

function Read({ params }: { params: { id: string } }) {
  const router = useRouter()
  const query = useSearchParams()
  const anchor = query.get('anchor')
  const letterParam = query.get('letter')

  const [userId, setUserId] = useState('')
  const [group, setGroup] = useState<any>(null)
  const [closed, setClosed] = useState<Week[]>([])
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [weekId, setWeekId] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [pieces, setPieces] = useState<Piece[] | null>(null)
  const [top, setTop] = useState<string | null>(null)
  const { hearts, sent, toast, heart, envelope } = usePieceActions(params.id, userId)

  useEffect(() => {
    const load = async () => {
      // Old links: ?view=read&anchor=<piece>
      if (anchor) { router.replace(`/groups/${params.id}/submissions/piece/${anchor}`); return }
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }
      const { data: member } = await supabase
        .from('group_members').select('user_id').eq('group_id', params.id).eq('user_id', session.user.id).maybeSingle()
      if (!member) { router.push('/dashboard'); return }
      const [{ data: grp }, { data: weeks, error }] = await Promise.all([
        supabase.from('groups').select('*').eq('id', params.id).single(),
        supabase.from('weeks').select('*').eq('group_id', params.id).order('week_num', { ascending: true }),
      ])
      if (error) throw error
      const state = weekState((weeks || []) as Week[], Date.now())
      const asked = state.closed.find(w => (w.letter || 'Epilogue').toLowerCase() === letterParam?.toLowerCase())
      setGroup(grp)
      setClosed(state.closed)
      setWeekId((asked || state.last)?.id || '')
      setUserId(session.user.id)
      setLoaded(true)
    }
    load().catch(() => setFailed(true))
  }, [params.id, anchor, letterParam, router])

  const heartedIds = useMemo(() => Object.values(hearts).sort().join(','), [hearts])
  const heartKey = tab === 'hearted' ? heartedIds : ''

  useEffect(() => {
    if (!userId || !weekId) return
    let stale = false
    const load = async () => {
      const supabase = createClient()
      const base = supabase.from('submissions').select(PIECE_FIELDS).eq('group_id', params.id).eq('is_late_catchup', false)
      if (tab === 'all') {
        const [{ data, error }, { data: favs }] = await Promise.all([
          base.eq('week_id', weekId),
          supabase.from('favourites').select('submission_id').eq('week_id', weekId),
        ])
        if (error) throw error
        const best = topPick(favs || [])
        if (!stale) { setTop(best); setPieces(inOrder((data || []) as Piece[], best)) }
        return
      }
      const ids = heartKey ? heartKey.split(',') : []
      const { data, error } = tab === 'mine'
        ? await base.eq('user_id', userId).in('week_id', closed.map(w => w.id))
        : ids.length ? await base.in('id', ids) : { data: [], error: null }
      if (error) throw error
      const num = (p: any) => closed.find(w => w.id === p.week_id)?.week_num || 0
      if (!stale) { setTop(null); setPieces(((data || []) as Piece[]).sort((a, b) => num(a) - num(b))) }
    }
    load().catch(() => !stale && setFailed(true))
    return () => { stale = true }
  }, [userId, weekId, tab, heartKey, closed, params.id])

  const pick = (t: Tab, w = weekId) => {
    if (t === tab && w === weekId) return
    setPieces(null); setTab(t); setWeekId(w)
  }

  if (failed) return <Shell narrow><p className="err" role="alert">The pieces didn&apos;t load. Refresh to try again.</p></Shell>
  if (!loaded) return <Shell narrow><p className="soft" role="status">Loading...</p></Shell>

  const name = (group?.name || '').toUpperCase()
  const week = closed.find(w => w.id === weekId)
  if (!week) return (
    <Shell narrow>
      <p className="ttl">{name}</p>
      <p className="help">Nothing to read yet. The first pieces open when A closes.</p>
      <div className="duo"><Link className="gbtn out" href={`/groups/${params.id}`}>BACK</Link></div>
    </Shell>
  )

  const latest = closed[closed.length - 1]
  const when = !group?.completed_at && week.id === latest.id ? 'LAST WEEK' : `CLOSED ${dayMonth(week.closes_at)}`
  const n = pieces?.length || 0
  const anon = (pieces || []).filter(p => !p.is_signed).length
  const total = pieces ? `${n} ${n === 1 ? 'PIECE' : 'PIECES'}` : '...'
  const summary = tab === 'all'
    ? [when, total, anon ? `${anon} ANONYMOUS` : ''].filter(Boolean).join(' · ')
    : `${total} · ${tab === 'mine' ? 'YOURS, ALL SEASON' : 'YOUR HEARTS, ALL SEASON'}`
  const big = tab === 'all' ? week.letter || 'EPILOGUE' : 'A–Z'

  return (
    <Shell narrow>
      <p className="ttl">{name}</p>
      <div className="rhead">
        <h1 className={big === 'EPILOGUE' ? 'k sm word' : 'k sm'}>{big}</h1>
        <div>
          <p className="t11">{summary}</p>
          <div className="tabs" role="group" aria-label="Show">
            {TABS.map(([t, label]) => (
              <button key={t} type="button" aria-pressed={tab === t} onClick={() => pick(t)}>{label}</button>
            ))}
          </div>
        </div>
      </div>
      <p className="help">
        One heart a week, for the piece you loved most. An envelope tells an author, without your name, that
        their piece caught you. If they send one back, you each leave a clue.
      </p>
      <nav className="jump" aria-label="Weeks">
        {closed.map(w => (
          <button key={w.id} type="button" title={w.letter || 'Epilogue'} aria-label={w.letter || 'Epilogue'}
            aria-current={tab === 'all' && w.id === weekId} onClick={() => pick('all', w.id)}>{w.letter || '·'}</button>
        ))}
      </nav>

      <div className="pcs" aria-live="polite">
        {!pieces && <p className="soft">Loading...</p>}
        {pieces && n === 0 && (
          <p className="soft">
            {tab === 'mine' ? 'Your pieces gather here once their week closes.'
              : tab === 'hearted' ? 'The pieces you heart gather here.'
              : 'No pieces to read here yet.'}
          </p>
        )}
        {(pieces || []).map(p => {
          const w = closed.find(x => x.id === p.week_id)
          const mine = hearts[p.week_id] === p.id
          const meta = [
            tab !== 'all' && (w?.letter || 'EPILOGUE'), p.id === top && 'TOP PICK', authorLabel(p), mediaLabel(p.body_html),
          ].filter(Boolean).join(' · ')
          return (
            <article key={p.id} className="pc">
              <Link href={`/groups/${params.id}/submissions/${w?.week_num || 'piece'}/${p.id}`}>
                <h3>{p.word_title}</h3>
                <p>{openingLines(p.body_html, 320)}</p>
              </Link>
              <div className="meta">
                <span>{meta}</span>
                <span className="acts">
                  {(mine || !group?.completed_at) && (
                    <button type="button" className={mine ? 'on' : ''} aria-pressed={mine}
                      disabled={!!group?.completed_at} onClick={() => heart(p)}>{mine ? '♥ YOUR HEART' : '♡ HEART'}</button>
                  )}
                  {p.user_id !== userId && (
                    <button type="button" className={sent.has(p.id) ? 'on' : ''} disabled={sent.has(p.id)}
                      onClick={() => envelope(p)}>{sent.has(p.id) ? '✉ SENT' : '✉ ENVELOPE'}</button>
                  )}
                </span>
              </div>
            </article>
          )
        })}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </Shell>
  )
}

export default function SubmissionsPage({ params }: { params: { id: string } }) {
  return <Suspense><Read params={params} /></Suspense>
}
