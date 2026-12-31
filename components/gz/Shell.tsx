'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import FeedbackWidget from '@/components/FeedbackWidget'
import './gz.css'

// Masthead, page and footer for the redesigned pages. Older pages keep
// components/layout/Nav until they move over.
export default function Shell({ narrow, children }: { narrow?: boolean; children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    if (document.documentElement.getAttribute('data-theme') === 'dark') setTheme('dark')
    fetch('/api/envelope/mutuals')
      .then(r => (r.ok ? r.json() : []))
      .then((m: any[]) => setWaiting(m.some(x => !x.my_clue)))
      .catch(() => {})
  }, [])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.setAttribute('data-theme', next)
    try { localStorage.setItem('myword-theme', next) } catch {}
  }

  const signOut = async () => {
    await createClient().auth.signOut()
    window.location.href = '/'
  }

  return (
    <div className="gz">
      <div className={narrow ? 'wrap nar' : 'wrap'}>
        <header className="mast">
          <div className="l">
            <Link className="act" href="/profile" title={waiting ? 'An envelope is waiting for your clue' : undefined}>
              PROFILE{waiting && ' ✉'}
            </Link>
            <span className="hide-s"><FeedbackWidget className="act" /></span>
          </div>
          <Link className="c" href="/dashboard"><i />MY WORD<i /></Link>
          <div className="r">
            <Link className="act" href="/rules">? RULES</Link>
            <button className="act hide-s" type="button" onClick={signOut}>SIGN OUT</button>
            <button className="act" type="button" onClick={toggle}
              aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}>
              {theme === 'dark' ? '☀' : '☾'}
            </button>
          </div>
        </header>
        <main>{children}</main>
        <footer className="foot">
          <Link className="act" href="/lore">LORE</Link>
          <Link className="act" href="/tongues">TONGUES</Link>
          <span className="hide-l"><FeedbackWidget className="act" /></span>
          <button className="act hide-l" type="button" onClick={signOut}>SIGN OUT</button>
          <span>MOUNTFORD-GAMBOSI</span>
        </footer>
      </div>
    </div>
  )
}
