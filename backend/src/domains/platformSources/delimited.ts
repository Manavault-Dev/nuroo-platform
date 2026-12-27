/** Rows of a delimited text (comma or tab), with quotes: "a, b" is one cell and "" is a quote. */
export function parseDelimited(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      row.push(cell)
      cell = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

/** The rows as objects keyed by the header line. */
export function parseTable(text: string, delimiter: ',' | '\t'): Record<string, string>[] {
  const [header, ...rest] = parseDelimited(text, delimiter)
  if (!header) return []
  const names = header.map((h) => h.trim())
  return rest.map((cells) => Object.fromEntries(names.map((name, i) => [name, cells[i] ?? ''])))
}
