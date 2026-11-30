import { test } from '@japa/runner'
import { evaluarCandidato, type ExamenParaEvaluar } from '#services/evaluacion_candidato'
import { CURRENT_BANK_FINGERPRINT } from '#services/role_catalog'

const ejes = (v: Record<string, number | null>) =>
  Object.fromEntries(
    [
      'optimismo_bondadoso',
      'inteligencia_curiosa',
      'etica_trabajo',
      'empatia',
      'autoconciencia',
      'integridad',
      'conocimientos_practicos',
    ].map((k) => [k, { score: k in v ? v[k] : 85, evidence: `ev ${k}` }])
  )

const psychMesero = (over: Partial<ExamenParaEvaluar> = {}): ExamenParaEvaluar => ({
  id: 1,
  takenAt: '2026-11-01T10:00:00Z',
  roleCode: 'waiter',
  instrument: 'impulso_psych',
  bankFingerprint: CURRENT_BANK_FINGERPRINT.psych.waiter ?? null,
  aiReportJson: { competenciesGuidara: ejes({ conocimientos_practicos: null }) },
  ...over,
})

test.group('Evaluación Guidara del candidato', () => {
  test('banco anterior con práctico presentado: aplica y el práctico alimenta conocimientos', ({
    assert,
  }) => {
    const r = evaluarCandidato(
      [psychMesero()],
      [{ id: 9, takenAt: '2026-11-01T11:00:00Z', score: 92, roleCode: 'waiter' }]
    )
    assert.isTrue(r.aplica)
    if (!r.aplica) return
    assert.equal(r.roleCode, 'waiter')
    assert.lengthOf(r.ejes, 7)
    const cp = r.ejes.find((e) => e.eje === 'conocimientos_practicos')!
    assert.equal(cp.score, 92)
    assert.include(String(cp.evidence), 'práctico')
    assert.notEqual(r.resultado.decision, 'INCOMPLETO')
  })

  test('sin práctico: conocimientos pendiente', ({ assert }) => {
    const r = evaluarCandidato([psychMesero()], [])
    assert.isTrue(r.aplica)
    if (!r.aplica) return
    assert.isNull(r.ejes.find((e) => e.eje === 'conocimientos_practicos')!.score)
    assert.isTrue(r.resultado.pendingPractical)
  })

  test('examen del catálogo (piloto): no aplica', ({ assert }) => {
    const r = evaluarCandidato(
      [
        psychMesero({
          roleCode: 'hostess',
          aiReportJson: {
            estrategia: 'evidencia',
            competencias: [],
            competenciesGuidara: ejes({}),
          },
        }),
      ],
      []
    )
    assert.deepEqual(r, { aplica: false, motivo: 'catalogo' })
  })

  test('calificado con etiquetas actuales sobre un banco anterior: sin veredicto', ({ assert }) => {
    const r = evaluarCandidato(
      [
        psychMesero({
          bankFingerprint: 'otro-banco',
          aiReportJson: { estrategia: 'por_eje', competenciesGuidara: ejes({}) },
        }),
      ],
      []
    )
    assert.deepEqual(r, { aplica: false, motivo: 'sin_veredicto' })
  })

  test('detenido por revisión de puesto o sin presentar: sin veredicto', ({ assert }) => {
    const enRevision = psychMesero({
      aiReportJson: { status: 'role_review_required', competenciesGuidara: ejes({}) },
    })
    assert.deepEqual(evaluarCandidato([enRevision], []), { aplica: false, motivo: 'sin_veredicto' })
    assert.deepEqual(evaluarCandidato([psychMesero({ takenAt: null })], []), {
      aplica: false,
      motivo: 'sin_veredicto',
    })
  })

  test('se lee el examen vigente, no el reemplazado', ({ assert }) => {
    const viejo = psychMesero({ id: 1, supersededById: 2, takenAt: '2026-11-05T00:00:00Z' })
    const nuevo = psychMesero({
      id: 2,
      takenAt: '2026-11-02T00:00:00Z',
      aiReportJson: {
        competenciesGuidara: ejes({ integridad: 10, conocimientos_practicos: null }),
      },
    })
    const r = evaluarCandidato([viejo, nuevo], [])
    assert.isTrue(r.aplica)
    if (!r.aplica) return
    assert.equal(r.ejes.find((e) => e.eje === 'integridad')!.score, 10)
  })

  test('sin reporte de competencias: no aplica', ({ assert }) => {
    assert.deepEqual(evaluarCandidato([], []), { aplica: false, motivo: 'sin_competencias' })
  })
})
