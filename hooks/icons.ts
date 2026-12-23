// Oyama Journal's hand-drawn icons (src/components/icons/glyphs.ts): a 24px grid, a pen of 1.75.
// `agent` and the file icons are drawn for the dashboard in the same hand.
export const ICONS = {
  gauge: '<path d="M5.6 18.2c-1.3-1.4-2-3.3-2-5.3 0-4.6 3.8-8.4 8.4-8.4 4.7 0 8.5 3.8 8.4 8.4 0 2.1-.8 3.9-2 5.3"/><path d="M12 13.6c1.3-1.55 2.6-3 3.95-4.4"/><path d="M12 13.7h.05" stroke-width="2.6"/>',
  clock: '<path d="M12.1 3.9c-4.5-.1-8.2 3.6-8.1 8.2.1 4.4 3.7 8 8.2 7.9 4.4-.1 7.9-3.7 7.9-8.1-.1-4.4-3.6-8-8-8z"/><path d="M12 7.2c.05 1.6.05 3.2 0 4.8 1.3.75 2.7 1.5 4 2.2"/>',
  agent: '<path d="M12 4c4.7-.05 7.8 3 7.8 7.6.05 1.5.05 3 0 4.5 0 2.3-1.2 3.5-3.5 3.5-2.9.1-5.7.1-8.6 0-2.3 0-3.5-1.2-3.5-3.5-.05-1.5-.05-3 0-4.5C4.2 7 7.3 4 12 4z"/><path d="M9 12.4h.05" stroke-width="2.6"/><path d="M15 12.4h.05" stroke-width="2.6"/>',
  pencil: '<path d="M5.1 18.9c.3-1.3.6-2.6.9-3.9 3.1-3.1 6.2-6.3 9.4-9.4.9-.9 2.2-.85 3 0 .85.85.85 2.1 0 3-3.1 3.1-6.3 6.3-9.4 9.4-1.3.3-2.6.6-3.9.9z"/><path d="M14.1 7c1 .9 1.9 1.9 2.9 2.9"/>',
  list: '<path d="M5.1 7.2h.05" stroke-width="2.6"/><path d="M9.1 7.15c3.45-.12 6.9-.1 10.3.05"/><path d="M5.1 12.1h.05" stroke-width="2.6"/><path d="M9.1 12.05c3.4-.1 6.75-.08 10.15.05"/><path d="M5.1 17h.05" stroke-width="2.6"/><path d="M9.1 16.95c2.55-.1 5.15-.08 7.7.05"/>',
  calendar: '<path d="M4.4 6.3c5.1-.25 10.1-.25 15.2 0 .25 4.4.25 8.9 0 13.3-5.1.25-10.1.25-15.2 0-.25-4.4-.25-8.9 0-13.5"/><path d="M4.6 10.3c4.9-.15 9.9-.15 14.8 0"/><path d="M8.4 4.1c.05.9.05 1.85 0 2.8"/><path d="M15.6 4.1c.05.9.05 1.85 0 2.8"/><path d="M8.4 14.3h.05" stroke-width="2.6"/><path d="M12 14.3h.05" stroke-width="2.6"/><path d="M15.6 14.3h.05" stroke-width="2.6"/>',
  database: '<path d="M12 3.9c-4.1 0-7.4 1.2-7.4 2.7s3.3 2.7 7.4 2.7 7.4-1.2 7.4-2.7-3.2-2.7-7.6-2.7"/><path d="M4.6 6.6c-.1 3.6-.1 7.2 0 10.8.1 1.5 3.4 2.7 7.4 2.7s7.3-1.2 7.4-2.7c.1-3.6.1-7.2 0-10.8"/><path d="M4.6 12c.1 1.5 3.4 2.7 7.4 2.7s7.3-1.2 7.4-2.7"/>',
} as const

const PAGE = '<path d="M13.6 3.9c-2.3-.1-4.5-.1-6.7 0-.7 0-1.2.5-1.2 1.2-.15 4.6-.15 9.2 0 13.8 0 .7.5 1.2 1.2 1.2 3.4.12 6.8.12 10.2 0 .7 0 1.2-.5 1.2-1.2.1-3.5.12-7 .05-10.4z"/><path d="M13.6 4c-.05 1.3-.05 2.5 0 3.7 0 .5.3.8.8.8 1.3.05 2.6.05 3.9 0"/>'

export const FILES = {
  code: '<path d="M8.6 7.6c-1.7 1.4-3.2 2.9-4.6 4.5 1.4 1.5 2.9 3 4.6 4.4"/><path d="M15.4 7.6c1.7 1.4 3.2 2.9 4.6 4.5-1.4 1.5-2.9 3-4.6 4.4"/><path d="M13.3 5.9c-1 4.1-1.8 8.2-2.6 12.3"/>',
  data: '<path d="M9.2 4.6c-1.9-.1-2.8.8-2.8 2.5v2.4c0 1.4-.7 2.3-2.1 2.5 1.4.2 2.1 1.1 2.1 2.5v2.4c0 1.7.9 2.6 2.8 2.5"/><path d="M14.8 4.6c1.9-.1 2.8.8 2.8 2.5v2.4c0 1.4.7 2.3 2.1 2.5-1.4.2-2.1 1.1-2.1 2.5v2.4c0 1.7-.9 2.6-2.8 2.5"/>',
  shell: '<path d="M4.3 5.2c5.1-.2 10.3-.2 15.4 0 .2 4.5.2 9.1 0 13.6-5.1.2-10.3.2-15.4 0-.2-4.5-.2-9.1 0-13.6z"/><path d="M7.9 9.4c1 .8 1.9 1.7 2.8 2.6-.9.9-1.8 1.8-2.8 2.6"/><path d="M12.9 15c1.1-.05 2.2-.05 3.3 0"/>',
  style: '<path d="M12 3.9c3.2 3.5 5.7 6.7 5.7 10.2 0 3.4-2.5 5.9-5.7 5.9s-5.7-2.5-5.7-5.9c0-3.5 2.5-6.7 5.7-10.2z"/><path d="M9.2 14.4c.1 1.5 1 2.5 2.5 2.7"/>',
  web: '<path d="M4.1 5.3c5.3-.2 10.5-.2 15.8 0 .2 4.5.2 9 0 13.4-5.3.2-10.5.2-15.8 0-.2-4.4-.2-8.9 0-13.4z"/><path d="M4.1 9.4c5.3-.15 10.5-.15 15.8 0"/><path d="M6.9 7.35h.05" stroke-width="2.2"/><path d="M9.7 7.35h.05" stroke-width="2.2"/>',
  text: `${PAGE}<path d="M8.7 12.2c2.2-.1 4.4-.1 6.6 0"/><path d="M8.7 15.9c1.5-.1 3-.1 4.4 0"/>`,
  image: '<path d="M4.2 5.2c5.2-.2 10.4-.2 15.6 0 .2 4.5.2 9.1 0 13.6-5.2.2-10.4.2-15.6 0-.2-4.5-.2-9.1 0-13.6z"/><path d="M4.3 16.4c1.5-1.7 2.9-3.2 4.5-4.6 2.3 2 4.3 4.1 6.3 6.3"/><path d="M13 15.7c.9-1 1.8-1.8 2.8-2.6 1.4 1 2.7 2.1 3.9 3.3"/><path d="M15.5 9.1h.05" stroke-width="2.8"/>',
  table: '<path d="M4.2 5.2c5.2-.2 10.4-.2 15.6 0 .2 4.5.2 9.1 0 13.6-5.2.2-10.4.2-15.6 0-.2-4.5-.2-9.1 0-13.6z"/><path d="M4.2 9.7c5.2-.1 10.4-.1 15.6 0"/><path d="M4.2 14.3c5.2-.1 10.4-.1 15.6 0"/><path d="M10 5.2c-.1 4.5-.1 9.1 0 13.6"/>',
  media: '<path d="M12 3.9c-4.5 0-8.1 3.6-8.1 8.1s3.6 8.1 8.1 8.1 8.1-3.6 8.1-8.1-3.6-8.1-8.1-8.1z"/><path d="M10.2 8.9c1.8 1 3.5 2 5.2 3.1-1.7 1.1-3.4 2.1-5.2 3.1-.1-2.1-.1-4.1 0-6.2z"/>',
  lock: '<path d="M5.7 10.8c4.2-.15 8.4-.15 12.6 0 .15 2.9.15 5.9 0 8.8-4.2.15-8.4.15-12.6 0-.15-2.9-.15-5.9 0-8.8z"/><path d="M8.3 10.7V8c0-2.3 1.5-3.9 3.7-3.9s3.7 1.6 3.7 3.9v2.7"/><path d="M12 14.3c.05.7.05 1.3 0 2"/>',
  archive: '<path d="M4 5c5.3-.15 10.7-.15 16 0 .1 1.3.1 2.7 0 4-5.3.15-10.7.15-16 0-.1-1.3-.1-2.7 0-4z"/><path d="M5.3 9.2c-.1 3.3-.1 6.6 0 9.9 4.5.15 8.9.15 13.4 0 .1-3.3.1-6.6 0-9.9"/><path d="M10 12.8c1.3-.05 2.7-.05 4 0"/>',
  file: PAGE,
} as const

export type FileKind = keyof typeof FILES

const KINDS: Record<Exclude<FileKind, 'file'>, string> = {
  code: 'ts tsx mts cts js jsx mjs cjs py rb go rs swift kt kts java c h cc cpp hpp m mm cs php lua dart scala ex exs zig r vue svelte astro',
  data: 'json jsonc json5 jsonl yaml yml toml ini conf cfg plist xml properties gradle editorconfig gitignore gitattributes npmrc',
  shell: 'sh bash zsh fish ps1 bat cmd makefile dockerfile',
  style: 'css scss sass less styl',
  web: 'html htm xhtml webmanifest',
  text: 'md mdx txt rst tex pdf doc docx rtf pages log license readme changelog',
  image: 'png jpg jpeg gif webp avif svg ico icns heic bmp tiff psd',
  table: 'csv tsv xls xlsx numbers sql db sqlite parquet',
  media: 'mp3 wav m4a ogg flac aac mp4 mov webm mkv avi',
  lock: 'lock env pem key crt cer p12',
  archive: 'zip tar gz tgz bz2 xz 7z rar dmg jar apk ipa',
}
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([kind, endings]) => endings.split(' ').map(ending => [ending, kind as FileKind] as const)))

// By the ending, or by the whole name of one that has none, such as Makefile or LICENSE.
export function fileKind(name: string): FileKind {
  const parts = name.toLowerCase().split('.')

  return KIND_OF.get(parts.at(-1) ?? '') ?? (parts[1] === 'env' ? 'lock' : 'file')
}
