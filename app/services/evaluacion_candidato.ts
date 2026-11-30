/**
 * Radar y veredicto Guidara de un candidato, calculados en el servidor.
 *
 * Réplica fiel de lo que arma el panel de Impulso (AssessmentsPanel.tsx +
 * lib/evaluationRole.ts + lib/guidaraDecision.ts), para que el Centro de
 * Control lo muestre sin copiar la lógica en otro navegador. Las reglas viven
 * en services/guidara/* (copia sin cambios de los archivos del panel).
 *
 * Solo aplica a los bancos anteriores al catálogo (6 puestos con umbrales):
 * los exámenes del catálogo (piloto v2.8) se leen por evidencia, sin
 * veredicto automático, igual que en Impulso.
 */
import {
  evaluateCandidate,
  type CompetenciesGuidara,
  type EvaluationResult,
} from './guidara/decision.js'
import {
  EJES_ORDER,
  THRESHOLDS_BY_ROLE,
  getAggregationForRole,
  getThresholdsForRole,
  type Eje,
  type RoleCode as RolGuidara,
} from './guidara/thresholds.js'
import { fingerprintAnswers } from '#services/bank_fingerprint'
import { CURRENT_BANK_FINGERPRINT, evaluatedRoleOf, type ExamKind } from '#services/role_catalog'

export type ExamenParaEvaluar = {
  id: number
  takenAt?: unknown
  assignedAt?: unknown
  score?: number | string | null
  roleCode?: string | null
  testName?: string | null
  instrument?: string | null
  supersededById?: number | null
  bankFingerprint?: string | null
  answersJson?: unknown
  aiReportJson?: unknown
}

type Reporte = Record<string, any> | null

const reporte = (t: ExamenParaEvaluar | null): Reporte =>
  t?.aiReportJson && typeof t.aiReportJson === 'object'
    ? (t.aiReportJson as Record<string, any>)
    : null

const millis = (v: unknown): number => {
  if (!v) return 0
  if (typeof (v as any).toMillis === 'function') return (v as any).toMillis()
  const n = new Date(v as any).getTime()
  return Number.isFinite(n) ? n : 0
}

/** El examen vigente: no reemplazado, el más reciente (presentado o asignado). */
export function vigente<T extends ExamenParaEvaluar>(xs: T[]): T | null {
  return (
    xs
      .filter((x) => !x.supersededById)
      .sort((a, b) => millis(b.takenAt ?? b.assignedAt) - millis(a.takenAt ?? a.assignedAt))[0] ??
    null
  )
}

export function esCatalogo(rep: Reporte): boolean {
  return rep?.estrategia === 'evidencia' && Array.isArray(rep?.competencias)
}

/** Igual que gradingValidityOf del panel, con las huellas vigentes del servidor. */
export function validezCalificacion(
  kind: ExamKind,
  t: ExamenParaEvaluar
): 'valid' | 'older_bank' | 'mixed_bank_grading' | 'unknown_bank' | null {
  if (!t.takenAt) return null
  const role = evaluatedRoleOf(kind, t)
  if (!role) return null
  const fp = t.bankFingerprint ?? fingerprintAnswers(t.answersJson)
  const rep = reporte(t)
  if (rep?.evaluationContext?.bankIsCurrent === true) return 'valid'
  const current = CURRENT_BANK_FINGERPRINT[kind][role] ?? null
  const etiquetadoActual = kind === 'psych' && rep?.estrategia === 'por_eje'
  if (fp && fp === current) return 'valid'
  if (etiquetadoActual) return 'mixed_bank_grading'
  return fp ? 'older_bank' : 'unknown_bank'
}

/** Igual que gradedRoleOf del panel: con qué puesto se lee, o null si no hay veredicto. */
export function puestoCalificado(t: ExamenParaEvaluar | null): string | null {
  if (!t || !t.takenAt || t.supersededById) return null
  const status = reporte(t)?.status
  if (status === 'role_review_required' || status === 'grading_failed') return null
  if (validezCalificacion('psych', t) === 'mixed_bank_grading') return null
  return evaluatedRoleOf('psych', t)
}

export type EjeRadar = {
  eje: Eje
  label: string
  categoria: string
  score: number | null
  verde: number
  amarillo: number
  banda: string
  evidence: string | null
}

export type EvaluacionGuidara =
  | { aplica: false; motivo: 'sin_competencias' | 'catalogo' | 'sin_umbral' | 'sin_veredicto' }
  | {
      aplica: true
      roleCode: RolGuidara
      ejes: EjeRadar[]
      resultado: EvaluationResult
      practicoRequiereRevision: boolean
    }

export function evaluarCandidato(
  psychTests: ExamenParaEvaluar[],
  practicalTests: ExamenParaEvaluar[]
): EvaluacionGuidara {
  const psych = vigente(psychTests)
  const prac = vigente(practicalTests)
  const rep = reporte(psych)
  const base = rep?.competenciesGuidara as CompetenciesGuidara | undefined
  if (!base) return { aplica: false, motivo: 'sin_competencias' }
  if (esCatalogo(rep)) return { aplica: false, motivo: 'catalogo' }

  const rol = puestoCalificado(psych)
  if (!rol) return { aplica: false, motivo: 'sin_veredicto' }
  if (!(rol in THRESHOLDS_BY_ROLE)) return { aplica: false, motivo: 'sin_umbral' }
  const roleCode = rol as RolGuidara

  // El práctico presentado alimenta conocimientos_practicos (igual que el panel).
  const pracScore = prac?.score !== null && prac?.score !== undefined ? Number(prac.score) : null
  const competencias: CompetenciesGuidara =
    prac?.takenAt && pracScore !== null && Number.isFinite(pracScore)
      ? {
          ...base,
          conocimientos_practicos: {
            score: pracScore,
            evidence: `Examen práctico presentado (score ${pracScore}).`,
          },
        }
      : base

  const config = getThresholdsForRole(roleCode)
  const resultado = evaluateCandidate(competencias, config, getAggregationForRole(roleCode))
  const ejes: EjeRadar[] = EJES_ORDER.map((eje) => ({
    eje,
    label: config[eje].labelEs,
    categoria: config[eje].categoria,
    score: competencias[eje]?.score ?? null,
    verde: config[eje].verde,
    amarillo: config[eje].amarillo,
    banda: resultado.bands[eje],
    evidence: competencias[eje]?.evidence ?? null,
  }))
  return {
    aplica: true,
    roleCode,
    ejes,
    resultado,
    practicoRequiereRevision: Boolean(reporte(prac)?.alerta?.requiereRevision),
  }
}
