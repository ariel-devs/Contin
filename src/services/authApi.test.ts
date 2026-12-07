import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, HttpError } from './accountingApi'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('POST /api/auth/login', () => {
  it('devuelve el JWT cuando el login es exitoso', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          token: 'jwt-abc',
          user: { id: 1, nombre: 'Administrador', correo: '123@gmail.com' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await apiRequest<{ token: string }>('', '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo: '123@gmail.com', contrasena: 'N1234567' }),
    })

    expect(result.token).toBe('jwt-abc')
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('/api/auth/login')
    expect(init?.method).toBe('POST')
  })

  it('lanza HttpError cuando el login responde 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Credenciales invalidas' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )

    await expect(
      apiRequest('', '/api/auth/login', { method: 'POST', body: JSON.stringify({}) }),
    ).rejects.toBeInstanceOf(HttpError)
  })
})
