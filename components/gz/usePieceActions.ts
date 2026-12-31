'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Piece } from '@/lib/groups/pieces'

// Hearts (one a week) and envelopes, shared by the read and piece pages
export function usePieceActions(groupId: string, userId: string) {
  const [hearts, setHearts] = useState<Record<string, string>>({}) // week_id -> submission_id
  const [sent, setSent] = useState<Set<string>>(new Set())
  const [toast, setToast] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const say = useCallback((m: string) => {
    setToast(m)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 4000)
  }, [])

  useEffect(() => {
    if (!userId) return
    createClient().from('favourites').select('submission_id, week_id').eq('user_id', userId).eq('group_id', groupId)
      .then(({ data }) => setHearts(Object.fromEntries((data || []).map((f: any) => [f.week_id, f.submission_id]))))
    fetch('/api/envelope').then(r => (r.ok ? r.json() : [])).then((ids: string[]) => setSent(new Set(ids))).catch(() => {})
  }, [userId, groupId])

  const heart = async (p: Piece) => {
    const supabase = createClient()
    const before = hearts
    const had = hearts[p.week_id]
    const next = { ...hearts }
    if (had === p.id) delete next[p.week_id]; else next[p.week_id] = p.id
    setHearts(next)
    let failed = false
    if (had) {
      const { error } = await supabase.from('favourites').delete().eq('user_id', userId).eq('week_id', p.week_id).eq('group_id', groupId)
      failed = !!error
    }
    if (!failed && had !== p.id) {
      const { error } = await supabase.from('favourites')
        .insert({ group_id: groupId, user_id: userId, submission_id: p.id, week_id: p.week_id })
      failed = !!error
    }
    if (failed) { setHearts(before); say('Your heart didn’t save. Try again.') }
    else if (had && had !== p.id) say('Moved your heart for this week.')
  }

  const envelope = async (p: Piece) => {
    if (sent.has(p.id)) return
    setSent(s => new Set(s).add(p.id))
    try {
      const res = await fetch('/api/envelope', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: p.id }),
      })
      if (!res.ok) throw new Error()
      say((await res.json()).mutual ? '✉ You each sent one. Leave a clue in your profile.' : 'Envelope sent, without your name.')
    } catch {
      setSent(s => { const n = new Set(s); n.delete(p.id); return n })
      say('That envelope didn’t send. Try again.')
    }
  }

  return { hearts, sent, toast, heart, envelope }
}
