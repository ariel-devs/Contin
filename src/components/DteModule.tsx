import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiRequest, HttpError } from '../services/accountingApi'
import type { Company, Dte, LoginSession, Tercero } from '../types/accounting'
import { formatDate, formatMoney } from '../utils/format'
import { Icon } from './Icon'
import './DteModule.css'

type DteDraft = {
  idTercero: string
  tipoDte: Dte['tipoDte']
  codigoEstablecimiento: string
  correlativo: string
  codigoGeneracion: string
  selloRecepcion: string
  fechaEmision: string
  montoGravado: string
  montoExento: string
  iva: string
  total: string
}

const emptyDraft: DteDraft = {
  idTercero: '',
  tipoDte: 'CCF',
  codigoEstablecimiento: 'M001P001',
  correlativo: '',
  codigoGeneracion: '',
  selloRecepcion: '',
  fechaEmision: '',
  montoGravado: '',
  montoExento: '0.00',
  iva: '',
  total: '',
}

const tipoDteCodigo: Record<Dte['tipoDte'], string> = {
  FACTURA: '01',
  CCF: '03',
  NC: '05',
  ND: '06',
  RETENCION: '07',
  EXPORTACION: '11',
  SUJETO_EXCLUIDO: '14',
}

const tipoDteLabel: Record<Dte['tipoDte'], string> = {
  FACTURA: 'Factura',
  CCF: 'Comprobante de Crédito Fiscal',
  NC: 'Nota de Crédito',
  ND: 'Nota de Débito',
  RETENCION: 'Comprobante de Retención',
  SUJETO_EXCLUIDO: 'Sujeto Excluido',
  EXPORTACION: 'Exportación',
}

const tipoDteClass: Record<Dte['tipoDte'], string> = {
  FACTURA: 'factura',
  CCF: 'ccf',
  NC: 'nc',
  ND: 'nd',
  RETENCION: 'factura',
  SUJETO_EXCLUIDO: 'factura',
  EXPORTACION: 'factura',
}

const estadoLabel: Record<Dte['estadoTransmision'], string> = {
  PENDIENTE: 'Pendiente',
  TRANSMITIDO: 'Transmitido',
  RECHAZADO: 'Rechazado',
  INVALIDADO: 'Invalidado',
  CONTINGENCIA: 'Contingencia',
}

const estadoClass: Record<Dte['estadoTransmision'], string> = {
  PENDIENTE: 'pendiente',
  TRANSMITIDO: 'transmitido',
  RECHAZADO: 'rechazado',
  INVALIDADO: 'invalidado',
  CONTINGENCIA: 'contingencia',
}

// Código de establecimiento: 8 caracteres alfanuméricos
function formatCodigoEstablecimiento(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)
}

// Correlativo: 15 dígitos
function formatCorrelativo(value: string): string {
  return value.replace(/\D/g, '').slice(0, 15)
}

// Código de generación: UUID v4 (8-4-4-4-12), solo hexadecimal
function formatCodigoGeneracionInput(value: string): string {
  const hex = value.replace(/[^0-9A-Fa-f]/g, '').toUpperCase().slice(0, 32)
  const parts: string[] = []
  if (hex.length > 0) parts.push(hex.slice(0, 8))
  if (hex.length > 8) parts.push(hex.slice(8, 12))
  if (hex.length > 12) parts.push(hex.slice(12, 16))
  if (hex.length > 16) parts.push(hex.slice(16, 20))
  if (hex.length > 20) parts.push(hex.slice(20, 32))
  return parts.join('-')
}

function esCodigoGeneracionValido(value: string): boolean {
  return /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(value)
}

function esSelloValido(value: string): boolean {
  return value.length === 40 && /^[A-Za-z0-9]{40}$/.test(value)
}

// Monto: solo dígitos y un punto decimal, máximo 2 decimales
function formatMontoInput(value: string): string {
  let cleaned = value.replace(/[^\d.]/g, '')
  const firstDot = cleaned.indexOf('.')
  if (firstDot !== -1) {
    cleaned =
      cleaned.slice(0, firstDot + 1) +
      cleaned.slice(firstDot + 1).replace(/\./g, '')
  }
  if (firstDot !== -1) {
    const [whole, decimals] = cleaned.split('.')
    cleaned = `${whole.slice(0, 10)}.${(decimals ?? '').slice(0, 2)}`
  } else {
    cleaned = cleaned.slice(0, 10)
  }
  return cleaned
}

// Convierte un string de monto a número de forma segura
function parseMonto(value: string): number {
  const num = Number(value.replace(',', '.'))
  return Number.isFinite(num) ? num : 0
}

// Arma el número de control completo a partir del tipo, establecimiento y correlativo
function buildNumeroControl(
  tipoDte: Dte['tipoDte'],
  codigoEstablecimiento: string,
  correlativo: string,
): string {
  const codigo = tipoDteCodigo[tipoDte]
  const est = codigoEstablecimiento.trim().toUpperCase()
  const corr = correlativo.padStart(15, '0')
  return `DTE-${codigo}-${est}-${corr}`
}

const MAX_DTE_AGE_DAYS = 30

function utcTodayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function dteMinIso(): string {
  const limite = new Date()
  limite.setUTCDate(limite.getUTCDate() - MAX_DTE_AGE_DAYS)
  return limite.toISOString().slice(0, 10)
}

function fechaEmisionError(value: string): string {
  if (!value) return 'La fecha de emisión es obligatoria.'
  if (value > utcTodayIso()) return 'La fecha de emisión no puede ser futura.'
  if (value < dteMinIso()) {
    return 'La fecha de emisión no puede ser mayor a 30 días atrás.'
  }
  return ''
}

function DteModule({
  session,
  company,
}: {
  session: LoginSession
  company: Company
}) {
  const [dtes, setDtes] = useState<Dte[]>([])
  const [terceros, setTerceros] = useState<Tercero[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [filterEstado, setFilterEstado] = useState<'TODOS' | Dte['estadoTransmision']>('TODOS')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [draft, setDraft] = useState<DteDraft>(emptyDraft)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<Dte[]>(session, `/api/companies/${company.id}/dte`),
      apiRequest<Tercero[]>(session, `/api/companies/${company.id}/terceros`),
    ])
      .then(([dteResult, terceroResult]) => {
        if (active) {
          setDtes(dteResult)
          setTerceros(terceroResult.filter((t) => t.estado === 'ACTIVO'))
          setLoadError('')
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : 'No fue posible consultar los DTE.',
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

  const filteredDtes = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase()
    return dtes.filter((d) => {
      if (filterEstado !== 'TODOS' && d.estadoTransmision !== filterEstado) return false
      if (!normalized) return true
      return (
        d.numeroControl.toLocaleLowerCase().includes(normalized) ||
        d.codigoGeneracion.toLocaleLowerCase().includes(normalized) ||
        (d.terceroNombre ?? '').toLocaleLowerCase().includes(normalized) ||
        (d.terceroNit ?? '').toLocaleLowerCase().includes(normalized)
      )
    })
  }, [dtes, search, filterEstado])

  const numeroControl = useMemo(
    () => buildNumeroControl(draft.tipoDte, draft.codigoEstablecimiento, draft.correlativo),
    [draft.tipoDte, draft.codigoEstablecimiento, draft.correlativo],
  )

  const duplicadoNumeroControl = useMemo(() => {
    if (!draft.correlativo.trim()) return null
    return dtes.find((d) => d.numeroControl === numeroControl) ?? null
  }, [dtes, numeroControl, draft.correlativo])

  const duplicadoCodigoGeneracion = useMemo(() => {
    const codigo = draft.codigoGeneracion.trim().toUpperCase()
    if (!codigo) return null
    return dtes.find((d) => d.codigoGeneracion.trim().toUpperCase() === codigo) ?? null
  }, [draft.codigoGeneracion, dtes])

  const codigoEstablecimientoValido =
    draft.codigoEstablecimiento.trim().length === 8 &&
    /^[A-Za-z0-9]{8}$/.test(draft.codigoEstablecimiento.trim())
  const correlativoValido =
    draft.correlativo.trim().length > 0 && /^\d{1,15}$/.test(draft.correlativo.trim())
  const codigoGeneracionValido = esCodigoGeneracionValido(draft.codigoGeneracion)
  const selloValido = !draft.selloRecepcion || esSelloValido(draft.selloRecepcion)

  const montosValidos = useMemo(() => {
    const gravado = parseMonto(draft.montoGravado)
    const exento = parseMonto(draft.montoExento)
    const iva = parseMonto(draft.iva)
    const total = parseMonto(draft.total)
    return (
      gravado >= 0 &&
      exento >= 0 &&
      iva >= 0 &&
      total >= 0 &&
      Math.abs(gravado + exento + iva - total) < 0.01
    )
  }, [draft.montoGravado, draft.montoExento, draft.iva, draft.total])

  const fieldErrors = {
    codigoEstablecimiento:
      touched.codigoEstablecimiento && !draft.codigoEstablecimiento.trim()
        ? 'El código de establecimiento es obligatorio.'
        : touched.codigoEstablecimiento && !codigoEstablecimientoValido
          ? 'El código de establecimiento debe tener 8 caracteres alfanuméricos (ej. M001P001).'
          : '',
    correlativo:
      touched.correlativo && !draft.correlativo.trim()
        ? 'El correlativo es obligatorio.'
        : touched.correlativo && !correlativoValido
          ? 'El correlativo debe ser numérico (hasta 15 dígitos).'
          : duplicadoNumeroControl
            ? `Ya existe un DTE con ese número de control: «${duplicadoNumeroControl.numeroControl}».`
            : '',
    codigoGeneracion: duplicadoCodigoGeneracion
      ? `Ya existe un DTE con ese código de generación: «${duplicadoCodigoGeneracion.codigoGeneracion}».`
      : touched.codigoGeneracion && !draft.codigoGeneracion.trim()
        ? 'El código de generación es obligatorio.'
        : touched.codigoGeneracion && !codigoGeneracionValido
          ? 'El código de generación debe ser un UUID de 36 caracteres (8-4-4-4-12).'
          : '',
    selloRecepcion:
      touched.selloRecepcion && draft.selloRecepcion && !selloValido
        ? 'El sello de recepción debe tener 40 caracteres alfanuméricos.'
        : '',
    fechaEmision: touched.fechaEmision ? fechaEmisionError(draft.fechaEmision) : '',
    idTercero:
      touched.idTercero && !draft.idTercero ? 'Selecciona el tercero (receptor).' : '',
    montoGravado:
      touched.montoGravado && draft.montoGravado && parseMonto(draft.montoGravado) < 0
        ? 'El monto no puede ser negativo.'
        : '',
    total:
      touched.total && draft.total && parseMonto(draft.total) <= 0
        ? 'El total debe ser mayor a 0.'
        : touched.total && draft.total && !montosValidos
          ? 'El total no coincide con gravado + exento + IVA.'
          : '',
  }

  function markTouched(field: string) {
    setTouched((current) => (current[field] ? current : { ...current, [field]: true }))
  }

  function openCreateForm() {
    setDraft(emptyDraft)
    setTouched({})
    setFormError('')
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setFormError('')
    setTouched({})
  }

  function handleMontoGravadoChange(value: string) {
    const num = parseMonto(value)
    const patch: Partial<DteDraft> = { montoGravado: value }
    if (num >= 0) {
      const iva = (num * 0.13).toFixed(2)
      patch.iva = iva
      const exento = parseMonto(draft.montoExento)
      patch.total = (num + Number(iva) + exento).toFixed(2)
    }
    setDraft((current) => ({ ...current, ...patch }))
  }

  function handleMontoExentoChange(value: string) {
    const num = parseMonto(value)
    const gravado = parseMonto(draft.montoGravado)
    const iva = parseMonto(draft.iva)
    setDraft((current) => ({
      ...current,
      montoExento: value,
      total: (gravado + num + iva).toFixed(2),
    }))
  }

  function validateDraft(): string | null {
    if (!draft.codigoEstablecimiento.trim()) {
      return 'El código de establecimiento es obligatorio.'
    }
    if (!codigoEstablecimientoValido) {
      return 'El código de establecimiento debe tener 8 caracteres alfanuméricos (ej. M001P001).'
    }
    if (!draft.correlativo.trim()) {
      return 'El correlativo es obligatorio.'
    }
    if (!correlativoValido) {
      return 'El correlativo debe ser numérico (hasta 15 dígitos).'
    }
    if (duplicadoNumeroControl) {
      return `Ya existe un DTE con ese número de control: «${duplicadoNumeroControl.numeroControl}».`
    }
    if (!draft.codigoGeneracion.trim()) {
      return 'El código de generación es obligatorio.'
    }
    if (!codigoGeneracionValido) {
      return 'El código de generación debe ser un UUID de 36 caracteres (8-4-4-4-12).'
    }
    if (duplicadoCodigoGeneracion) {
      return `Ya existe un DTE con ese código de generación: «${duplicadoCodigoGeneracion.codigoGeneracion}».`
    }
    if (!draft.idTercero) {
      return 'Selecciona el tercero (receptor).'
    }
    const fechaError = fechaEmisionError(draft.fechaEmision)
    if (fechaError) {
      return fechaError
    }
    if (draft.selloRecepcion && !selloValido) {
      return 'El sello de recepción debe tener 40 caracteres alfanuméricos.'
    }
    if (!draft.total.trim()) {
      return 'El total es obligatorio.'
    }
    if (parseMonto(draft.total) <= 0) {
      return 'El total debe ser mayor a 0.'
    }
    if (!montosValidos) {
      return 'El total no coincide con gravado + exento + IVA.'
    }
    return null
  }

  async function saveDte(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setTouched({
      codigoEstablecimiento: true,
      correlativo: true,
      codigoGeneracion: true,
      selloRecepcion: true,
      fechaEmision: true,
      idTercero: true,
      montoGravado: true,
      total: true,
    })
    const validationError = validateDraft()
    if (validationError) {
      setFormError(validationError)
      return
    }

    const gravado = parseMonto(draft.montoGravado)
    const exento = parseMonto(draft.montoExento)
    const iva = parseMonto(draft.iva)
    const total = parseMonto(draft.total)

    setIsSaving(true)
    try {
      await apiRequest<Dte>(session, `/api/companies/${company.id}/dte`, {
        method: 'POST',
        body: JSON.stringify({
          idTercero: draft.idTercero ? Number(draft.idTercero) : null,
          tipoDte: draft.tipoDte,
          numeroControl,
          codigoGeneracion: draft.codigoGeneracion.trim(),
          selloRecepcion: draft.selloRecepcion.trim() || null,
          fechaEmision: draft.fechaEmision,
          montoGravado: gravado.toFixed(2),
          montoExento: exento.toFixed(2),
          iva: iva.toFixed(2),
          total: total.toFixed(2),
        }),
      })
      setNotice('El DTE se registró correctamente.')
      setActionError('')
      closeForm()
      setIsLoading(true)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setFormError(error.message)
      } else {
        setFormError(
          error instanceof Error ? error.message : 'No fue posible registrar el DTE.',
        )
      }
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="dte-module">
      <header className="page-heading dte-heading">
        <div>
          <span className="section-eyebrow">ADMINISTRACIÓN TRIBUTARIA</span>
          <h1>DTE</h1>
          <p>
            Documentos Tributarios Electrónicos de <strong>{company.nombre}</strong>.
          </p>
        </div>
        <button className="primary-button" onClick={openCreateForm}>
          <Icon name="plus" size={17} />
          Registrar DTE
        </button>
      </header>

      <div className="dte-info-banner" role="note">
        <Icon name="warning" size={18} />
        <div>
          <strong>Registra aquí los DTE recibidos de tus proveedores</strong> para respaldar el
          IVA Crédito Fiscal. Las partidas con cuenta <strong>110801</strong> requerirán un DTE
          asociado. Cada tipo de DTE tiene su propio correlativo independiente.
        </div>
      </div>

      {notice && (
        <div className="dte-notice dte-notice--success" role="status">
          <Icon name="check" size={17} />
          <span>{notice}</span>
          <button aria-label="Cerrar mensaje" onClick={() => setNotice('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}
      {actionError && (
        <div className="dte-notice dte-notice--error" role="alert">
          <Icon name="warning" size={17} />
          <span>{actionError}</span>
          <button aria-label="Cerrar mensaje" onClick={() => setActionError('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}

      <div className="dte-toolbar">
        <label className="dte-search">
          <Icon name="search" size={17} />
          <input
            aria-label="Buscar DTE"
            placeholder="Buscar por número, código o tercero"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="dte-filter">
          <span>Estado</span>
          <select
            value={filterEstado}
            onChange={(event) =>
              setFilterEstado(event.target.value as 'TODOS' | Dte['estadoTransmision'])
            }
          >
            <option value="TODOS">Todos</option>
            <option value="TRANSMITIDO">Transmitidos</option>
            <option value="PENDIENTE">Pendientes</option>
            <option value="RECHAZADO">Rechazados</option>
            <option value="INVALIDADO">Invalidados</option>
            <option value="CONTINGENCIA">Contingencia</option>
          </select>
          <Icon name="chevron" size={14} />
        </label>
      </div>

      <div className="dte-card">
        {isLoading ? (
          <div className="dte-empty">
            <span className="loading-spinner" />
            Cargando DTE...
          </div>
        ) : loadError ? (
          <div className="dte-empty">
            <span className="dte-empty-icon">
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
        ) : filteredDtes.length === 0 ? (
          <div className="dte-empty">
            <span className="dte-empty-icon">
              <Icon name="journal" size={22} />
            </span>
            <h2>
              {dtes.length === 0 ? 'Aún no hay DTE registrados' : 'No se encontraron coincidencias'}
            </h2>
            <p>
              {dtes.length === 0
                ? 'Registra los DTE de tus proveedores para respaldar el IVA Crédito Fiscal de tus compras.'
                : 'Prueba con otro término de búsqueda o cambia el filtro.'}
            </p>
            {dtes.length === 0 && (
              <button className="primary-button" onClick={openCreateForm}>
                <Icon name="plus" size={17} />
                Registrar primer DTE
              </button>
            )}
          </div>
        ) : (
          <div className="dte-table-scroll">
            <table className="dte-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>N.º Control</th>
                  <th>Tercero</th>
                  <th className="dte-amount">Gravado</th>
                  <th className="dte-amount">IVA</th>
                  <th className="dte-amount">Total</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredDtes.map((dte) => (
                  <tr key={dte.id}>
                    <td>{formatDate(dte.fechaEmision)}</td>
                    <td>
                      <span
                        className={`dte-tipo-badge dte-tipo-badge--${tipoDteClass[dte.tipoDte]}`}
                      >
                        {tipoDteLabel[dte.tipoDte]}
                      </span>
                    </td>
                    <td>
                      <span className="dte-code">{dte.numeroControl}</span>
                    </td>
                    <td>
                      {dte.terceroNombre ?? '—'}
                      {dte.terceroNit && (
                        <div style={{ fontSize: '9px', color: '#98a2ae' }}>
                          {dte.terceroNit}
                        </div>
                      )}
                    </td>
                    <td className="dte-amount">{formatMoney(dte.montoGravado)}</td>
                    <td className="dte-amount">{formatMoney(dte.iva)}</td>
                    <td className="dte-amount">{formatMoney(dte.total)}</td>
                    <td>
                      <span
                        className={`dte-estado dte-estado--${estadoClass[dte.estadoTransmision]}`}
                      >
                        <span />
                        {estadoLabel[dte.estadoTransmision]}
                      </span>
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
          className="dte-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) closeForm()
          }}
        >
          <section
            aria-labelledby="dte-form-title"
            aria-modal="true"
            className="dte-modal"
            role="dialog"
          >
            <header className="dte-modal-heading">
              <div>
                <span className="section-eyebrow">DOCUMENTO TRIBUTARIO</span>
                <h2 id="dte-form-title">Registrar DTE</h2>
                <p>El IVA se calcula automáticamente al 13% sobre el monto gravado.</p>
              </div>
              <button
                className="dte-modal-close"
                aria-label="Cerrar formulario"
                onClick={closeForm}
                disabled={isSaving}
              >
                <Icon name="close" size={18} />
              </button>
            </header>
            <form className="dte-form" onSubmit={(event) => void saveDte(event)} noValidate>
              <p className="dte-form-section-title">Datos del documento</p>

              <label className="dte-form-full">
                Tipo de DTE
                <select
                  value={draft.tipoDte}
                  onChange={(event) => {
                    setDraft({
                      ...draft,
                      tipoDte: event.target.value as Dte['tipoDte'],
                    })
                  }}
                >
                  <option value="FACTURA">Factura (01)</option>
                  <option value="CCF">Comprobante de Crédito Fiscal (03)</option>
                  <option value="NC">Nota de Crédito (05)</option>
                  <option value="ND">Nota de Débito (06)</option>
                  <option value="RETENCION">Comprobante de Retención (07)</option>
                  <option value="EXPORTACION">Exportación (11)</option>
                  <option value="SUJETO_EXCLUIDO">Sujeto Excluido (14)</option>
                </select>
              </label>

              <label>
                Fecha de emisión <span aria-hidden="true">*</span>
                <input
                  type="date"
                  value={draft.fechaEmision}
                  min={dteMinIso()}
                  max={utcTodayIso()}
                  onChange={(event) =>
                    setDraft({ ...draft, fechaEmision: event.target.value })
                  }
                  onBlur={() => markTouched('fechaEmision')}
                  aria-invalid={Boolean(fieldErrors.fechaEmision)}
                />
                <small className={fieldErrors.fechaEmision ? 'dte-field-error' : undefined}>
                  {fieldErrors.fechaEmision || 'Fecha del documento original.'}
                </small>
              </label>

              <label>
                Código de establecimiento <span aria-hidden="true">*</span>
                <input
                  maxLength={8}
                  value={draft.codigoEstablecimiento}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      codigoEstablecimiento: formatCodigoEstablecimiento(event.target.value),
                    })
                  }
                  onBlur={() => markTouched('codigoEstablecimiento')}
                  placeholder="M001P001"
                  aria-invalid={Boolean(fieldErrors.codigoEstablecimiento)}
                />
                <small
                  className={
                    fieldErrors.codigoEstablecimiento ? 'dte-field-error' : undefined
                  }
                >
                  {fieldErrors.codigoEstablecimiento || '8 caracteres (ej. M001P001).'}
                </small>
              </label>

              <label className="dte-form-full">
                Correlativo <span aria-hidden="true">*</span>
                <input
                  maxLength={15}
                  value={draft.correlativo}
                  onChange={(event) =>
                    setDraft({ ...draft, correlativo: formatCorrelativo(event.target.value) })
                  }
                  onBlur={() => markTouched('correlativo')}
                  placeholder="000000000000001"
                  aria-invalid={Boolean(fieldErrors.correlativo)}
                />
                <small className={fieldErrors.correlativo ? 'dte-field-error' : undefined}>
                  {fieldErrors.correlativo ||
                    'Solo números. Se rellena con ceros a la izquierda hasta 15 dígitos.'}
                </small>
              </label>

              <div className="dte-control-preview">
                <span>Número de control:</span>
                <strong>{numeroControl}</strong>
              </div>

              <label className="dte-form-full">
                Código de generación <span aria-hidden="true">*</span>
                <input
                  maxLength={36}
                  value={draft.codigoGeneracion}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      codigoGeneracion: formatCodigoGeneracionInput(event.target.value),
                    })
                  }
                  onBlur={() => markTouched('codigoGeneracion')}
                  placeholder="C6A9868C-028D-421B-A9A0-36274CECC2C7"
                  aria-invalid={Boolean(fieldErrors.codigoGeneracion)}
                />
                <small
                  className={fieldErrors.codigoGeneracion ? 'dte-field-error' : undefined}
                >
                  {fieldErrors.codigoGeneracion ||
                    'UUID de 36 caracteres (8-4-4-4-12). Solo hexadecimal (0-9, A-F).'}
                </small>
              </label>

              <label className="dte-form-full">
                Sello de recepción
                <input
                  maxLength={40}
                  value={draft.selloRecepcion}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      selloRecepcion: event.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 40),
                    })
                  }
                  onBlur={() => markTouched('selloRecepcion')}
                  placeholder="Sello de 40 caracteres (opcional)"
                  aria-invalid={Boolean(fieldErrors.selloRecepcion)}
                />
                <small className={fieldErrors.selloRecepcion ? 'dte-field-error' : undefined}>
                  {fieldErrors.selloRecepcion ||
                    'Si el proveedor ya transmitió el DTE, pega aquí el sello de 40 caracteres.'}
                </small>
              </label>

              <label className="dte-form-full">
                Tercero (receptor) <span aria-hidden="true">*</span>
                <select
                  value={draft.idTercero}
                  onChange={(event) => setDraft({ ...draft, idTercero: event.target.value })}
                  onBlur={() => markTouched('idTercero')}
                  aria-invalid={Boolean(fieldErrors.idTercero)}
                >
                  <option value="" disabled>
                    Selecciona un tercero…
                  </option>
                  {terceros.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                      {t.nit ? ` · ${t.nit}` : ''}
                    </option>
                  ))}
                </select>
                <small className={fieldErrors.idTercero ? 'dte-field-error' : undefined}>
                  {fieldErrors.idTercero ||
                    'El receptor es obligatorio. Si no está en la lista, regístralo en Terceros.'}
                </small>
              </label>

              <p className="dte-form-section-title">Montos</p>

              <label>
                Monto gravado <span aria-hidden="true">*</span>
                <input
                  inputMode="decimal"
                  value={draft.montoGravado}
                  onChange={(event) =>
                    handleMontoGravadoChange(formatMontoInput(event.target.value))
                  }
                  onBlur={() => markTouched('montoGravado')}
                  placeholder="0.00"
                  aria-invalid={Boolean(fieldErrors.montoGravado)}
                />
                <small className={fieldErrors.montoGravado ? 'dte-field-error' : undefined}>
                  {fieldErrors.montoGravado || 'Base sin IVA. El IVA se calcula al 13%.'}
                </small>
              </label>

              <label>
                Monto exento
                <input
                  inputMode="decimal"
                  value={draft.montoExento}
                  onChange={(event) =>
                    handleMontoExentoChange(formatMontoInput(event.target.value))
                  }
                  placeholder="0.00"
                />
              </label>

              <label>
                IVA (13%)
                <input
                  inputMode="decimal"
                  value={draft.iva}
                  onChange={(event) =>
                    setDraft({ ...draft, iva: formatMontoInput(event.target.value) })
                  }
                  placeholder="0.00"
                />
              </label>

              <label>
                Total
                <input
                  inputMode="decimal"
                  value={draft.total}
                  onChange={(event) =>
                    setDraft({ ...draft, total: formatMontoInput(event.target.value) })
                  }
                  onBlur={() => markTouched('total')}
                  placeholder="0.00"
                  aria-invalid={Boolean(fieldErrors.total)}
                />
                <small className={fieldErrors.total ? 'dte-field-error' : undefined}>
                  {fieldErrors.total || 'Debe coincidir con gravado + exento + IVA.'}
                </small>
              </label>

              <p className="dte-hint">
                El número de control se arma automáticamente con el tipo de DTE, el código de
                establecimiento y el correlativo. Cada tipo tiene su propia serie correlativa.
              </p>

              {formError && (
                <p className="dte-form-error" role="alert">
                  {formError}
                </p>
              )}

              <footer className="dte-form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeForm}
                  disabled={isSaving}
                >
                  Cancelar
                </button>
                <button type="submit" className="primary-button" disabled={isSaving}>
                  {isSaving ? 'Guardando…' : 'Registrar DTE'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

export default DteModule
