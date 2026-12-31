import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// The envelope tables have row security on and no policies, so the browser
// can't touch them. These routes check who is asking, then use the service role.

// Which pieces has this member already sent an envelope for?
export async function GET() {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  const { data, error } = await createServiceClient()
    .from('envelopes').select('submission_id').eq('from_user_id', user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json((data || []).map((e: any) => e.submission_id))
}

export async function POST(req: NextRequest) {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const { submission_id } = await req.json()
  if (!submission_id) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const service = createServiceClient()

  // Author and group come from the piece itself, never from the request
  const { data: piece } = await service
    .from('submissions').select('user_id, group_id, weeks(closes_at)').eq('id', submission_id).maybeSingle()
  const closes = (piece?.weeks as any)?.closes_at
  if (!piece || !closes || new Date(closes) > new Date()) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const { data: member } = await service
    .from('group_members').select('user_id').eq('group_id', piece.group_id).eq('user_id', user.id).maybeSingle()
  if (!member) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  if (piece.user_id === user.id) {
    return NextResponse.json({ error: 'Cannot send envelope to yourself' }, { status: 400 })
  }

  const { error } = await service.from('envelopes').upsert(
    { from_user_id: user.id, to_user_id: piece.user_id, submission_id, group_id: piece.group_id },
    { onConflict: 'from_user_id,submission_id' }
  )
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Has the author already sent one back?
  const { data: mutual } = await service
    .from('envelopes').select('id')
    .eq('from_user_id', piece.user_id).eq('to_user_id', user.id).eq('group_id', piece.group_id)
    .limit(1).maybeSingle()

  if (mutual) {
    const [a, b] = [user.id, piece.user_id].sort()
    // ignoreDuplicates: a second envelope must not disturb clues already left
    const { error: mErr } = await service.from('envelope_mutuals').upsert(
      { user_a_id: a, user_b_id: b, group_id: piece.group_id },
      { onConflict: 'user_a_id,user_b_id,group_id', ignoreDuplicates: true }
    )
    if (mErr) return NextResponse.json({ error: mErr.message }, { status: 500 })
  }
  return NextResponse.json({ mutual: !!mutual })
}
