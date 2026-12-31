'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Piece, PIECE_FIELDS, authorLabel, inOrder, readableBody, topPick } from '@/lib/groups/pieces'
import { usePieceActions } from '@/components/gz/usePieceActions'
import Shell from '@/components/gz/Shell'

// One piece in full. The [week] part of the address is only for show: the
// piece itself says which week it belongs to.
export default function PiecePage({ params }: { params: { id: string; week: string; submissionId: string } }) {
  const router = useRouter()
  const [userId, setUserId] = useState('')
  const [group, setGroup] = useState<any>(null)
  const [week, setWeek] = useState<any>(null)
  const [pieces, setPieces] = useState<Piece[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading')
  const { hearts, sent, toast, heart, envelope } = usePieceActions(params.id, userId)

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }
      const { data: piece, error } = await supabase
        .from('submissions').select('week_id').eq('id', params.submissionId).eq('group_id', params.id).maybeSingle()
      if (error) throw error
      if (!piece) { setState('missing'); return }
      const [{ data: grp }, { data: wk }, { data: subs, error: subErr }, { data: favs }] = await Promise.all([
        supabase.from('groups').select('*').eq('id', params.id).single(),
        supabase.from('weeks').select('*').eq('id', piece.week_id).single(),
        supabase.from('submissions').select(PIECE_FIELDS).eq('week_id', piece.week_id).eq('is_late_catchup', false),
        supabase.from('favourites').select('submission_id').eq('week_id', piece.week_id),
      ])
      if (subErr) throw subErr
      setGroup(grp); setWeek(wk); setUserId(session.user.id)
      setPieces(inOrder((subs || []) as Piece[], topPick(favs || [])))
      setState('ready')
    }
    load().catch(() => setState('failed'))
  }, [params.id, params.submissionId, router])

  const read = `/groups/${params.id}/submissions`
  const i = pieces.findIndex(p => p.id === params.submissionId)
  const piece = pieces[i]

  if (state === 'loading') return <Shell narrow><p className="soft" role="status">Loading...</p></Shell>
  if (state !== 'ready' || !piece) return (
    <Shell narrow>
      <p className={state === 'failed' ? 'err' : 'help'} role="alert">
        {state === 'failed' ? 'That piece didn’t load. Refresh to try again.' : 'That piece can’t be opened. Its week may not have closed yet.'}
      </p>
      <div className="duo"><Link className="gbtn out" href={read}>READ</Link></div>
    </Shell>
  )

  const letter = week?.letter || 'EPILOGUE'
  const back = `${read}?letter=${week?.letter || 'Epilogue'}`
  const mine = hearts[piece.week_id] === piece.id
  const to = (p?: Piece) => p && `${read}/${week.week_num}/${p.id}`
  const prev = to(pieces[i - 1]), next = to(pieces[i + 1])

  return (
    <Shell narrow>
      <div className="pnav">
        <Link href={back}>← {letter} · {pieces.length} {pieces.length === 1 ? 'PIECE' : 'PIECES'}</Link>
        <span>{i + 1} OF {pieces.length}</span>
      </div>
      <article className="piece">
        <p className="ttl">{letter} · {authorLabel(piece)}</p>
        <h1>{piece.word_title}</h1>
        <div className="prose" dangerouslySetInnerHTML={{ __html: readableBody(piece.body_html) }} />
      </article>
      <div className="pact">
        {(mine || !group?.completed_at) && (
          <button type="button" className={mine ? 'gbtn out on' : 'gbtn out'} aria-pressed={mine}
            disabled={!!group?.completed_at} onClick={() => heart(piece)}>{mine ? '♥ YOUR HEART' : '♡ HEART'}</button>
        )}
        {piece.user_id !== userId && (
          <button type="button" className={sent.has(piece.id) ? 'gbtn out on' : 'gbtn out'} disabled={sent.has(piece.id)}
            onClick={() => envelope(piece)}>{sent.has(piece.id) ? '✉ SENT' : '✉ ENVELOPE'}</button>
        )}
      </div>
      {(prev || next) && (
        <div className="duo sp">
          {prev ? <Link className="gbtn out" href={prev}>PREVIOUS</Link> : <span />}
          {next ? <Link className="gbtn out" href={next}>NEXT</Link> : <span />}
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </Shell>
  )
}
