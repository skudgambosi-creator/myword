'use client'
import { useEditor, EditorContent } from '@tiptap/react'
import { Node, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'
import BulletList from '@tiptap/extension-bullet-list'
import ListItem from '@tiptap/extension-list-item'
import Color from '@tiptap/extension-color'
import TextStyle from '@tiptap/extension-text-style'
import { createClient } from '@/lib/supabase/client'
import { useRef, useState } from 'react'

const AudioNode = Node.create({
  name: 'audio',
  group: 'block',
  atom: true,
  addAttributes() {
    return { src: { default: null } }
  },
  parseHTML() {
    return [{ tag: 'audio' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['audio', mergeAttributes({ controls: 'controls', preload: 'none', style: 'width:100%;margin:8px 0' }, HTMLAttributes)]
  },
})

export default function Editor({
  content,
  onChange,
  groupId,
}: {
  content: string
  onChange: (html: string) => void
  groupId: string
}) {
  const supabase = createClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const audioInputRef = useRef<HTMLInputElement>(null)
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState<'' | 'image' | 'sound'>('')

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ bulletList: false }),
      Underline,
      BulletList,
      ListItem,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      Image.configure({ inline: true, allowBase64: false }),
      AudioNode,
    ],
    content,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    editorProps: {
      attributes: { 'aria-label': 'Your piece' },
    },
  })

  if (!editor) return null

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')
    const fileName = `${groupId}/${user.id}/${Date.now()}-${safeName}`
    setUploading('image')
    const { error } = await supabase.storage
      .from('submission-images')
      .upload(fileName, file, { contentType: file.type })
    setUploading('')

    if (error) {
      setUploadError(`That picture didn’t upload: ${error.message}`)
    } else {
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/submission-images/${fileName}`
      editor.chain().focus().setImage({ src: url }).run()
    }
    e.target.value = ''
  }

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError('')

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const safeName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')
    const fileName = `${groupId}/${user.id}/${Date.now()}-${safeName}`
    setUploading('sound')
    const { error } = await supabase.storage
      .from('submission-audio')
      .upload(fileName, file, { contentType: file.type })
    setUploading('')

    if (error) {
      setUploadError(`That sound didn’t upload: ${error.message}`)
    } else {
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/submission-audio/${fileName}`
      editor.chain().focus().insertContent({ type: 'audio', attrs: { src: url } }).run()
    }
    e.target.value = ''
  }

  const tool = (label: React.ReactNode, title: string, mark: string, run: () => void) => (
    <button type="button" title={title} aria-label={title} aria-pressed={editor.isActive(mark)}
      className={editor.isActive(mark) ? 'on' : ''} onClick={run}>{label}</button>
  )

  // Lists ("- " then space), strikethrough and older alignment or colour still
  // work and still show; only their toolbar buttons have gone.
  return (
    <div>
      {/* Keep the cursor in the text when a button is pressed */}
      <div className="tools" role="toolbar" aria-label="Formatting" onMouseDown={e => e.preventDefault()}>
        {tool(<b>B</b>, 'Bold', 'bold', () => editor.chain().focus().toggleBold().run())}
        {tool(<i>I</i>, 'Italic', 'italic', () => editor.chain().focus().toggleItalic().run())}
        {tool(<u>U</u>, 'Underline', 'underline', () => editor.chain().focus().toggleUnderline().run())}
        <span className="gap" />
        <button type="button" disabled={!!uploading} onClick={() => fileInputRef.current?.click()}>
          {uploading === 'image' ? 'ADDING...' : '+ IMAGE'}
        </button>
        <button type="button" disabled={!!uploading} onClick={() => audioInputRef.current?.click()}>
          {uploading === 'sound' ? 'ADDING...' : '+ SOUND'}
        </button>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/gif,image/webp"
          onChange={handleImageUpload} style={{ display: 'none' }} />
        <input ref={audioInputRef} type="file" accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac"
          onChange={handleAudioUpload} style={{ display: 'none' }} />
      </div>
      {uploadError && <p className="err" role="alert">{uploadError}</p>}
      <div className={editor.isEmpty ? 'edit empty' : 'edit'}><EditorContent editor={editor} /></div>
    </div>
  )
}
