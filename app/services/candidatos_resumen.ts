/**
 * Lista resumida de candidatos para el Centro de Control (GrowthSuite).
 * Spec: «Talento en el Centro de Control», pieza 8.2.
 */

/** Origen de la solicitud pública según el sitio que la mandó. */
export function fuenteDeSolicitud(origin: string | undefined | null): 'talento' | 'public_apply' {
  const o = String(origin ?? '').trim()
  if (o === 'https://talento.growthsuite.com.mx') return 'talento'
  if (o === 'https://growthsuite-talento.vercel.app') return 'talento'
  if (/^https:\/\/growthsuite-talento-[a-z0-9-]+-hectoremilio1000-s-team\.vercel\.app$/.test(o))
    return 'talento'
  // App Android de Talento (Capacitor sirve el bundle desde https://localhost)
  if (o === 'https://localhost') return 'talento'
  return 'public_apply'
}

export type ExamenFila = {
  candidateId: number
  score?: number | string | null
  passed?: boolean | number | null
  takenAt?: { toMillis(): number; toISO(): string | null } | null
  assignedAt?: { toMillis(): number } | null
  roleCode?: string | null
  instrument?: string | null
  aiReportJson?: unknown
}

export type EstadoExamen = 'sin_presentar' | 'por_calificar' | 'calificado'

export type ExamenResumen = {
  estado: EstadoExamen
  /** Puntaje orientativo (práctico). Competencias v2.8 no tiene global: null. */
  score: number | null
  passed: boolean | null
  /** decision del calificador tal cual (p. ej. "orientativo", "requiere_revision"). */
  decision: string | null
  requiereRevision: boolean
  takenAt: string | null
  roleCode: string | null
  instrument: string | null
}

function numero(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** Lo que la lista necesita del reporte del calificador, sin mandar el reporte. */
export function resumirExamen(f: ExamenFila): ExamenResumen {
  const rep =
    f.aiReportJson && typeof f.aiReportJson === 'object'
      ? (f.aiReportJson as Record<string, any>)
      : null
  const estado: EstadoExamen = !f.takenAt ? 'sin_presentar' : rep ? 'calificado' : 'por_calificar'
  return {
    estado,
    score: numero(f.score) ?? (rep ? numero(rep.score) : null),
    passed: f.passed === null || f.passed === undefined ? null : Boolean(f.passed),
    decision: rep && typeof rep.decision === 'string' ? rep.decision : null,
    requiereRevision: Boolean(rep?.alerta?.requiereRevision || rep?.revisionHumana?.requerida),
    takenAt: f.takenAt ? f.takenAt.toISO() : null,
    roleCode: f.roleCode ?? null,
    instrument: f.instrument ?? null,
  }
}

/**
 * El examen vigente de cada candidato: el presentado más reciente; si ninguno
 * se ha presentado, el asignado más reciente. Se asume que ya vienen solo los
 * no reemplazados (superseded_by_id IS NULL).
 */
export function vigentePorCandidato(filas: ExamenFila[]): Map<number, ExamenResumen> {
  const mejor = new Map<number, ExamenFila>()
  const clave = (f: ExamenFila): [number, number] => [
    f.takenAt ? 1 : 0,
    (f.takenAt ?? f.assignedAt)?.toMillis() ?? 0,
  ]
  for (const f of filas) {
    const actual = mejor.get(f.candidateId)
    if (!actual) {
      mejor.set(f.candidateId, f)
      continue
    }
    const [a1, a2] = clave(actual)
    const [b1, b2] = clave(f)
    if (b1 > a1 || (b1 === a1 && b2 > a2)) mejor.set(f.candidateId, f)
  }
  const out = new Map<number, ExamenResumen>()
  for (const [id, f] of mejor) out.set(id, resumirExamen(f))
  return out
}

/** Tope de renglones por página para la lista resumida. */
export function limiteResumen(valor: unknown): number {
  const n = Math.trunc(Number(valor))
  if (!Number.isFinite(n) || n < 1) return 20
  return Math.min(n, 100)
}
