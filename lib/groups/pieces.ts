export type Piece = {
  id: string
  user_id: string
  week_id: string
  word_title: string
  body_html: string | null
  is_signed: boolean
  signed_name: string | null
}

// No users(*) join on purpose: author details never reach the browser.
export const PIECE_FIELDS = 'id, user_id, week_id, word_title, body_html, is_signed, signed_name'

export const authorLabel = (p: Piece) =>
  p.is_signed && p.signed_name ? `BY ${p.signed_name.toUpperCase()}` : 'ANONYMOUS'

export function openingLines(html: string | null, max = 220): string {
  const text = (html || '')
    .replace(/<br\s*\/?>|<\/(p|li|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim()
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, '') + '…' : text
}

export const mediaLabel = (html: string | null) => [
  /<img[\s>]/i.test(html || '') ? 'PICTURE' : '',
  /<audio[\s>]/i.test(html || '') ? 'SOUND' : '',
].filter(Boolean).join(' · ')

// Audio without preload="none" fetches on every page view, which is what
// caused the Supabase egress spike.
export const readableBody = (html: string | null) => (html || '')
  .replace(/<audio(?![^>]*\bpreload=)/gi, '<audio preload="none"')
  .replace(/<img(?![^>]*\bloading=)/gi, '<img loading="lazy"')

// submission_id with the most hearts, or null when nobody has voted
export function topPick(favs: { submission_id: string }[]): string | null {
  const n: Record<string, number> = {}
  for (const f of favs) n[f.submission_id] = (n[f.submission_id] || 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null
}

export const inOrder = (pieces: Piece[], top: string | null) =>
  [...pieces].sort((a, b) =>
    (a.id === top ? -1 : b.id === top ? 1 : 0) || a.word_title.localeCompare(b.word_title) || a.id.localeCompare(b.id))
