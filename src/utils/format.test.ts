import { describe, expect, it } from 'vitest'
import { formatMoney, formatShortDate } from './format'

describe('formatShortDate', () => {
  it('devuelve un guion para valores vacíos', () => {
    expect(formatShortDate(undefined)).toBe('—')
  })

  it('formatea una fecha ISO como dd/mm/yyyy', () => {
    expect(formatShortDate('2026-11-27T00:00:00Z')).toBe('27/11/2026')
  })
})

describe('formatMoney', () => {
  it('formatea el monto como moneda USD', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50')
  })
})
