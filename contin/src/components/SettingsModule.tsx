import { useState, type FormEvent } from 'react'
import type { LoginSession } from '../types/accounting'
import { Icon } from './Icon'

type FieldErrors = {
  currentPassword?: string
  newPassword?: string
  confirmPassword?: string
}

type AuthPatchResult = {
  message: string
  correo?: string
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

async function authPatch(
  session: LoginSession,
  path: string,
  body: Record<string, unknown>,
  fallbackErrorMessage: string,
): Promise<AuthPatchResult> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30_000)

  let response: Response
  try {
    response = await fetch(path, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${session.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (caught) {
    if (controller.signal.aborted) {
      throw new Error('La solicitud tardó demasiado. Inténtalo de nuevo.', { cause: caught })
    }
    throw new Error('No fue posible conectar con el servidor.', { cause: caught })
  } finally {
    clearTimeout(timeoutId)
  }

  const payload: unknown = await response.json().catch(() => null)
  const message =
    typeof payload === 'object' &&
    payload !== null &&
    'message' in payload &&
    typeof payload.message === 'string'
      ? payload.message
      : ''

  if (!response.ok) {
    throw new Error(message || fallbackErrorMessage)
  }

  const correo =
    typeof payload === 'object' &&
    payload !== null &&
    'correo' in payload &&
    typeof payload.correo === 'string'
      ? payload.correo
      : undefined

  return { message: message || fallbackErrorMessage, correo }
}

function SettingsModule({
  session,
  onEmailUpdated,
  updateSessionEmail,
}: {
  session: LoginSession
  onEmailUpdated?: (correo: string) => void
  updateSessionEmail?: (correo: string) => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [displayedEmail, setDisplayedEmail] = useState(session.user.correo)
  const [newEmail, setNewEmail] = useState('')
  const [emailFieldError, setEmailFieldError] = useState('')
  const [emailFormError, setEmailFormError] = useState('')
  const [emailSuccess, setEmailSuccess] = useState('')
  const [emailSubmitting, setEmailSubmitting] = useState(false)

  function validate(): FieldErrors {
    const errors: FieldErrors = {}

    if (!currentPassword) {
      errors.currentPassword = 'Ingresa tu contraseña actual.'
    } else if (currentPassword.length > 1024) {
      errors.currentPassword = 'La contraseña actual no puede exceder 1024 caracteres.'
    }

    if (!newPassword) {
      errors.newPassword = 'Ingresa la nueva contraseña.'
    } else if (newPassword.length < 8) {
      errors.newPassword = 'La nueva contraseña debe tener al menos 8 caracteres.'
    } else if (newPassword.length > 1024) {
      errors.newPassword = 'La nueva contraseña no puede exceder 1024 caracteres.'
    } else if (!/[A-Z]/.test(newPassword)) {
      errors.newPassword = 'La nueva contraseña debe incluir al menos una letra mayúscula.'
    } else if (!/\d/.test(newPassword)) {
      errors.newPassword = 'La nueva contraseña debe incluir al menos un número.'
    } else if (newPassword === currentPassword) {
      errors.newPassword = 'La nueva contraseña debe ser diferente a la actual.'
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Confirma la nueva contraseña.'
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'Las contraseñas no coinciden.'
    }

    return errors
  }

  function validateEmail(): string {
    const value = newEmail.trim()
    if (!value) return 'Ingresa el nuevo correo.'
    if (value.length > 150) return 'El correo no puede exceder 150 caracteres.'
    if (!emailPattern.test(value)) return 'Ingresa un correo electrónico válido.'
    if (value.toLowerCase() === displayedEmail.trim().toLowerCase()) {
      return 'El nuevo correo debe ser diferente al actual.'
    }
    return ''
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setSuccess('')

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const result = await authPatch(
        session,
        '/api/auth/password',
        { currentPassword, newPassword },
        'No fue posible actualizar la contraseña.',
      )
      setSuccess(result.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setFieldErrors({})
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'No fue posible actualizar la contraseña.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setEmailFormError('')
    setEmailSuccess('')

    const validationError = validateEmail()
    setEmailFieldError(validationError)
    if (validationError) return

    setEmailSubmitting(true)
    try {
      const result = await authPatch(
        session,
        '/api/auth/email',
        { newEmail },
        'No fue posible actualizar el correo.',
      )
      const updatedEmail = result.correo ?? newEmail.trim()
      setDisplayedEmail(updatedEmail)
      onEmailUpdated?.(updatedEmail)
      updateSessionEmail?.(updatedEmail)
      setNewEmail('')
      setEmailFieldError('')
      setEmailSuccess(result.message)
    } catch (error) {
      setEmailFormError(
        error instanceof Error ? error.message : 'No fue posible actualizar el correo.',
      )
    } finally {
      setEmailSubmitting(false)
    }
  }

  return (
    <section className="settings-page">
      <div className="page-heading">
        <div>
          <span className="section-eyebrow">CONFIGURACIÓN</span>
          <h1>Configuración</h1>
          <p>Administra la seguridad y los datos de tu cuenta.</p>
        </div>
      </div>

      <div className="company-form-card settings-card">
        <form onSubmit={handleSubmit} noValidate>
          <div className="company-form-icon">
            <Icon name="settings" size={22} />
          </div>
          <h2>Cambiar contraseña</h2>
          <p>Actualiza la contraseña con la que inicias sesión.</p>

          <label htmlFor="settings-current-password">
            Contraseña actual <span aria-hidden="true">*</span>
          </label>
          <input
            id="settings-current-password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            maxLength={1024}
            aria-invalid={Boolean(fieldErrors.currentPassword)}
            aria-describedby={
              fieldErrors.currentPassword ? 'settings-current-password-error' : undefined
            }
          />
          {fieldErrors.currentPassword && (
            <p className="form-error" id="settings-current-password-error" role="alert">
              {fieldErrors.currentPassword}
            </p>
          )}

          <label htmlFor="settings-new-password">
            Nueva contraseña <span aria-hidden="true">*</span>
          </label>
          <input
            id="settings-new-password"
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            maxLength={1024}
            aria-invalid={Boolean(fieldErrors.newPassword)}
            aria-describedby={
              fieldErrors.newPassword
                ? 'settings-new-password-error'
                : 'settings-new-password-hint'
            }
          />
          <p className="form-hint" id="settings-new-password-hint">
            Mínimo 8 caracteres, al menos una mayúscula y un número.
          </p>
          {fieldErrors.newPassword && (
            <p className="form-error" id="settings-new-password-error" role="alert">
              {fieldErrors.newPassword}
            </p>
          )}

          <label htmlFor="settings-confirm-password">
            Confirmar nueva contraseña <span aria-hidden="true">*</span>
          </label>
          <input
            id="settings-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            maxLength={1024}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword ? 'settings-confirm-password-error' : undefined
            }
          />
          {fieldErrors.confirmPassword && (
            <p className="form-error" id="settings-confirm-password-error" role="alert">
              {fieldErrors.confirmPassword}
            </p>
          )}

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          {success && (
            <p className="form-success" role="status">
              {success}
            </p>
          )}

          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Guardando...' : 'Cambiar contraseña'}
            </button>
          </div>
        </form>

        <hr className="settings-divider" />

        <form onSubmit={handleEmailSubmit} noValidate>
          <div className="company-form-icon">
            <Icon name="settings" size={22} />
          </div>
          <h2>Cambiar correo</h2>
          <p>Actualiza el correo con el que inicias sesión.</p>

          <label htmlFor="settings-current-email">Correo actual</label>
          <input
            id="settings-current-email"
            type="email"
            value={displayedEmail}
            readOnly
            autoComplete="email"
          />

          <label htmlFor="settings-new-email">
            Nuevo correo <span aria-hidden="true">*</span>
          </label>
          <input
            id="settings-new-email"
            type="email"
            value={newEmail}
            onChange={(event) => setNewEmail(event.target.value)}
            autoComplete="email"
            maxLength={150}
            aria-invalid={Boolean(emailFieldError)}
            aria-describedby={
              emailFieldError ? 'settings-new-email-error' : 'settings-new-email-hint'
            }
          />
          <p className="form-hint" id="settings-new-email-hint">
            Máximo 150 caracteres. Ej. nombre@dominio.com
          </p>
          {emailFieldError && (
            <p className="form-error" id="settings-new-email-error" role="alert">
              {emailFieldError}
            </p>
          )}

          {emailFormError && (
            <p className="form-error" role="alert">
              {emailFormError}
            </p>
          )}
          {emailSuccess && (
            <p className="form-success" role="status">
              {emailSuccess}
            </p>
          )}

          <div className="form-actions">
            <button className="primary-button" type="submit" disabled={emailSubmitting}>
              {emailSubmitting ? 'Guardando...' : 'Cambiar correo'}
            </button>
          </div>
        </form>
      </div>
    </section>
  )
}

export default SettingsModule
