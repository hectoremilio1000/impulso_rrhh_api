import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  fuenteDeSolicitud,
  limiteResumen,
  resumirExamen,
  vigentePorCandidato,
  type ExamenFila,
} from '#services/candidatos_resumen'

const d = (iso: string) => DateTime.fromISO(iso, { zone: 'utc' })

test.group('Resumen de candidatos · origen de la solicitud', () => {
  test('Talento (dominio, vercel, previews y app Android) se marca como talento', ({ assert }) => {
    assert.equal(fuenteDeSolicitud('https://talento.growthsuite.com.mx'), 'talento')
    assert.equal(fuenteDeSolicitud('https://growthsuite-talento.vercel.app'), 'talento')
    assert.equal(
      fuenteDeSolicitud('https://growthsuite-talento-abc123-hectoremilio1000-s-team.vercel.app'),
      'talento'
    )
    assert.equal(fuenteDeSolicitud('https://localhost'), 'talento')
  })

  test('Impulso, imitaciones o sin origen quedan como public_apply', ({ assert }) => {
    assert.equal(fuenteDeSolicitud('https://impulso-admin-front-page.vercel.app'), 'public_apply')
    assert.equal(fuenteDeSolicitud('https://www.impulsorestaurantero.com'), 'public_apply')
    assert.equal(fuenteDeSolicitud('http://talento.growthsuite.com.mx'), 'public_apply')
    assert.equal(fuenteDeSolicitud('https://talento.growthsuite.com.mx.evil.com'), 'public_apply')
    assert.equal(fuenteDeSolicitud(undefined), 'public_apply')
    assert.equal(fuenteDeSolicitud(''), 'public_apply')
  })
})

test.group('Resumen de candidatos · examen vigente', () => {
  const fila = (p: Partial<ExamenFila> & { candidateId: number }): ExamenFila => ({
    score: null,
    passed: null,
    takenAt: null,
    assignedAt: d('2026-11-01T00:00:00Z'),
    roleCode: 'waiter',
    ...p,
  })

  test('gana el presentado más reciente', ({ assert }) => {
    const m = vigentePorCandidato([
      fila({ candidateId: 1, score: 50, passed: 0, takenAt: d('2026-11-02T00:00:00Z') }),
      fila({ candidateId: 1, score: '78.5', passed: 1, takenAt: d('2026-11-05T00:00:00Z') }),
    ])
    assert.deepEqual(m.get(1), {
      estado: 'por_calificar',
      score: 78.5,
      passed: true,
      decision: null,
      requiereRevision: false,
      takenAt: '2026-11-05T00:00:00.000Z',
      roleCode: 'waiter',
      instrument: null,
    })
  })

  test('un presentado gana a un asignado más nuevo sin presentar', ({ assert }) => {
    const m = vigentePorCandidato([
      fila({ candidateId: 2, score: 60, takenAt: d('2026-11-02T00:00:00Z') }),
      fila({ candidateId: 2, assignedAt: d('2026-11-20T00:00:00Z') }),
    ])
    assert.equal(m.get(2)?.score, 60)
  })

  test('sin presentar: el asignado más reciente, con calificación vacía', ({ assert }) => {
    const m = vigentePorCandidato([
      fila({ candidateId: 3, roleCode: 'hostess', assignedAt: d('2026-11-01T00:00:00Z') }),
      fila({ candidateId: 3, roleCode: 'general_manager', assignedAt: d('2026-11-03T00:00:00Z') }),
    ])
    assert.deepEqual(m.get(3), {
      estado: 'sin_presentar',
      score: null,
      passed: null,
      decision: null,
      requiereRevision: false,
      takenAt: null,
      roleCode: 'general_manager',
      instrument: null,
    })
  })

  test('cada candidato por separado; candidato sin exámenes no aparece', ({ assert }) => {
    const m = vigentePorCandidato([
      fila({ candidateId: 4, score: 10, takenAt: d('2026-11-02T00:00:00Z') }),
      fila({ candidateId: 5, score: 90, takenAt: d('2026-11-02T00:00:00Z') }),
    ])
    assert.equal(m.get(4)?.score, 10)
    assert.equal(m.get(5)?.score, 90)
    assert.isUndefined(m.get(6))
  })
})

test.group('Resumen de candidatos · lo que se toma del reporte', () => {
  test('competencias v2.8: calificado sin puntaje global', ({ assert }) => {
    const r = resumirExamen({
      candidateId: 1,
      takenAt: d('2026-11-25T00:00:00Z'),
      aiReportJson: { score: null, decision: 'orientativo', alerta: { requiereRevision: false } },
    })
    assert.equal(r.estado, 'calificado')
    assert.isNull(r.score)
    assert.equal(r.decision, 'orientativo')
    assert.isFalse(r.requiereRevision)
  })

  test('práctico: puntaje del reporte y revisión humana requerida', ({ assert }) => {
    const r = resumirExamen({
      candidateId: 1,
      takenAt: d('2026-11-25T00:00:00Z'),
      score: null,
      aiReportJson: {
        score: 0,
        decision: 'requiere_revision',
        alerta: { requiereRevision: false },
        revisionHumana: { requerida: true },
      },
    })
    assert.equal(r.score, 0)
    assert.equal(r.decision, 'requiere_revision')
    assert.isTrue(r.requiereRevision)
  })

  test('presentado sin reporte: por calificar', ({ assert }) => {
    assert.equal(
      resumirExamen({ candidateId: 1, takenAt: d('2026-11-25T00:00:00Z') }).estado,
      'por_calificar'
    )
  })
})

test.group('Resumen de candidatos · tope por página', () => {
  test('default 20, mínimo 1, máximo 100', ({ assert }) => {
    assert.equal(limiteResumen(undefined), 20)
    assert.equal(limiteResumen('abc'), 20)
    assert.equal(limiteResumen(0), 20)
    assert.equal(limiteResumen(50), 50)
    assert.equal(limiteResumen('500'), 100)
  })
})
