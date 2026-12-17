// Key names as the keyboard in front of you calls them. Labels are written with Mac signs
// (⌘↵, ⇧W, ⌥↑); off a Mac they read Ctrl+Enter, Shift+W, Alt+↑. The keys themselves already
// work both ways: every handler takes ⌘ or Ctrl.
export const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform)

const OFF_MAC: [RegExp, string][] = [
  [/⌘/g, 'Ctrl+'],
  [/⌃/g, 'Ctrl+'],
  [/⌥/g, 'Alt+'],
  [/⇧/g, 'Shift+'],
  [/↵/g, 'Enter'],
  [/⌫/g, 'Backspace'],
]

export function keys(label: string): string {
  if (IS_MAC) return label
  return OFF_MAC.reduce((s, [sign, word]) => s.replace(sign, word), label).replace(
    /Ctrl\+Shift\+Ctrl\+/g,
    'Ctrl+Shift+',
  )
}
