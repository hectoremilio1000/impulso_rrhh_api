import type { HttpContext } from '@adonisjs/core/http'
import Candidate from '#models/candidate'
import Stage from '#models/stage'
import { setStageTx } from '#services/stage_service'
import PsychTest from '#models/psych_test'
import PracticalTest from '#models/practical_test'
import { limiteResumen, vigentePorCandidato } from '#services/candidatos_resumen'
import { evaluarCandidato } from '#services/evaluacion_candidato'

export default class CandidatesController {
  async index({ request }: HttpContext) {
    const q = String(request.input('q') || '').trim()
    const stageId = request.input('stageId')
    const page = Number(request.input('page') || 1)
    const limit = Number(request.input('limit') || 20)

    const query = Candidate.query()
      .preload('currentStage') // 👈
      .orderBy('updated_at', 'desc')

    if (q) {
      query.where((b) => {
        b.whereILike('first_name', `%${q}%`)
          .orWhereILike('last_name', `%${q}%`)
          .orWhereILike('email', `%${q}%`)
          .orWhereILike('phone', `%${q}%`)
          .orWhereILike('whatsapp', `%${q}%`)
          .orWhereILike('desired_role', `%${q}%`)
      })
    }
    if (stageId) query.where('current_stage_id', stageId)

    return query.paginate(page, limit)
  }

  /**
   * Lista resumida para el Centro de Control: una página de candidatos con su
   * etapa y el examen vigente de cada tipo. Número fijo de consultas por
   * página (candidatos + conteo, psych, práctico, etapas), sin importar cuántos
   * renglones traiga. Solo lectura.
   */
  async summary({ request }: HttpContext) {
    const q = String(request.input('q') || '').trim()
    const stageId = request.input('stageId')
    const source = String(request.input('source') || '').trim()
    const roleCode = String(request.input('roleCode') || '').trim()
    const page = Math.max(1, Math.trunc(Number(request.input('page') || 1)) || 1)
    const limit = limiteResumen(request.input('limit'))

    const query = Candidate.query().preload('currentStage').orderBy('created_at', 'desc')
    if (q) {
      query.where((b) => {
        b.whereILike('first_name', `%${q}%`)
          .orWhereILike('last_name', `%${q}%`)
          .orWhereILike('email', `%${q}%`)
          .orWhereILike('phone', `%${q}%`)
          .orWhereILike('whatsapp', `%${q}%`)
      })
    }
    if (stageId) query.where('current_stage_id', stageId)
    if (source) query.where('source', source)
    if (roleCode) {
      query.where((b) => {
        b.whereExists((s) =>
          s
            .from('psych_tests')
            .whereColumn('psych_tests.candidate_id', 'candidates.id')
            .whereNull('psych_tests.superseded_by_id')
            .where('psych_tests.role_code', roleCode)
        ).orWhereExists((s) =>
          s
            .from('practical_tests')
            .whereColumn('practical_tests.candidate_id', 'candidates.id')
            .whereNull('practical_tests.superseded_by_id')
            .where('practical_tests.role_code', roleCode)
        )
      })
    }

    const pagina = await query.paginate(page, limit)
    const ids = pagina.all().map((c) => c.id)

    const [psych, practical, stages] = await Promise.all([
      ids.length
        ? PsychTest.query().whereIn('candidate_id', ids).whereNull('superseded_by_id')
        : Promise.resolve([] as PsychTest[]),
      ids.length
        ? PracticalTest.query().whereIn('candidate_id', ids).whereNull('superseded_by_id')
        : Promise.resolve([] as PracticalTest[]),
      Stage.query().orderBy('sort_order', 'asc'),
    ])
    const psychPor = vigentePorCandidato(psych)
    const practicalPor = vigentePorCandidato(practical)

    return {
      meta: {
        total: pagina.total,
        perPage: pagina.perPage,
        currentPage: pagina.currentPage,
        lastPage: pagina.lastPage,
      },
      stages: stages.map((s) => ({ id: s.id, code: s.code, name: s.name, sortOrder: s.sortOrder })),
      data: pagina.all().map((c) => ({
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        phone: c.phone ?? null,
        desiredRole: c.desiredRole ?? null,
        source: c.source ?? null,
        createdAt: c.createdAt?.toISO() ?? null,
        stage: c.currentStage ? { id: c.currentStage.id, name: c.currentStage.name } : null,
        psych: psychPor.get(c.id) ?? null,
        practical: practicalPor.get(c.id) ?? null,
      })),
    }
  }

  /**
   * Radar y veredicto Guidara del candidato (bancos anteriores al catálogo),
   * calculados aquí para que el Centro de Control no copie la lógica. Solo
   * lectura. Ver services/evaluacion_candidato.ts.
   */
  async evaluacion({ params, response }: HttpContext) {
    const id = Number(params.id)
    if (!Number.isInteger(id) || id <= 0) return response.notFound({ error: 'Candidate not found' })
    const existe = await Candidate.find(id)
    if (!existe) return response.notFound({ error: 'Candidate not found' })
    const [psych, practical] = await Promise.all([
      PsychTest.query().where('candidate_id', id),
      PracticalTest.query().where('candidate_id', id),
    ])
    return evaluarCandidato(psych, practical)
  }

  async store({ request }: HttpContext) {
    const body = request.only([
      'firstName',
      'lastName',
      'email',
      'phone',
      'whatsapp',
      'desiredRole',
      'salaryExpectation',
      'desiredWeeklyTips',
      'street',
      'extNumber',
      'intNumber',
      'neighborhood',
      'city',
      'state',
      'postalCode',
      'country',
      'lat',
      'lng',
      'mapsPlaceId',
      'source',
      'notes',
      'stageId',
      'stageCode',
    ])

    const c = await Candidate.create({
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email ?? null,
      phone: body.phone ?? null,
      whatsapp: body.whatsapp ?? null,
      desiredRole: body.desiredRole ?? null,
      salaryExpectation: body.salaryExpectation ?? null,
      desiredWeeklyTips: body.desiredWeeklyTips ?? null,
      street: body.street ?? null,
      extNumber: body.extNumber ?? null,
      intNumber: body.intNumber ?? null,
      neighborhood: body.neighborhood ?? null,
      city: body.city ?? null,
      state: body.state ?? null,
      postalCode: body.postalCode ?? null,
      country: body.country ?? null,
      lat: body.lat ?? null,
      lng: body.lng ?? null,
      mapsPlaceId: body.mapsPlaceId ?? null,
      source: body.source ?? 'web_form',
    })

    const stage = body.stageId
      ? await Stage.findOrFail(body.stageId)
      : await Stage.findByOrFail('code', body.stageCode || 'received')

    c.currentStageId = stage.id
    await c.save()
    return c
  }

  async show({ params }: HttpContext) {
    return Candidate.query()
      .where('id', params.id)
      .preload('currentStage')
      .preload('cvFiles')
      .preload('addressMedia')
      .preload('previousJobs')
      .preload('interviews')
      .preload('offers')
      .preload('psychTests')
      .preload('examAssignments')
      .preload('stageEvents', (q) => q.orderBy('at', 'desc'))
      .firstOrFail()
  }

  async update({ params, request }: HttpContext) {
    const c = await Candidate.findOrFail(params.id)
    const body = request.only([
      'firstName',
      'lastName',
      'email',
      'phone',
      'whatsapp',
      'desiredRole',
      'salaryExpectation',
      'desiredWeeklyTips',
      'street',
      'extNumber',
      'intNumber',
      'neighborhood',
      'city',
      'state',
      'postalCode',
      'country',
      'lat',
      'lng',
      'mapsPlaceId',
      'source',
      'notes',
    ])
    c.merge(body)
    await c.save()
    return c
  }

  // PATCH /api/candidates/:id/stage
  async setStage({ params, request, response }: HttpContext) {
    const candidateId = Number(params.id)
    const payload = request.only([
      'stageId',
      'stageCode',
      'via',
      'notes',
      'extra',
      'interviewId',
      'scheduledAt',
      'interviewOutcome',
      'psychTestId',
      'testName',
      'testScore',
      'testPassed',
      'knowledgeAssignmentId',
      'offerId',
      'decision',
      'reasonCode',
    ])

    try {
      const res = await setStageTx(candidateId, payload, null)
      return res
    } catch (e: any) {
      return response.badRequest({ error: e.message })
    }
  }
}
