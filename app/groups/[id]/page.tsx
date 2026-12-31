'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { getSeasonNumber } from '@/lib/groups/current'
import { Week, weekState, closeLine, openLine, dialPhase } from '@/lib/groups/weeks'
import { Piece, PIECE_FIELDS, authorLabel, inOrder, openingLines, topPick } from '@/lib/groups/pieces'
import Shell from '@/components/gz/Shell'
import Dial from '@/components/gz/Dial'

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

export default function GroupPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const [now, setNow] = useState(0)
  const [group, setGroup] = useState<any>(null)
  const [seasonNum, setSeasonNum] = useState(1)
  const [userId, setUserId] = useState('')
  const [weeks, setWeeks] = useState<Week[]>([])
  const [kept, setKept] = useState<Set<number>>(new Set())
  const [pieces, setPieces] = useState<Piece[]>([])
  const [top, setTop] = useState<string | null>(null)
  const [count, setCount] = useState({ members: 0, filed: 0 })
  const [archive, setArchive] = useState<'idle' | 'starting' | 'started' | 'error'>('idle')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }
      const uid = session.user.id

      const { data: member } = await supabase
        .from('group_members').select('user_id').eq('group_id', params.id).eq('user_id', uid).maybeSingle()
      if (!member) { router.push('/dashboard'); return }

      const [{ data: grp, error }, { data: wks }, { data: mine }] = await Promise.all([
        supabase.from('groups').select('*').eq('id', params.id).single(),
        supabase.from('weeks').select('*').eq('group_id', params.id).order('week_num', { ascending: true }),
        supabase.from('submissions').select('week_id').eq('user_id', uid).eq('group_id', params.id).eq('is_late_catchup', false),
      ])
      if (error || !wks) { setFailed(true); return }
      const filedIds = new Set((mine || []).map((s: any) => s.week_id))
      setKept(new Set(wks.filter((w: any) => filedIds.has(w.id)).map((w: any) => w.week_num as number)))
      setSeasonNum(await getSeasonNumber(supabase, grp))
      setWeeks(wks as Week[])
      setUserId(uid)
      setGroup(grp)
    }
    load().catch(() => setFailed(true))
  }, [params.id, router])

  const { last, current, waiting } = weekState(weeks, now)
  const lastId = last?.id
  const currentId = current?.id

  // Runs again by itself when a week closes: `now` ticks past closes_at,
  // `last` moves on, and last week's pieces load.
  const loadPieces = useCallback(async (weekId: string) => {
    const supabase = createClient()
    const [{ data: subs }, { data: favs }] = await Promise.all([
      supabase.from('submissions').select(PIECE_FIELDS).eq('week_id', weekId).eq('is_late_catchup', false),
      supabase.from('favourites').select('submission_id').eq('week_id', weekId),
    ])
    const best = topPick(favs || [])
    setTop(best)
    setPieces(inOrder((subs || []) as Piece[], best))
  }, [])

  useEffect(() => {
    if (userId && lastId) loadPieces(lastId)
  }, [userId, lastId, loadPieces])

  useEffect(() => {
    if (!userId || !currentId) return
    setCount({ members: 0, filed: 0 })
    fetch(`/api/groups/${params.id}/week-status?week=${currentId}`)
      .then(r => (r.ok ? r.json() : null)).then(c => c && setCount(c)).catch(() => {})
  }, [userId, currentId, params.id])

  const downloadAll = async () => {
    setArchive('starting')
    try {
      const res = await fetch(`/api/groups/${params.id}/export/all`, { method: 'POST' })
      setArchive(res.ok ? 'started' : 'error')
    } catch { setArchive('error') }
  }

  if (failed) return <Shell><p className="err" role="alert">The season didn&apos;t load. Refresh to try again.</p></Shell>
  if (!group || !now) return <Shell><p className="soft" role="status">Loading...</p></Shell>

  const base = `/groups/${params.id}`
  const complete = !current && !waiting
  const week = current || waiting
  const filed = !!current && kept.has(current.week_num)
  const writeHref = current?.letter ? `${base}/submit` : `${base}/collection`
  const closedNums = new Set(weeks.filter(w => last && w.week_num <= last.week_num).map(w => w.week_num))
  const keptLetters = Array.from(kept).filter(n => n <= 26).length
  const outOf = complete ? 26 : Math.min(week?.week_num || 1, 26)
  // Between Z and A for the epilogue, so no letter claims the needle
  const index = week?.letter ? week.week_num - 1 : 25.5

  return (
    <Shell>
      {complete ? (
        <section>
          <p className="ttl">{group.name.toUpperCase()}</p>
          <h1 className="k">A–Z</h1>
          <p className="tm">SEASON {seasonNum} · COMPLETE</p>
          <div className="btns">
            <Link className="gbtn blue" href={`${base}/submissions`}>READ</Link>
            <Link className="gbtn out" href={`${base}/leaderboard`}>STANDINGS</Link>
          </div>
          <p className="help" role="status">
            {archive === 'started' ? 'On its way. Check your email in a few minutes.' : (
              <button type="button" className="act" disabled={archive === 'starting'} onClick={downloadAll}>
                {archive === 'starting' ? 'SENDING...' : archive === 'error' ? 'THAT DIDN’T SEND. TRY AGAIN' : 'EMAIL ME THE FULL ARCHIVE'}
              </button>
            )}
          </p>
        </section>
      ) : (
        <section className="hero">
          <div className="dial">
            <Dial phase={current ? dialPhase(current, now) : 0} index={index} keptWeeks={kept}
              members={count.members} filed={count.filed}
              label={current
                ? `Week dial: ${current.letter ? `letter ${current.letter}` : 'the epilogue'}, ${count.filed} of ${count.members} members filed`
                : `Week dial, waiting for ${waiting!.letter}`} />
          </div>
          <div>
            <p className="ttl">{group.name.toUpperCase()}</p>
            <h1 className={week!.letter ? 'k' : 'k word'}>{week!.letter || 'EPILOGUE'}</h1>
            <p className="tm">{current ? closeLine(current, now) : openLine(waiting!, now)}</p>
            <div className="btns">
              {current && <Link className={filed ? 'gbtn out' : 'gbtn blue'} href={writeHref}>{filed ? 'EDIT' : 'WRITE'}</Link>}
              {last && <Link className={filed ? 'gbtn blue' : 'gbtn out'} href={`${base}/submissions`}>READ</Link>}
            </div>
            {!last && <p className="help">The first pieces open to read when {week!.letter} closes.</p>}
          </div>
        </section>
      )}

      {last && !complete && (
        <>
          <div className="sec">
            <span className="t11">LAST WEEK · {last.letter || 'EPILOGUE'}</span>
            {pieces.length > 0 && (
              <span className="t11 n">{pieces.length} {pieces.length === 1 ? 'PIECE' : 'PIECES'}{top && ' · TOP PICK FIRST'}</span>
            )}
          </div>
          {pieces.length === 0 ? <p className="soft">No pieces to read here yet.</p> : (
            <div className="three">
              {pieces.slice(0, 3).map(p => (
                <Link key={p.id} href={`${base}/submissions/${last.week_num}/${p.id}`}>
                  <div className="t11 n">{p.id === top ? 'TOP PICK' : authorLabel(p)}</div>
                  <h3>{p.word_title}</h3>
                  <p>{openingLines(p.body_html)}</p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      <div className="abc">
        <div className="cap">
          <span>YOUR ALPHABET</span>
          <span>{!waiting && `${keptLetters} OF ${outOf} KEPT · `}<Link href={`${base}/leaderboard`}>STANDINGS</Link></span>
        </div>
        <div className="row">
          {LETTERS.map((l, i) => {
            const n = i + 1
            const state = kept.has(n) ? 'k1' : current?.week_num === n ? 'n1' : closedNums.has(n) ? 'm1' : ''
            const word = { k1: 'kept', n1: 'this week', m1: 'missed', '': 'to come' }[state]
            return <i key={l} className={state} title={`${l}: ${word}`} role="img" aria-label={`${l}: ${word}`} />
          })}
        </div>
        <div className="ends"><span>A</span><span>Z</span></div>
      </div>
    </Shell>
  )
}
