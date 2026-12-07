const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const nitPattern = /^\d{4}-\d{6}-\d{3}-\d{1}$/
const nrcPattern = /^\d{6}-\d{1}$/
const razonSocialPattern = /^[A-Za-zÁÉÍÓÚÑáéíóúñÜü\s.,&'-]+$/
const telefonoPattern = /^\d{8}$/

export function isValidEmail(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= 150 && emailPattern.test(trimmed)
}

export function isValidNit(value: string): boolean {
  return nitPattern.test(value.trim())
}

export function isValidNrc(value: string): boolean {
  return nrcPattern.test(value.trim())
}

export function isValidRazonSocial(value: string): boolean {
  const trimmed = value.trim()
  return trimmed.length >= 3 && trimmed.length <= 200 && razonSocialPattern.test(trimmed)
}

export function isValidTelefono(value: string): boolean {
  return telefonoPattern.test(value.trim())
}
