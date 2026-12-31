'use client'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Week, weekState, closeLine, openLine, dayTime } from '@/lib/groups/weeks'
import Editor from '@/components/editor/Editor'
import Shell from '@/components/gz/Shell'

const MAX = 2000

function countWords(html: string): number {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text ? text.split(' ').length : 0
}

export default function SubmitPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isCatchup = searchParams.get('catchup') === '1'
  const catchupWeekId = searchParams.get('week')

  const [now, setNow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [group, setGroup] = useState<any>(null)
  const [week, setWeek] = useState<Week | null>(null)
  const [waiting, setWaiting] = useState<Week | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [existing, setExisting] = useState<any>(null)
  const [signed, setSigned] = useState(false)
  const [name, setName] = useState('')

  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      const [{ data: member }, { data: grp }, { data: weeks, error }] = await Promise.all([
        supabase.from('group_members').select('user_id').eq('group_id', params.id).eq('user_id', user.id).maybeSingle(),
        supabase.from('groups').select('name').eq('id', params.id).single(),
        supabase.from('weeks').select('*').eq('group_id', params.id).order('week_num', { ascending: true }),
      ])
      if (!member) { router.push('/dashboard'); return }
      if (error) throw error
      setGroup(grp)

      const state = weekState((weeks || []) as Week[], Date.now())
      const target = isCatchup
        ? ((weeks || []) as Week[]).find(w => w.id === catchupWeekId) || null
        : state.current
      setWeek(target)
      setWaiting(state.waiting)

      if (target) {
        // Always look for a filed piece, so coming back can only ever edit it
        const { data: sub, error: subErr } = await supabase
          .from('submissions').select('*')
          .eq('user_id', user.id).eq('week_id', target.id).eq('is_late_catchup', isCatchup).maybeSingle()
        if (subErr) throw subErr
        if (sub) {
          setExisting(sub)
          setTitle(sub.word_title)
          setContent(sub.body_html || '')
          setSigned(!!sub.is_signed)
          setName(sub.signed_name || '')
        }
      }
      setLoading(false)
    }
    load().catch(() => { setError('This page didn’t load. Refresh to try again.'); setLoading(false) })
  }, [params.id, isCatchup, catchupWeekId, router])

  const letter = week?.letter || ''
  const words = countWords(content)
  const home = `/groups/${params.id}`

  const save = async () => {
    if (!week) return
    setError('')
    if (!title.trim()) return setError('Your piece needs a title.')
    if (letter && title.trim()[0].toUpperCase() !== letter) return setError(`Your title needs to start with ${letter}.`)
    if (words < 5) return setError('Write at least 5 words.')
    if (words > MAX) return setError(`That runs ${words - MAX} words over the ${MAX} limit.`)
    if (signed && !name.trim()) return setError('Add the name you want to sign with, or choose anonymous.')
    if (!isCatchup && new Date(week.closes_at).getTime() <= Date.now()) {
      return setError(`${letter || 'The epilogue'} has closed, so this can’t be saved. Copy your words somewhere safe before you leave.`)
    }

    setSaving(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('You’ve been signed out. Copy your words, then sign in again.')
      const signedName = signed ? name.trim() : null

      if (isCatchup) {
        // Backfilled pieces always go through the service-role route: the
        // normal row policy checks the piece's own, long-closed week.
        const res = await fetch(`/api/groups/${params.id}/catchup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            weekId: week.id, wordTitle: title.trim(), content, wordCount: words,
            isSigned: signed, signedName,
          }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'That didn’t save.')
      } else {
        const fields = {
          word_title: title.trim(), body_html: content, word_count: words,
          is_signed: signed, signed_name: signedName,
        }
        const { data, error } = existing
          ? await supabase.from('submissions')
              .update({ ...fields, updated_at: new Date().toISOString() }).eq('id', existing.id).select('id')
          : await supabase.from('submissions')
              .insert({ ...fields, group_id: params.id, user_id: user.id, week_id: week.id, is_late_catchup: false }).select('id')
        if (error) throw error
        // Row security refuses a late edit silently: no error, no rows
        if (!data?.length) throw new Error('That didn’t save. The week may have just closed.')
      }
      router.push(isCatchup ? `${home}/collection` : home)
      router.refresh()
    } catch (e: any) {
      setError(e.message || 'That didn’t save. Try again.')
      setSaving(false)
    }
  }

  if (loading || !now) return <Shell narrow><p className="soft" role="status">Loading...</p></Shell>

  if (!week) return (
    <Shell narrow>
      <p className="ttl">{(group?.name || 'My Word').toUpperCase()}</p>
      {error ? <p className="err" role="alert">{error}</p>
        : waiting ? <><h1 className="k sm">{waiting.letter}</h1><p className="tm">{openLine(waiting, now)}</p></>
        : <p className="help">Nothing to write for just now.</p>}
      <div className="duo"><Link className="gbtn out" href={home}>BACK</Link></div>
    </Shell>
  )

  const filedAt = existing?.updated_at || existing?.submitted_at

  return (
    <Shell narrow>
      <p className="ttl">{(group?.name || '').toUpperCase()}</p>
      <div className="wtop">
        <h1 className={letter ? 'k sm' : 'k sm word'}>{letter || 'EPILOGUE'}</h1>
        <p className="tm">{isCatchup ? 'CATCHING UP · JOINS YOUR SET, SCORES NO POINT' : closeLine(week, now)}</p>
      </div>

      <label className="fld">
        <span>TITLE</span>
        <input type="text" value={title} onChange={e => setTitle(e.target.value)}
          placeholder={letter ? `Starts with ${letter}` : 'Any title you like'} />
      </label>

      <Editor content={content} onChange={setContent} groupId={params.id} />

      <div className="cnt">
        <span className={words > MAX ? 'over' : undefined}>{words} / {MAX} WORDS</span>
        <span>{filedAt ? `FILED ${dayTime(filedAt)}` : ''}</span>
      </div>

      <div className="sign">
        <span className="t11" id="sign-label">SIGN IT?</span>
        <div className="seg" role="group" aria-labelledby="sign-label">
          <button type="button" aria-pressed={!signed} onClick={() => setSigned(false)}>ANONYMOUS</button>
          <button type="button" aria-pressed={signed} onClick={() => setSigned(true)}>SIGNED</button>
        </div>
        <span className="soft">Change your mind any time before the close.</span>
      </div>
      {signed && (
        <label className="fld small">
          <span>SIGN AS</span>
          <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Any name you like" />
        </label>
      )}

      {error && <p className="err" role="alert">{error}</p>}

      <div className="duo">
        <button type="button" className="gbtn blue" disabled={saving} onClick={save}>
          {saving ? 'SAVING...' : existing ? 'SAVE' : 'SUBMIT'}
        </button>
        <Link className="gbtn out" href={isCatchup ? `${home}/collection` : home}>CANCEL</Link>
      </div>
    </Shell>
  )
}
