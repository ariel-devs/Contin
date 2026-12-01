import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiRequest, HttpError } from '../services/accountingApi'
import type { Company, LoginSession, Tercero, TipoContribuyente } from '../types/accounting'
import { Icon } from './Icon'
import './TercerosModule.css'

type TerceroDraft = {
  tipo: 'CLIENTE' | 'PROVEEDOR' | 'AMBOS'
  nombre: string
  nit: string
  nrc: string
  tipoContribuyente: TipoContribuyente
  direccion: string
  correo: string
  telefono: string
}

const emptyDraft: TerceroDraft = {
  tipo: 'CLIENTE',
  nombre: '',
  nit: '',
  nrc: '',
  tipoContribuyente: 'PEQUENO',
  direccion: '',
  correo: '',
  telefono: '',
}

const nitPattern = /^\d{4}-\d{6}-\d{3}-\d{1}$/
const nrcPattern = /^\d{6}-\d{1}$/
const telefonoPattern = /^\d{4}-\d{4}$|^\d{4}-\d{3}-\d{4}$/
const correoPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function esNombreValido(nombre: string): boolean {
  const trimmed = nombre.trim()
  if (trimmed.length < 3) return false
  // Debe iniciar con letra (no número, no símbolo)
  if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(trimmed)) return false
  // Debe contener al menos una letra en todo el texto
  if (!/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(trimmed)) return false
  return true
}

function formatNitInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 14)
  const parts: string[] = []
  if (digits.length > 0) parts.push(digits.slice(0, 4))
  if (digits.length > 4) parts.push(digits.slice(4, 10))
  if (digits.length > 10) parts.push(digits.slice(10, 13))
  if (digits.length > 13) parts.push(digits.slice(13, 14))
  return parts.join('-')
}

function formatNrcInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 7)
  const parts: string[] = []
  if (digits.length > 0) parts.push(digits.slice(0, 6))
  if (digits.length > 6) parts.push(digits.slice(6, 7))
  return parts.join('-')
}

function formatTelefonoInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 4) return digits
  if (digits.length <= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`
  }
  return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`
}

const tipoContribuyenteLabel: Record<TipoContribuyente, string> = {
  GRAN_CONTRIBUYENTE: 'Gran Contribuyente',
  MEDIANO: 'Mediano',
  PEQUENO: 'Pequeño',
  EXENTO: 'Exento',
}

const tipoContribuyenteClass: Record<TipoContribuyente, string> = {
  GRAN_CONTRIBUYENTE: 'gran',
  MEDIANO: 'mediano',
  PEQUENO: 'pequeno',
  EXENTO: 'exento',
}

const tipoTerceroLabel: Record<Tercero['tipo'], string> = {
  CLIENTE: 'Cliente',
  PROVEEDOR: 'Proveedor',
  AMBOS: 'Ambos',
}

const tipoTerceroClass: Record<Tercero['tipo'], string> = {
  CLIENTE: 'cliente',
  PROVEEDOR: 'proveedor',
  AMBOS: 'ambos',
}

function TercerosModule({
  session,
  company,
}: {
  session: LoginSession
  company: Company
}) {
  const [terceros, setTerceros] = useState<Tercero[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [filterTipo, setFilterTipo] = useState<'TODOS' | Tercero['tipo']>('TODOS')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingTercero, setEditingTercero] = useState<Tercero | null>(null)
  const [draft, setDraft] = useState<TerceroDraft>(emptyDraft)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    apiRequest<Tercero[]>(session, `/api/companies/${company.id}/terceros`)
      .then((result) => {
        if (active) {
          setTerceros(result)
          setLoadError('')
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : 'No fue posible consultar los terceros.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [company.id, session, refreshKey])

  const filteredTerceros = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase()
    return terceros.filter((t) => {
      if (filterTipo !== 'TODOS' && t.tipo !== filterTipo) return false
      if (!normalized) return true
      return (
        t.nombre.toLocaleLowerCase().includes(normalized) ||
        (t.nit ?? '').toLocaleLowerCase().includes(normalized) ||
        (t.nrc ?? '').toLocaleLowerCase().includes(normalized)
      )
    })
  }, [terceros, search, filterTipo])

  const esContribuyente = draft.tipoContribuyente !== 'EXENTO'
  const nitRequerido = esContribuyente
  const nrcRequerido = esContribuyente

  const nitValido = !draft.nit.trim() || nitPattern.test(draft.nit.trim())
  const nrcValido = !draft.nrc.trim() || nrcPattern.test(draft.nrc.trim())
  const correoValido =
    !draft.correo.trim() || correoPattern.test(draft.correo.trim())
  const telefonoValido =
    !draft.telefono.trim() || telefonoPattern.test(draft.telefono.trim())
  const nombreValido = esNombreValido(draft.nombre)

  const fieldErrors = {
    nombre:
      touched.nombre && draft.nombre.length === 0
        ? 'La razón social es obligatoria.'
        : touched.nombre && !nombreValido
          ? 'La razón social debe iniciar con letra, tener al menos 3 caracteres y no ser solo números.'
          : '',
    nit:
      touched.nit && nitRequerido && !draft.nit.trim()
        ? 'El NIT es obligatorio para contribuyentes.'
        : touched.nit && draft.nit.length > 0 && !nitValido
          ? 'El NIT debe tener el formato ####-######-###-#.'
          : '',
    nrc:
      touched.nrc && nrcRequerido && !draft.nrc.trim()
        ? 'El NRC es obligatorio para contribuyentes.'
        : touched.nrc && draft.nrc.length > 0 && !nrcValido
          ? 'El NRC debe tener el formato ######-#.'
          : '',
    correo:
      touched.correo && draft.correo.length > 0 && !correoValido
        ? 'El correo electrónico no es válido.'
        : '',
    telefono:
      touched.telefono && draft.telefono.length > 0 && !telefonoValido
        ? 'El teléfono debe tener el formato ####-#### o ####-###-####.'
        : '',
  }

  function markTouched(field: string) {
    setTouched((current) => (current[field] ? current : { ...current, [field]: true }))
  }

  function openCreateForm() {
    setEditingTercero(null)
    setDraft(emptyDraft)
    setFormError('')
    setTouched({})
    setIsFormOpen(true)
  }

  function openEditForm(tercero: Tercero) {
    setEditingTercero(tercero)
    setDraft({
      tipo: tercero.tipo,
      nombre: tercero.nombre,
      nit: tercero.nit ?? '',
      nrc: tercero.nrc ?? '',
      tipoContribuyente: tercero.tipoContribuyente,
      direccion: tercero.direccion ?? '',
      correo: tercero.correo ?? '',
      telefono: tercero.telefono ?? '',
    })
    setFormError('')
    setTouched({})
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setEditingTercero(null)
    setFormError('')
    setTouched({})
  }

  function validateDraft(): string | null {
    if (!nombreValido) {
      return 'La razón social o nombre debe iniciar con letra, tener al menos 3 caracteres e incluir letras (no solo números).'
    }
    if (nitRequerido && !draft.nit.trim()) {
      return 'El NIT es obligatorio para contribuyentes (Gran, Mediano o Pequeño).'
    }
    if (!nitValido) {
      return 'El NIT debe tener el formato ####-######-###-#.'
    }
    if (nrcRequerido && !draft.nrc.trim()) {
      return 'El NRC es obligatorio para contribuyentes (Gran, Mediano o Pequeño).'
    }
    if (!nrcValido) {
      return 'El NRC debe tener el formato ######-# (7 dígitos separados por guion).'
    }
    if (!correoValido) {
      return 'El correo electrónico no es válido.'
    }
    if (!telefonoValido) {
      return 'El teléfono debe tener el formato ####-#### o ####-###-####.'
    }
    return null
  }

  async function saveTercero(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setTouched({
      nombre: true,
      nit: true,
      nrc: true,
      correo: true,
      telefono: true,
    })
    const validationError = validateDraft()
    if (validationError) {
      setFormError(validationError)
      return
    }

    setIsSaving(true)
    try {
      const path = editingTercero
        ? `/api/companies/${company.id}/terceros/${editingTercero.id}`
        : `/api/companies/${company.id}/terceros`
      await apiRequest<Tercero>(session, path, {
        method: editingTercero ? 'PATCH' : 'POST',
        body: JSON.stringify({
          tipo: draft.tipo,
          nombre: draft.nombre.trim(),
          nit: draft.nit.trim() || null,
          nrc: draft.nrc.trim() || null,
          tipoContribuyente: draft.tipoContribuyente,
          direccion: draft.direccion.trim() || null,
          correo: draft.correo.trim() || null,
          telefono: draft.telefono.trim() || null,
        }),
      })
      setNotice(
        editingTercero
          ? 'El tercero se actualizó correctamente.'
          : 'El tercero se creó correctamente.',
      )
      setActionError('')
      closeForm()
      setIsLoading(true)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        // El backend ahora devuelve el campo específico
        // pero HttpError solo guarda message. Vamos a leer el body si lo necesitamos.
        // Como HttpError no guarda el body, usamos el message que ya viene específico.
        setFormError(error.message)
      } else {
        setFormError(
          error instanceof Error ? error.message : 'No fue posible guardar el tercero.',
        )
      }
    } finally {
      setIsSaving(false)
    }
  }

  async function deactivateTercero(tercero: Tercero) {
    if (
      !window.confirm(
        `¿Desactivar «${tercero.nombre}»? No podrá usarse en nuevas partidas.`,
      )
    ) {
      return
    }
    setBusyId(tercero.id)
    setActionError('')
    setNotice('')
    try {
      await apiRequest<{ id: number; estado: string }>(
        session,
        `/api/companies/${company.id}/terceros/${tercero.id}/deactivate`,
        { method: 'POST' },
      )
      setNotice(`El tercero «${tercero.nombre}» fue desactivado.`)
      setIsLoading(true)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'No fue posible desactivar el tercero.',
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="terceros-module">
      <header className="page-heading terceros-heading">
        <div>
          <span className="section-eyebrow">ADMINISTRACIÓN CONTABLE</span>
          <h1>Terceros</h1>
          <p>
            Clientes y proveedores de <strong>{company.nombre}</strong>.
          </p>
        </div>
        <button className="primary-button" onClick={openCreateForm}>
          <Icon name="plus" size={17} />
          Nuevo tercero
        </button>
      </header>

      {notice && (
        <div className="terceros-notice terceros-notice--success" role="status">
          <Icon name="check" size={17} />
          <span>{notice}</span>
          <button aria-label="Cerrar mensaje" onClick={() => setNotice('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}
      {actionError && (
        <div className="terceros-notice terceros-notice--error" role="alert">
          <Icon name="warning" size={17} />
          <span>{actionError}</span>
          <button aria-label="Cerrar mensaje" onClick={() => setActionError('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      <div className="terceros-toolbar">
        <label className="terceros-search">
          <Icon name="search" size={17} />
          <input
            aria-label="Buscar tercero por nombre, NIT o NRC"
            placeholder="Buscar por nombre, NIT o NRC"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="terceros-filter">
          <span>Tipo</span>
          <select
            value={filterTipo}
            onChange={(event) =>
              setFilterTipo(event.target.value as 'TODOS' | Tercero['tipo'])
            }
          >
            <option value="TODOS">Todos</option>
            <option value="CLIENTE">Clientes</option>
            <option value="PROVEEDOR">Proveedores</option>
            <option value="AMBOS">Ambos</option>
          </select>
          <Icon name="chevron" size={14} />
        </label>
      </div>

      <div className="terceros-card">
        {isLoading ? (
          <div className="terceros-empty">
            <span className="loading-spinner" />
            Cargando terceros...
          </div>
        ) : loadError ? (
          <div className="terceros-empty">
            <span className="terceros-empty-icon">
              <Icon name="warning" size={22} />
            </span>
            <h2>No se pudo cargar la lista</h2>
            <p>{loadError}</p>
            <button
              className="secondary-button"
              onClick={() => {
                setIsLoading(true)
                setRefreshKey((key) => key + 1)
              }}
            >
              Reintentar
            </button>
          </div>
        ) : filteredTerceros.length === 0 ? (
          <div className="terceros-empty">
            <span className="terceros-empty-icon">
              <Icon name="building" size={22} />
            </span>
            <h2>
              {terceros.length === 0
                ? 'Aún no hay terceros registrados'
                : 'No se encontraron coincidencias'}
            </h2>
            <p>
              {terceros.length === 0
                ? 'Registra tus clientes y proveedores para agilizar el registro de compras y ventas con IVA.'
                : 'Prueba con otro término de búsqueda o cambia el filtro.'}
            </p>
            {terceros.length === 0 && (
              <button className="primary-button" onClick={openCreateForm}>
                <Icon name="plus" size={17} />
                Registrar primer tercero
              </button>
            )}
          </div>
        ) : (
          <div className="terceros-table-scroll">
            <table className="terceros-table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>NIT</th>
                  <th>NRC</th>
                  <th>Tipo</th>
                  <th>Contribuyente</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredTerceros.map((tercero) => (
                  <tr key={tercero.id}>
                    <td>
                      <span className="terceros-name">{tercero.nombre}</span>
                    </td>
                    <td>
                      <span className="terceros-nit">{tercero.nit ?? '—'}</span>
                    </td>
                    <td>{tercero.nrc ?? '—'}</td>
                    <td>
                      <span
                        className={`terceros-badge terceros-badge--${tipoTerceroClass[tercero.tipo]}`}
                      >
                        {tipoTerceroLabel[tercero.tipo]}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`terceros-badge terceros-badge--${tipoContribuyenteClass[tercero.tipoContribuyente]}`}
                      >
                        {tipoContribuyenteLabel[tercero.tipoContribuyente]}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`terceros-status terceros-status--${tercero.estado === 'ACTIVO' ? 'activo' : 'inactivo'}`}
                      >
                        {tercero.estado === 'ACTIVO' ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <div className="terceros-actions">
                        <button type="button" onClick={() => openEditForm(tercero)}>
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={tercero.estado === 'INACTIVO' || busyId === tercero.id}
                          onClick={() => void deactivateTercero(tercero)}
                        >
                          {busyId === tercero.id ? 'Desactivando…' : 'Desactivar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {isFormOpen && (
        <div
          className="terceros-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) closeForm()
          }}
        >
          <section
            aria-labelledby="tercero-form-title"
            aria-modal="true"
            className="terceros-modal"
            role="dialog"
          >
            <header className="terceros-modal-heading">
              <div>
                <span className="section-eyebrow">TERCERO</span>
                <h2 id="tercero-form-title">
                  {editingTercero ? 'Editar tercero' : 'Nuevo tercero'}
                </h2>
                <p>
                  Los terceros se usan al registrar compras y ventas con IVA y DTE.
                </p>
              </div>
              <button
                className="terceros-modal-close"
                aria-label="Cerrar formulario"
                onClick={closeForm}
                disabled={isSaving}
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <form
              className="terceros-form"
              onSubmit={(event) => void saveTercero(event)}
              noValidate
            >
              <label className="terceros-form-full">
                Razón social o nombre <span aria-hidden="true">*</span>
                <input
                  autoFocus
                  required
                  maxLength={200}
                  value={draft.nombre}
                  onChange={(event) =>
                    setDraft({ ...draft, nombre: event.target.value })
                  }
                  onBlur={() => markTouched('nombre')}
                  placeholder="Ej. Distribuidora La Estrella, S.A. de C.V."
                  aria-invalid={Boolean(fieldErrors.nombre)}
                />
                <small className={fieldErrors.nombre ? 'terceros-field-error' : undefined}>
                  {fieldErrors.nombre ||
                    'Mínimo 3 caracteres, debe iniciar con letra. Para personas naturales usa el nombre completo.'}
                </small>
              </label>

              <label>
                Tipo
                <select
                  value={draft.tipo}
                  onChange={(event) =>
                    setDraft({ ...draft, tipo: event.target.value as Tercero['tipo'] })
                  }
                >
                  <option value="CLIENTE">Cliente</option>
                  <option value="PROVEEDOR">Proveedor</option>
                  <option value="AMBOS">Ambos</option>
                </select>
              </label>

              <label>
                Tipo de contribuyente
                <select
                  value={draft.tipoContribuyente}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      tipoContribuyente: event.target.value as TipoContribuyente,
                    })
                  }
                >
                  <option value="GRAN_CONTRIBUYENTE">Gran Contribuyente</option>
                  <option value="MEDIANO">Mediano</option>
                  <option value="PEQUENO">Pequeño</option>
                  <option value="EXENTO">Exento</option>
                </select>
                <small>
                  {draft.tipoContribuyente === 'EXENTO'
                    ? 'Los exentos no requieren NIT ni NRC para CCF.'
                    : 'Los contribuyentes requieren NIT y NRC válidos.'}
                </small>
              </label>

              <label>
                NIT {nitRequerido && <span aria-hidden="true">*</span>}
                <input
                  maxLength={20}
                  value={draft.nit}
                  onChange={(event) =>
                    setDraft({ ...draft, nit: formatNitInput(event.target.value) })
                  }
                  onBlur={() => markTouched('nit')}
                  placeholder="####-######-###-#"
                  aria-invalid={Boolean(fieldErrors.nit)}
                />
                <small className={fieldErrors.nit ? 'terceros-field-error' : undefined}>
                  {fieldErrors.nit ||
                    (nitRequerido
                      ? 'Obligatorio. Formato: ####-######-###-#'
                      : 'Opcional para exentos. Formato: ####-######-###-#')}
                </small>
              </label>

              <label>
                NRC {nrcRequerido && <span aria-hidden="true">*</span>}
                <input
                  maxLength={20}
                  value={draft.nrc}
                  onChange={(event) =>
                    setDraft({ ...draft, nrc: formatNrcInput(event.target.value) })
                  }
                  onBlur={() => markTouched('nrc')}
                  placeholder="######-#"
                  aria-invalid={Boolean(fieldErrors.nrc)}
                />
                <small className={fieldErrors.nrc ? 'terceros-field-error' : undefined}>
                  {fieldErrors.nrc ||
                    (nrcRequerido
                      ? 'Obligatorio. Formato: ######-# (7 dígitos)'
                      : 'Opcional para exentos. Formato: ######-#')}
                </small>
              </label>

              <label className="terceros-form-full">
                Dirección
                <input
                  maxLength={250}
                  value={draft.direccion}
                  onChange={(event) => setDraft({ ...draft, direccion: event.target.value })}
                  placeholder="Dirección del tercero"
                />
              </label>

              <label>
                Correo electrónico
                <input
                  type="email"
                  maxLength={150}
                  value={draft.correo}
                  onChange={(event) => setDraft({ ...draft, correo: event.target.value })}
                  onBlur={() => markTouched('correo')}
                  placeholder="correo@ejemplo.com"
                  aria-invalid={Boolean(fieldErrors.correo)}
                />
                <small className={fieldErrors.correo ? 'terceros-field-error' : undefined}>
                  {fieldErrors.correo || 'Ejemplo: contacto@empresa.com'}
                </small>
              </label>

              <label>
                Teléfono
                <input
                  maxLength={20}
                  value={draft.telefono}
                  onChange={(event) =>
                    setDraft({ ...draft, telefono: formatTelefonoInput(event.target.value) })
                  }
                  onBlur={() => markTouched('telefono')}
                  placeholder="####-####"
                  aria-invalid={Boolean(fieldErrors.telefono)}
                />
                <small className={fieldErrors.telefono ? 'terceros-field-error' : undefined}>
                  {fieldErrors.telefono || 'Formato: ####-#### o ####-###-####'}
                </small>
              </label>

              {formError && (
                <p className="terceros-form-error" role="alert">
                  {formError}
                </p>
              )}

              <footer className="terceros-form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeForm}
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button type="submit" className="primary-button" disabled={isSaving}>
                  {isSaving
                    ? 'Guardando…'
                    : editingTercero
                      ? 'Guardar cambios'
                      : 'Crear tercero'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

export default TercerosModule
