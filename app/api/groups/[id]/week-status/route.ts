import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// How many members have filed for a week. Counts only: members can't read
// each other's open pieces, and nothing here says who has or hasn't written.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const service = createServiceClient()
  const { data: member } = await service
    .from('group_members').select('user_id').eq('group_id', params.id).eq('user_id', user.id).maybeSingle()
  if (!member) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const week = new URL(req.url).searchParams.get('week')
  if (!week) return NextResponse.json({ error: 'Missing week' }, { status: 400 })

  const [members, filed] = await Promise.all([
    service.from('group_members').select('user_id', { count: 'exact', head: true }).eq('group_id', params.id),
    service.from('submissions').select('id', { count: 'exact', head: true })
      .eq('group_id', params.id).eq('week_id', week).eq('is_late_catchup', false),
  ])
  return NextResponse.json({ members: members.count || 0, filed: filed.count || 0 })
}
