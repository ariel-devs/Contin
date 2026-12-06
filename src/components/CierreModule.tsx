import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { apiRequest } from '../services/accountingApi'
import type { Book, Company, LoginSession } from '../types/accounting'
import { formatMoney, formatShortDate } from '../utils/format'
import { Icon } from './Icon'
import './CierreModule.css'

type MovimientoCierre = {
  idPartida: number
  numeroPartida: number
  fecha: string
  concepto: string
  clasificacion: string
  codigo: string
  naturaleza: string
  saldo: number
}

type CierreResponse = {
  movimientos: MovimientoCierre[]
}

function CierreModule({
  session,
  company,
  book,
}: {
  session: LoginSession
  company: Company
  book?: Book
}) {
  const initialDesde = book?.fechaInicio.slice(0, 10) ?? ''
  const initialHasta = book?.fechaFin.slice(0, 10) ?? ''
  const [desde, setDesde] = useState(initialDesde)
  const [hasta, setHasta] = useState(initialHasta)
  const [data, setData] = useState<CierreResponse | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(initialDesde && initialHasta))
  const [error, setError] = useState('')
  const [exito, setExito] = useState('')

  const cargarDatos = useCallback(async (fechaIni: string, fechaFin: string) => {
    setIsLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({
        fecha_inicio: fechaIni,
        fecha_fin: fechaFin,
        id_empresa: String(company.id),
      })
      const result = await apiRequest<CierreResponse>(session, `/api/reportes/partidas-cierre?${query.toString()}`)
      setData(result)
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'No fue posible consultar las partidas de cierre.')
    } finally {
      setIsLoading(false)
    }
  }, [company.id, session])

  useEffect(() => {
    if (!initialDesde || !initialHasta) return
    const timeoutId = window.setTimeout(() => {
      void cargarDatos(initialDesde, initialHasta)
    }, 0)
    return () => window.clearTimeout(timeoutId)
  }, [cargarDatos, initialDesde, initialHasta])

  async function handleGenerarCierre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!desde || !hasta) {
      setError('Selecciona las fechas de inicio y fin.')
      return
    }
    if (desde > hasta) {
      setError('La fecha de inicio no puede ser mayor que la fecha de fin.')
      return
    }

    setIsLoading(true)
    setError('')
    setExito('')

    try {
      // 1. Mandar a generar el cierre (POST)
      if (!book) throw new Error('No hay un libro seleccionado')

      await apiRequest(session, `/api/companies/${company.id}/books/${book.id}/cierre`, {
        method: 'POST',
        body: JSON.stringify({ fechaInicio: desde, fechaFin: hasta }),
      })

      setExito('¡Partida de cierre generada y contabilizada correctamente!')

      // 2. Recargar la tabla
      await cargarDatos(desde, hasta)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al generar el cierre contable.')
    } finally {
      setIsLoading(false)
    }
  }

  const movimientos = data?.movimientos ?? []

  const totalIngresos = movimientos
    .filter((m) => m.clasificacion === 'INGRESO')
    .reduce((sum, m) => sum + Math.abs(m.saldo), 0)

  const totalGastos = movimientos
    .filter((m) => m.clasificacion === 'GASTO' || m.clasificacion === 'COSTO')
    .reduce((sum, m) => sum + Math.abs(m.saldo), 0)

  const utilidad = totalIngresos - totalGastos

  return (
    <section className="cierre-module">
      <header className="page-heading cierre-heading">
        <div>
          <span className="section-eyebrow">REPORTES CONTABLES</span>
          <h1>Partidas de cierre</h1>
          <p>
            Estado de resultados de <strong>{company.nombre}</strong> para el período seleccionado.
          </p>
        </div>
      </header>

      <form className="cierre-filters" onSubmit={handleGenerarCierre}>
        <label>
          Fecha inicio
          <input
            aria-label="Fecha de inicio"
            type="date"
            value={desde}
            onChange={(event) => setDesde(event.target.value)}
          />
        </label>
        <label>
          Fecha fin
          <input
            aria-label="Fecha de fin"
            type="date"
            value={hasta}
            onChange={(event) => setHasta(event.target.value)}
          />
        </label>
        <button className="primary-button" type="submit" disabled={isLoading}>
          <Icon name={isLoading ? "refresh" : "check"} size={16} />
          {isLoading ? 'Procesando...' : 'Generar Cierre Contable'}
        </button>
      </form>

      {error && (
        <div className="cierre-error" role="alert">
          <Icon name="warning" size={16} />
          <span>{error}</span>
        </div>
      )}

      {exito && (
        <div className="cierre-success" role="alert" style={{ color: 'green', marginBottom: '15px', padding: '10px', background: '#eefaf2', borderRadius: '5px' }}>
          <Icon name="check" size={16} />
          <span>{exito}</span>
        </div>
      )}

      <section className="cierre-summary" aria-label="Resumen del estado de resultados">
        <article className="cierre-summary-card">
          <span className="cierre-summary-label">Total Ingresos</span>
          <strong className="cierre-summary-value">{formatMoney(totalIngresos)}</strong>
          <small>Cuentas de resultado acreedor</small>
        </article>
        <article className="cierre-summary-card">
          <span className="cierre-summary-label">Total Gastos</span>
          <strong className="cierre-summary-value">{formatMoney(totalGastos)}</strong>
          <small>Costos y gastos del período</small>
        </article>
        <article
          className={`cierre-summary-card cierre-summary-card--result${utilidad >= 0 ? ' cierre-summary-card--positive' : ' cierre-summary-card--negative'}`}
        >
          <span className="cierre-summary-label">Utilidad / Pérdida</span>
          <strong className="cierre-summary-value">{formatMoney(utilidad)}</strong>
          <small>{utilidad >= 0 ? 'Resultado positivo' : 'Resultado negativo'}</small>
        </article>
      </section>

      <div className="cierre-card">
        {isLoading && !movimientos.length ? (
          <div className="cierre-empty">
            <span className="loading-spinner" />
            Calculando cierre...
          </div>
        ) : movimientos.length === 0 ? (
          <div className="cierre-empty">
            <span className="cierre-empty-icon">
              <Icon name="closing" size={22} />
            </span>
            <h2>No hay movimientos en este período</h2>
            <p>No se encontraron ingresos ni gastos para el rango de fechas seleccionado.</p>
          </div>
        ) : (
          <div className="cierre-table-scroll">
            <table className="cierre-table">
              <thead>
                <tr>
                  <th>Partida</th>
                  <th>Fecha</th>
                  <th>Código</th>
                  <th>Concepto</th>
                  <th className="cierre-amount">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {movimientos.map((mov) => (
                  <tr key={`${mov.idPartida}-${mov.codigo}`}>
                    <td className="cierre-code">{mov.numeroPartida}</td>
                    <td className="cierre-date">{formatShortDate(mov.fecha)}</td>
                    <td className="cierre-code">{mov.codigo}</td>
                    <td className="cierre-concept">{mov.concepto}</td>
                    <td
                      className={`cierre-amount${mov.saldo >= 0 ? ' cierre-amount--positive' : ' cierre-amount--negative'}`}
                    >
                      {formatMoney(mov.saldo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
export default CierreModule
