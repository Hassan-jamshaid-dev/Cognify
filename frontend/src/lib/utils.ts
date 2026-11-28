import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '•'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function humanize(value: string) {
  return value.replace(/_/g, ' ')
}

/** "not_started" becomes "Not started". */
export function sentenceCase(value: string) {
  const text = humanize(value)
  return text ? text[0].toUpperCase() + text.slice(1) : text
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

export function gapPhrase(count: number) {
  return count === 1 ? '1 common gap' : `${count} common gaps`
}

export function splitLines(value: string) {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export function joinLines(values: string[]) {
  return values.join('\n')
}

export function slugKey(name: string, existing: string[]) {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'concept'
  let key = base
  let n = 2
  while (existing.includes(key)) {
    key = `${base}-${n}`
    n += 1
  }
  return key
}
