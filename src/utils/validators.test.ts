import { describe, expect, it } from 'vitest'
import {
  isValidEmail,
  isValidNit,
  isValidNrc,
  isValidRazonSocial,
  isValidTelefono,
} from './validators'

describe('isValidEmail', () => {
  it('acepta un correo valido', () => {
    expect(isValidEmail('123@gmail.com')).toBe(true)
  })

  it('rechaza un correo sin formato valido', () => {
    expect(isValidEmail('no-es-email')).toBe(false)
  })
})

describe('isValidNit', () => {
  it('acepta el NIT de tercero con guiones', () => {
    expect(isValidNit('0614-123456-001-1')).toBe(true)
  })

  it('rechaza un NIT incompleto', () => {
    expect(isValidNit('123')).toBe(false)
  })
})

describe('isValidNrc', () => {
  it('acepta un NRC con formato ######-#', () => {
    expect(isValidNrc('123456-7')).toBe(true)
  })

  it('rechaza un NRC con menos de 6 digitos', () => {
    expect(isValidNrc('12345-7')).toBe(false)
  })

  it('rechaza un NRC sin guion', () => {
    expect(isValidNrc('1234567')).toBe(false)
  })
})

describe('isValidRazonSocial', () => {
  it('acepta una razon social sin numeros', () => {
    expect(isValidRazonSocial('Estrella S.A de C.V')).toBe(true)
  })

  it('rechaza una razon social con numeros', () => {
    expect(isValidRazonSocial('Estrella 123')).toBe(false)
  })
})

describe('isValidTelefono', () => {
  it('acepta un telefono de 8 digitos', () => {
    expect(isValidTelefono('66666666')).toBe(true)
  })
})
