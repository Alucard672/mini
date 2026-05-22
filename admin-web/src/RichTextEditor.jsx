import { useEffect, useState } from 'react'
import { Editor, Toolbar } from '@wangeditor/editor-for-react'
import '@wangeditor/editor/dist/css/style.css'
import { Typography } from 'antd'

const { Text } = Typography

const WANG_TOOLBAR_CONFIG = {
  excludeKeys: [
    'insertVideo', 'uploadVideo', 'group-video',
    'uploadImage',
    'insertTable',
    'codeBlock',
    'fullScreen',
  ],
}

const WANG_EDITOR_CONFIG = {
  placeholder: '可填写材质、工艺、适合季节等详细说明…',
}

export default function RichTextEditor({ value, onChange }) {
  const [editor, setEditor] = useState(null)
  const [dragOver, setDragOver] = useState(false)

  const handleCreated = (ed) => {
    setEditor(ed)
    if (value) ed.setHtml(value)
  }

  const handleChange = (ed) => {
    onChange && onChange(ed.getHtml())
  }

  useEffect(() => {
    return () => {
      if (editor && !editor.isDestroyed) editor.destroy()
    }
  }, [editor])

  const handleDragEnter = (e) => {
    if (e.dataTransfer.types.includes('image-url')) setDragOver(true)
  }

  const handleCoverDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }

  const handleCoverDragLeave = () => setDragOver(false)

  const handleCoverDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const url = e.dataTransfer.getData('image-url')
    if (!url || !editor || editor.isDestroyed) return
    editor.focus()
    editor.insertNode({ type: 'image', src: url, alt: '', href: '', children: [{ text: '' }] })
  }

  return (
    <div
      style={{ border: `1px solid ${dragOver ? '#4096ff' : '#d9d9d9'}`, borderRadius: 6, overflow: 'hidden', position: 'relative', transition: 'border-color 0.2s' }}
      onDragEnter={handleDragEnter}
    >
      <Toolbar
        editor={editor}
        defaultConfig={WANG_TOOLBAR_CONFIG}
        mode="default"
        style={{ borderBottom: '1px solid #e8e8e8' }}
      />
      <Editor
        defaultConfig={WANG_EDITOR_CONFIG}
        onCreated={handleCreated}
        onChange={handleChange}
        mode="default"
        style={{ height: 300, overflowY: 'hidden' }}
      />
      {dragOver && (
        <div
          style={{
            position: 'absolute', inset: 0, zIndex: 10,
            background: 'rgba(24, 144, 255, 0.08)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            borderRadius: 6,
          }}
          onDragOver={handleCoverDragOver}
          onDragLeave={handleCoverDragLeave}
          onDrop={handleCoverDrop}
        >
          <Text type="secondary" style={{ fontSize: 15, pointerEvents: 'none' }}>松开鼠标插入图片</Text>
        </div>
      )}
    </div>
  )
}
