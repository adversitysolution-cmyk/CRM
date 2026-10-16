"use client"

import CodeMirror from "@uiw/react-codemirror"
import { html } from "@codemirror/lang-html"
import { EditorView } from "@codemirror/view"

const brandTheme = EditorView.theme({
  "&": { fontSize: "13px", backgroundColor: "#ffffff", color: "#0b1020" },
  ".cm-content": { fontFamily: "var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace", padding: "12px 0", caretColor: "#1212c8" },
  ".cm-gutters": { backgroundColor: "#f3f6ff", color: "#8a95b8", border: "none", borderRight: "1px solid #dce3f5" },
  ".cm-activeLine": { backgroundColor: "#f3f6ff" },
  ".cm-activeLineGutter": { backgroundColor: "#e9efff", color: "#0c0c9e" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "#cdd8ff" },
  "&.cm-focused": { outline: "none" },
})

export default function CodeMirrorEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      height="440px"
      theme="light"
      extensions={[html({ autoCloseTags: true, matchClosingTags: true }), EditorView.lineWrapping, brandTheme]}
      basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: true, autocompletion: true, bracketMatching: true, closeBrackets: true, indentOnInput: true }}
      aria-label="HTML source"
      id="html-source"
    />
  )
}
