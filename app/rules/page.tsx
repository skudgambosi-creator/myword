import Shell from '@/components/gz/Shell'

export const metadata = { title: 'Rules · My Word' }

export default function RulesPage() {
  return (
    <Shell narrow>
      <h1 className="h1f">How My Word works</h1>
      <p className="lede">Three things to do together: a weekly writing game, a shared story, and language practice.</p>
      <section className="rules">
        <p className="ttl">THE ALPHABET PROJECT</p>
        <ol>
          <li><b>One piece a week.</b> Title it with that week&apos;s letter. Write anything, any way.</li>
          <li><b>Anonymous unless you sign.</b> Add pictures or sound if you like.</li>
          <li><b>Edit until Wednesday 23:59.</b> The close starts the next letter.</li>
          <li><b>At the close, every piece from that week opens to read,</b> here and by email.</li>
          <li><b>One heart a week,</b> for the piece you loved most.</li>
          <li><b>Envelopes.</b> Send one to tell an author, without your name, that their piece caught you. If they send one back, you each leave a clue.</li>
          <li><b>One point per letter kept.</b> Miss a week, miss a point.</li>
        </ol>
      </section>
      <section className="rules">
        <p className="ttl">LORE</p>
        <p>A shared timeline of stories, characters and places. Add a thread whenever you like.</p>
      </section>
      <section className="rules">
        <p className="ttl">TONGUES</p>
        <p>Language flashcards, at your own pace.</p>
      </section>
    </Shell>
  )
}
