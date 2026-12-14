import { describe, expect, it } from 'vitest'
import { normalizeStatus, parseLooseDate, parseNumber } from '../src/lib/ai/text'

const dec13 = new Date(2026, 11, 13)

describe('parseLooseDate', () => {
  it.each([
    ['2026-12-30', '2026-12-30'],
    ['22.12.2026', '2026-12-22'],
    ['15/01/2027', '2027-01-15'],
    ['12/20/2026', '2026-12-20'],
    ['Dec 28', '2026-12-28'],
    ['20 Dec', '2026-12-20'],
    ['Jan 12', '2027-01-12'], // typed in December → next January
  ])('%s → %s', (raw, want) => expect(parseLooseDate(raw, dec13)).toBe(want))

  it('reads real dates and Excel serial numbers', () => {
    expect(parseLooseDate(new Date(2027, 0, 8), dec13)).toBe('2027-01-08')
    expect(parseLooseDate(46387, dec13)).toBe('2026-12-31')
  })

  it('gives up on words it cannot place', () => expect(parseLooseDate('next week', dec13)).toBeNull())
})

describe('parseNumber', () => {
  it.each([
    ['2,400', 2400],
    ['3k', 3000],
    ['1200pcs', 1200],
    ['$14.50', 14.5],
    ['0,68', 0.68],
  ])('%s → %d', (raw, want) => expect(parseNumber(raw)).toBe(want))
})

describe('normalizeStatus', () => {
  it.each([
    ['in progress', 'picking'],
    ['packed', 'picking'],
    ['sent', 'shipped'],
    ['DONE', 'done'],
    ['waiting', 'new'],
    ['confirmed', 'confirmed'],
  ])('%s → %s', (raw, want) => expect(normalizeStatus(raw).status).toBe(want))
})
