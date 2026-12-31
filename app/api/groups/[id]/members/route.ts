import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

// Member numbers for one group, for its members only. The browser can't read
// other people's rows in `users`, because those rows hold email addresses.
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  const { data, error } = await createServiceClient()
    .from('group_members').select('user_id, users(member_number)').eq('group_id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data.some((m: any) => m.user_id === user.id)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return NextResponse.json(data.map((m: any) => ({ user_id: m.user_id, member_number: m.users?.member_number ?? null })))
}
