import { describe, expect, it } from 'vitest'
import { parseCatalogRows, splitDelimited } from '../lib/b2b/catalogImport'

describe('splitDelimited', () => {
  it('handles quoted delimiters, escaped quotes and CRLF', () => {
    expect(splitDelimited('a,"b,c","d ""x"""\r\n1,2,3', ',')).toEqual([
      ['a', 'b,c', 'd "x"'],
      ['1', '2', '3'],
    ])
  })

  it('keeps a newline inside quotes within one cell', () => {
    expect(splitDelimited('a,"line1\nline2"', ',')).toEqual([['a', 'line1\nline2']])
  })
})

describe('parseCatalogRows', () => {
  it('parses a table pasted from a spreadsheet (tab separated, Russian headers)', () => {
    const text = [
      'Название\tГород\tАдрес\tТелефон\tWhatsApp\tСайт\tКатегории',
      'Солнышко\tБишкек\tЧуй 1\t+996 555 111 222\t+996555111222\thttps://sun.kg\tАВА, Логопед',
      'Радуга\tБишкек\t\t\t+996555333444\t\t',
    ].join('\n')

    const { rows, errors } = parseCatalogRows(text)

    expect(errors).toEqual([])
    expect(rows).toEqual([
      {
        name: 'Солнышко',
        city: 'Бишкек',
        address: 'Чуй 1',
        contactPhone: '+996 555 111 222',
        whatsappNumber: '+996555111222',
        websiteUrl: 'https://sun.kg',
        categories: ['АВА', 'Логопед'],
      },
      { name: 'Радуга', city: 'Бишкек', whatsappNumber: '+996555333444' },
    ])
  })

  it('parses a semicolon CSV with English headers and a BOM', () => {
    const { rows } = parseCatalogRows('﻿name;phone;category\nAlpha;+996700000000;ABA')
    expect(rows).toEqual([{ name: 'Alpha', contactPhone: '+996700000000', categories: ['ABA'] }])
  })

  it('keeps phone numbers as text (leading + and zeros survive)', () => {
    const { rows } = parseCatalogRows('name,phone\nA,+996 0555 12')
    expect(rows[0].contactPhone).toBe('+996 0555 12')
  })

  it('skips rows without a name and says which', () => {
    const { rows, errors } = parseCatalogRows('name,city\nA,Bishkek\n,Osh\nB,Osh')
    expect(rows.map((r) => r.name)).toEqual(['A', 'B'])
    expect(errors).toEqual(['Строка 3: нет названия — пропущена'])
  })

  it('reports a table without a name column', () => {
    const { rows, errors } = parseCatalogRows('city,phone\nBishkek,123')
    expect(rows).toEqual([])
    expect(errors[0]).toContain('Название')
  })

  it('reports an empty table', () => {
    expect(parseCatalogRows('  \n ').errors).toEqual(['Таблица пустая'])
  })
})
