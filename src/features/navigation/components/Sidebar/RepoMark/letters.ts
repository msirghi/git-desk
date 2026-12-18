// A repository's letters and tint, shared by its mark and the narrow sidebar's open tabs.

/** Two letters for a repository: the first of two words, else its first two. */
export function initials(name: string): string {
  const words = name.split(/[^a-zA-Z0-9]+/).filter(Boolean)
  const two = words.length > 1 ? words[0][0] + words[1][0] : name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2)
  return two.toUpperCase()
}

/** A hue from the name, spread over the wheel: the same name always gets the same one. */
export function hueOf(name: string): number {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (h % 12) * 30
}
