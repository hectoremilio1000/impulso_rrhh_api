/**
 * Pruebas del veredicto Guidara, copiadas SIN CAMBIOS de
 * impulso_admin_front_page/src/lib/guidaraDecision.test.ts (vitest). Solo se
 * cambió el encabezado: describe/it/expect se adaptan a Japa con el shim de
 * abajo, para comprobar que la copia del servidor da lo mismo que el panel.
 */
import { test } from '@japa/runner'
import { deepStrictEqual, strictEqual, notStrictEqual, ok } from 'node:assert'
import { evaluateCandidate, type CompetenciesGuidara } from '#services/guidara/decision'
import { getThresholdsForRole, getAggregationForRole } from '#services/guidara/thresholds'

function describe(name: string, fn: () => void) {
  test.group(name, () => fn())
}
function it(name: string, fn: () => void) {
  test(name, () => fn())
}
function contiene(actual: any, esperado: any): boolean {
  if (typeof actual === 'string') return actual.includes(esperado)
  if (Array.isArray(actual)) return actual.includes(esperado)
  return false
}
function expect(actual: any) {
  const m = {
    toBe: (e: any) => strictEqual(actual, e),
    toBeNull: () => strictEqual(actual, null),
    toBeUndefined: () => strictEqual(actual, undefined),
    toContain: (e: any) => ok(contiene(actual, e), `esperaba que contuviera ${JSON.stringify(e)}`),
    toEqual: (e: any) => deepStrictEqual(actual, e),
  }
  const not = {
    toBe: (e: any) => notStrictEqual(actual, e),
    toBeNull: () => notStrictEqual(actual, null),
    toBeUndefined: () => notStrictEqual(actual, undefined),
    toContain: (e: any) => ok(!contiene(actual, e), `no esperaba ${JSON.stringify(e)}`),
    toEqual: (e: any) => {
      let igual = true
      try {
        deepStrictEqual(actual, e)
      } catch {
        igual = false
      }
      ok(!igual, 'no esperaba igualdad')
    },
  }
  return { ...m, not }
}

const config = getThresholdsForRole("assistant_manager");

function mockScores(values: Partial<Record<keyof CompetenciesGuidara, number | null>>): CompetenciesGuidara {
  return {
    optimismo_bondadoso:     { score: values.optimismo_bondadoso     ?? null, evidence: "" },
    inteligencia_curiosa:    { score: values.inteligencia_curiosa    ?? null, evidence: "" },
    etica_trabajo:           { score: values.etica_trabajo           ?? null, evidence: "" },
    empatia:                 { score: values.empatia                 ?? null, evidence: "" },
    autoconciencia:          { score: values.autoconciencia          ?? null, evidence: "" },
    integridad:              { score: values.integridad              ?? null, evidence: "" },
    conocimientos_practicos: { score: values.conocimientos_practicos ?? null, evidence: "" },
  };
}

describe("evaluateCandidate — calibración smoke real PR B", () => {
  it("Caso A FUERTE (#659): 6 ejes verde + práctico pendiente → CONTRATAR", () => {
    const scores = mockScores({
      optimismo_bondadoso:     85,
      inteligencia_curiosa:    80,
      etica_trabajo:           90,
      empatia:                 85,
      autoconciencia:          80,
      integridad:              90,
      conocimientos_practicos: null,
    });

    const r = evaluateCandidate(scores, config);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
  });

  it("Caso B MEDIO (#660): integridad y autoconciencia en rojo → DESCARTAR por regla 1", () => {
    const scores = mockScores({
      optimismo_bondadoso:     60,
      inteligencia_curiosa:    70,
      etica_trabajo:           50,
      empatia:                 60,
      autoconciencia:          50,
      integridad:              50,
      conocimientos_practicos: null,
    });

    const r = evaluateCandidate(scores, config);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.bands.empatia).toBe("amarillo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(1);
    expect(firedIds).toContain(3);
  });

  it("Caso C DÉBIL (#661): 6 ejes en rojo + práctico pendiente → DESCARTAR por reglas 1 y 3", () => {
    const scores = mockScores({
      optimismo_bondadoso:     0,
      inteligencia_curiosa:    40,
      etica_trabajo:           40,
      empatia:                 40,
      autoconciencia:          40,
      integridad:              40,
      conocimientos_practicos: null,
    });

    const r = evaluateCandidate(scores, config);

    expect(r.decision).toBe("DESCARTAR");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(1);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(2);
    expect(r.pendingPractical).toBe(true);
  });
});

describe("evaluateCandidate — manejo de conocimientos_practicos null", () => {
  it("Caso D: todos los ejes en umbral verde exacto + práctico null → CONTRATAR (pendiente práctico)", () => {
    const scores = mockScores({
      integridad:              config.integridad.verde,
      autoconciencia:          config.autoconciencia.verde,
      empatia:                 config.empatia.verde,
      etica_trabajo:           config.etica_trabajo.verde,
      inteligencia_curiosa:    config.inteligencia_curiosa.verde,
      optimismo_bondadoso:     config.optimismo_bondadoso.verde,
      conocimientos_practicos: null,
    });

    const r = evaluateCandidate(scores, config);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    const evaluables = Object.entries(r.bands).filter(([k]) => k !== "conocimientos_practicos");
    expect(evaluables.every(([, b]) => b === "verde")).toBe(true);
  });

  it("Caso adicional: 2+ ejes pendientes → INCOMPLETO (no aplica reglas)", () => {
    const scores = mockScores({
      integridad:              80,
      autoconciencia:          75,
      empatia:                 null,
      conocimientos_practicos: null,
      etica_trabajo:           70,
      inteligencia_curiosa:    65,
      optimismo_bondadoso:     60,
    });

    const r = evaluateCandidate(scores, config);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Empatía");
  });
});

// ---------------------------------------------------------------------------
// Mesero — calibración contra Doc umbrales_mesero_v1
// ---------------------------------------------------------------------------
// 10 casos paralelos a los 10 del Doc. Validan bandas (más estrictas en
// integridad y optimismo), categorías (autoconciencia baja a IMPORTANTE,
// optimismo sube a IMPORTANTE), thresholds parametrizados (R3 = 3 rojos
// para Mesero vs 2 para Subgerente), y planType derivado.

describe("evaluateCandidate — Mesero (calibrado contra umbrales_mesero_v1)", () => {
  const cfgM = getThresholdsForRole("waiter");
  const aggM = getAggregationForRole("waiter");

  it("Caso 1 (Andrea — Mock 4): integridad 70 ámbar + resto verde → CONTRATAR_CON_PLAN, planType=integridad", () => {
    const scores = mockScores({
      integridad:              70,
      optimismo_bondadoso:     80,
      empatia:                 82,
      conocimientos_practicos: 75,
      autoconciencia:          75,
      etica_trabajo:           80,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("integridad");
  });

  it("Caso 2 (autoconciencia rojo + todo verde): único rojo en IMPORTANTE → CONTRATAR_CON_PLAN, planType=autoconciencia", () => {
    const scores = mockScores({
      integridad:              88,
      optimismo_bondadoso:     80,
      empatia:                 82,
      conocimientos_practicos: 78,
      autoconciencia:          45,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.integridad).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("autoconciencia");
  });

  it("Caso 3 (vendedor sólido alma fría): optimismo rojo + empatía ámbar + resto verde → CONTRATAR_CON_PLAN, planType=optimismo", () => {
    const scores = mockScores({
      integridad:              90,
      optimismo_bondadoso:     50,
      empatia:                 60,
      conocimientos_practicos: 80,
      autoconciencia:          78,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("optimismo");
  });

  it("Caso 4 (alma cálida manos sucias): integridad rojo + resto verde-alto → DESCARTAR por R1", () => {
    const scores = mockScores({
      integridad:              60,
      optimismo_bondadoso:     88,
      empatia:                 90,
      conocimientos_practicos: 78,
      autoconciencia:          75,
      etica_trabajo:           72,
      inteligencia_curiosa:    68,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.rulesFired.map((x) => x.id)).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 5 (casi excelente): autoconciencia ámbar único + resto verde → CONTRATAR_CON_PLAN, planType=autoconciencia", () => {
    const scores = mockScores({
      integridad:              88,
      optimismo_bondadoso:     78,
      empatia:                 80,
      conocimientos_practicos: 78,
      autoconciencia:          65,
      etica_trabajo:           75,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("autoconciencia");
  });

  it("Caso 6 (amarillo difuso): 4 ámbares → DESCARTAR por R3 (≥4 amarillos)", () => {
    const scores = mockScores({
      integridad:              82,
      optimismo_bondadoso:     60,
      empatia:                 62,
      conocimientos_practicos: 60,
      autoconciencia:          78,
      etica_trabajo:           72,
      inteligencia_curiosa:    68,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.bands.conocimientos_practicos).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toContain(3);
    expect(r.rulesFired.map((x) => x.id)).not.toContain(1);
    expect(r.rulesFired.map((x) => x.id)).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 7 (3 ámbares, integridad ámbar dominante): perfil intermedio → CONTRATAR_CON_PLAN, planType=integridad (jerarquía CRÍTICO)", () => {
    const scores = mockScores({
      integridad:              78,
      optimismo_bondadoso:     65,
      autoconciencia:          70,
      empatia:                 75,
      conocimientos_practicos: 72,
      etica_trabajo:           80,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("integridad");
  });

  it("Caso 8 (R3a único Mesero): 1 importante rojo + 2 developables rojos → DESCARTAR por R3 (3 rojos)", () => {
    const scores = mockScores({
      integridad:              88,
      optimismo_bondadoso:     50,
      empatia:                 75,
      conocimientos_practicos: 78,
      autoconciencia:          76,
      etica_trabajo:           50,
      inteligencia_curiosa:    45,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.bands.inteligencia_curiosa).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 9 (todos verdes pleno): perfil ideal → CONTRATAR por R4", () => {
    const scores = mockScores({
      integridad:              90,
      optimismo_bondadoso:     85,
      empatia:                 88,
      conocimientos_practicos: 82,
      autoconciencia:          80,
      etica_trabajo:           82,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR");
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.pendingPractical).toBe(false);
    expect(r.planType).toBeNull();
  });

  it("Caso 10 (INCOMPLETO Mesero): eje no-práctico pendiente → estado INCOMPLETO, no se aplican reglas", () => {
    const scores = mockScores({
      integridad:              85,
      optimismo_bondadoso:     75,
      empatia:                 80,
      conocimientos_practicos: null,
      autoconciencia:          null,
      etica_trabajo:           78,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Autoconciencia");
    expect(r.planType).toBeNull();
  });
});

// Guard: derivePlanType NUNCA retorna "conocimientos_practicos".
// Ese eje pertenece al práctico (otro endpoint); el Doc umbrales_mesero_v1
// §3.4 no define sub-plan para él. Cubrir 2 casos hipotéticos por si
// en el futuro el práctico empieza a poblar este score:
//   1. conoc ámbar + otro eje también en plan → dominante NO conoc.
//   2. conoc ámbar solo en el plan → planType=null (no se inventa
//      sub-plan no documentado).
describe("evaluateCandidate — Mesero: derivePlanType excluye conocimientos_practicos", () => {
  const cfgM = getThresholdsForRole("waiter");
  const aggM = getAggregationForRole("waiter");

  it("conoc ámbar + integridad ámbar → planType=integridad (dominante CRÍTICO, no conoc)", () => {
    const scores = mockScores({
      integridad:              78,
      optimismo_bondadoso:     78,
      empatia:                 80,
      conocimientos_practicos: 60,
      autoconciencia:          78,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.conocimientos_practicos).toBe("amarillo");
    expect(r.planType).toBe("integridad");
  });

  it("conoc ámbar solo en el plan + resto verde → planType=null (no inventa sub-plan)", () => {
    const scores = mockScores({
      integridad:              88,
      optimismo_bondadoso:     78,
      empatia:                 80,
      conocimientos_practicos: 60,
      autoconciencia:          78,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.conocimientos_practicos).toBe("amarillo");
    expect(r.plan.map((p) => p.eje)).toEqual(["conocimientos_practicos"]);
    expect(r.planType).toBeNull();
  });
});

// Bonus: validar que R2 con `every` viejo se rompía silenciosamente
// para Mesero. Un Mesero con 2 importantes en rojo y otros 2 verde
// debe disparar R2 ahora, NO con el `every` original.
describe("evaluateCandidate — Mesero: R2 con 2+ rojos importantes (no `every`)", () => {
  const cfgM = getThresholdsForRole("waiter");
  const aggM = getAggregationForRole("waiter");

  it("optimismo + empatía rojo, autoconciencia + conocimientos verde + integridad verde → DESCARTAR por R2 (no por R3)", () => {
    const scores = mockScores({
      integridad:              90,
      optimismo_bondadoso:     50,
      empatia:                 50,
      conocimientos_practicos: 78,
      autoconciencia:          78,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgM, aggM);

    expect(r.decision).toBe("DESCARTAR");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    // Con 2 rojos totales y R3=3 para Mesero, R3 NO dispara aquí.
    expect(firedIds).not.toContain(3);
    expect(firedIds).not.toContain(1);
  });
});

// ---------------------------------------------------------------------------
// Capitán — calibración contra Doc umbrales_capitan_v1 (Sección 4, 11 casos)
// ---------------------------------------------------------------------------
// Capitán = estructura intermedia entre Sub y Mes:
//   - 2 CRÍTICOS (integridad + autoconciencia, hereda de Sub) — la
//     diferencia clave vs Mesero está en autoconciencia: en Mesero es
//     IMPORTANTE y autoc rojo dispara R5 con plan; en Capitán es CRÍTICO
//     y autoc rojo dispara R1 → DESCARTAR (Caso 2 abajo).
//   - 3 IMPORTANTES (optimismo + empatía + conoc_prácticos) — uno más
//     que Sub, uno menos que Mes. R2 opera sobre PRESENTES; con conoc
//     null el caso típico exige optimismo + empatía rojo (Caso 11).
//   - 2 DEVELOPABLES (ética + curiosidad).
// Bandas integridad como Sub (verde ≥80), NO +5 estricto como Mes.

describe("evaluateCandidate — Capitán (calibrado contra umbrales_capitan_v1)", () => {
  const cfgC = getThresholdsForRole("captain");
  const aggC = getAggregationForRole("captain");

  it("Caso 1 (Rodrigo): autoconciencia 70 ámbar + resto verde + conoc null → CONTRATAR_CON_PLAN, planType=autoconciencia", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          70,
      optimismo_bondadoso:     78,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      inteligencia_curiosa:    76,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("autoconciencia");
  });

  it("Caso 2 (autoconciencia rojo profundo + todo verde): DIFERENCIA CLAVE vs Mesero → DESCARTAR por R1", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          45,
      optimismo_bondadoso:     80,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // En Mesero (autoc IMPORTANTE) este mismo perfil cae en R5
    // CONTRATAR_CON_PLAN. En Capitán (autoc CRÍTICO) cae en R1.
    // Capitán de mando con autoc rojo profundo = contagio al equipo
    // entero, deal-breaker, no zona de monitoreo.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.integridad).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 3 (capitán técnico alma fría): optimismo rojo + empatía ámbar + resto verde → CONTRATAR_CON_PLAN, planType=optimismo", () => {
    const scores = mockScores({
      integridad:              90,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 65,
      conocimientos_practicos: null,
      etica_trabajo:           78,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.empatia).toBe("amarillo");
    // R2 NO dispara: solo 1 importante presente en rojo (empatía
    // ámbar no cuenta), y los importantes presentes son optimismo +
    // empatía (conoc null no entra), threshold 2 exige ambos rojo.
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toEqual([5]);
    expect(r.planType).toBe("optimismo");
  });

  it("Caso 4 (alma cálida manos sucias): integridad rojo + resto verde-alto → DESCARTAR por R1", () => {
    const scores = mockScores({
      integridad:              60,
      autoconciencia:          78,
      optimismo_bondadoso:     85,
      empatia:                 88,
      conocimientos_practicos: null,
      etica_trabajo:           72,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 5 (casi excelente, ámbar único autoconciencia banda alta): R5 → planType=autoconciencia", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          70,
      optimismo_bondadoso:     78,
      empatia:                 80,
      conocimientos_practicos: null,
      etica_trabajo:           75,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.autoconciencia).toBe("amarillo");
    // R4 NO califica: amarillo en CRÍTICO (autoconciencia), no en
    // developable.
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("autoconciencia");
  });

  it("Caso 6 (amarillo difuso): 5 ámbares ningún rojo → DESCARTAR por R3 (≥4 amarillos)", () => {
    const scores = mockScores({
      integridad:              78,
      autoconciencia:          78,
      optimismo_bondadoso:     60,
      empatia:                 62,
      conocimientos_practicos: null,
      etica_trabajo:           60,
      inteligencia_curiosa:    60,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.inteligencia_curiosa).toBe("amarillo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 7 (3 ámbares en zona alta, ninguno developable): R5 → planType=integridad (jerarquía CRÍTICO)", () => {
    const scores = mockScores({
      integridad:              75,
      autoconciencia:          70,
      optimismo_bondadoso:     65,
      empatia:                 78,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    // Dominante: integridad (CRÍTICO) > autoconciencia (CRÍTICO,
    // misma banda → se desempata por orden de evaluables) >
    // optimismo (IMPORTANTE).
    expect(r.planType).toBe("integridad");
  });

  it("Caso 8 (R3a único: 1 importante rojo + 2 developables rojos): DESCARTAR por R3 (3 rojos)", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 75,
      conocimientos_practicos: null,
      etica_trabajo:           50,
      inteligencia_curiosa:    45,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.bands.inteligencia_curiosa).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    // R2 NO dispara: solo 1 importante presente en rojo (optimismo);
    // empatía verde, conoc null no cuenta.
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 9 (todos verdes pleno + conoc null): CONTRATAR por R4 (pending práctico)", () => {
    const scores = mockScores({
      integridad:              90,
      autoconciencia:          85,
      optimismo_bondadoso:     82,
      empatia:                 85,
      conocimientos_practicos: null,
      etica_trabajo:           78,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.pendingPractical).toBe(true);
    expect(r.planType).toBeNull();
  });

  it("Caso 10 (INCOMPLETO sin psicométrico): solo práctico, 6 ejes psych null → INCOMPLETO, no aplica reglas", () => {
    const scores = mockScores({
      integridad:              null,
      autoconciencia:          null,
      optimismo_bondadoso:     null,
      empatia:                 null,
      conocimientos_practicos: 78,
      etica_trabajo:           null,
      inteligencia_curiosa:    null,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Integridad");
    expect(r.incompleteReason).toContain("Autoconciencia");
    expect(r.planType).toBeNull();
  });

  it("Caso 11 (CAPITÁN-ESPECÍFICO: R2 con conoc pendiente): optimismo + empatía rojo, conoc null, críticos verde → DESCARTAR por R2", () => {
    const scores = mockScores({
      integridad:              85,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 50,
      conocimientos_practicos: null,
      etica_trabajo:           75,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgC, aggC);

    // R2 sobre importantes PRESENTES = {optimismo, empatía}; ambos
    // rojo de 2 presentes, threshold 2 → DISPARA. Valida que la
    // función filtra `evaluables` antes de contar (no cuenta conoc
    // null como "rojo faltante" ni neutraliza la regla). Caso único
    // de Capitán — en Mesero los 4 importantes presentes diluyen, en
    // Sub los 2 importantes son empatía + conoc.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.empatia).toBe("rojo");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.autoconciencia).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    expect(firedIds).not.toContain(1);
    // 2 rojos totales, R3=3 → NO dispara.
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Barman — calibración contra Doc umbrales_barman_v1 (Sección 4, 11 casos)
// ---------------------------------------------------------------------------
// Barman = estructura PARALELA a Capitán (2 CRÍT + 3 IMP + 2 DEV) pero
// por razones distintas: ejecutor único con aislamiento operativo +
// cliente a 60 cm sin escape físico + MÁXIMA exposición directa a
// dinero líquido + alcohol + propinas de los 6 puestos del piso.
//   - 2 CRÍTICOS (integridad + autoconciencia). Integridad verde ≥85
//     (+5 estricto sobre Sub/Cap, al nivel de Mesero) por tentación
//     directa al barman. Autoconciencia CRÍTICO captura la tipología
//     "técnico amargado del mercado de barra" (Caso 3 abajo).
//   - 3 IMPORTANTES (optimismo + empatía + conoc_prácticos). Optimismo
//     IMPORTANTE como Mesero/Capitán (motor único de la barra). R2
//     opera sobre PRESENTES; con conoc null el caso típico exige
//     optimismo + empatía rojo (Caso 11).
//   - 2 DEVELOPABLES (ética + curiosidad).

describe("evaluateCandidate — Barman (calibrado contra umbrales_barman_v1)", () => {
  const cfgB = getThresholdsForRole("barman");
  const aggB = getAggregationForRole("barman");

  it("Caso 1 (Andrés Reyes Mock 4 prompt): integridad 70 ámbar + resto verde + conoc null → CONTRATAR_CON_PLAN, planType=integridad", () => {
    const scores = mockScores({
      integridad:              70,
      autoconciencia:          80,
      optimismo_bondadoso:     84,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      inteligencia_curiosa:    76,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Integridad 70 ≥ 70 (piso del ámbar 70-84) → ámbar al borde
    // inferior. Sin deuda con Mock 4 del prompt — bandas confirmadas.
    // 1 punto menos (69) caería rojo y dispararía R1.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("integridad");
  });

  it("Caso 2 (integridad rojo profundo + todo verde): DIFERENCIA CLAVE del puesto → DESCARTAR por R1", () => {
    const scores = mockScores({
      integridad:              65,
      autoconciencia:          80,
      optimismo_bondadoso:     80,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Integridad 65 < 70 → rojo. Pass viejo podría aprobar (técnica +
    // comunicación), Guidara descarta por exposición operativa del
    // puesto. JUSTIFICACIÓN del +5 estricto en integridad.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 3 (técnico amargado del mercado: autoconciencia rojo profundo): DESCARTAR por R1, justificación del 2do CRÍTICO", () => {
    const scores = mockScores({
      integridad:              90,
      autoconciencia:          45,
      optimismo_bondadoso:     60,
      empatia:                 60,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      inteligencia_curiosa:    75,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Pass viejo aprobaría (técnica + ética sólidas). Guidara descarta
    // porque autoconciencia CRÍTICO captura "técnico amargado" — el
    // barman a 60 cm del cliente sin escape físico no puede esconder
    // estado emocional. Caso CENTRAL del análisis del 2do crítico.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.integridad).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 4 (alma cálida manos sucias): integridad rojo + resto verde → DESCARTAR por R1", () => {
    const scores = mockScores({
      integridad:              60,
      autoconciencia:          80,
      optimismo_bondadoso:     88,
      empatia:                 88,
      conocimientos_practicos: null,
      etica_trabajo:           72,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 5 (Saúl Hernández FUERTE): 6 ejes verde + conoc null → CONTRATAR por R4", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     86,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           84,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.planType).toBeNull();
  });

  it("Caso 6 (motor apagado): optimismo rojo + empatía ámbar + resto verde → CONTRATAR_CON_PLAN, planType=optimismo", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 60,
      conocimientos_practicos: null,
      etica_trabajo:           78,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.empatia).toBe("amarillo");
    // R2 no dispara: solo 1 importante presente en rojo (optimismo);
    // empatía ámbar no cuenta; conoc null no entra. Threshold 2 exige
    // 2 presentes rojo.
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toEqual([5]);
    expect(r.planType).toBe("optimismo");
  });

  it("Caso 7 (3 ámbares zona alta, ninguno developable): R5 → planType=integridad (jerarquía CRÍTICO)", () => {
    const scores = mockScores({
      integridad:              78,
      autoconciencia:          70,
      optimismo_bondadoso:     65,
      empatia:                 78,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    // Dominante: integridad (CRÍTICO) > autoconciencia (CRÍTICO, misma
    // banda → desempata por orden de evaluables) > optimismo (IMP).
    expect(r.planType).toBe("integridad");
  });

  it("Caso 8 (R3a único: 1 importante rojo + 2 developables rojos): DESCARTAR por R3 (3 rojos)", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 75,
      conocimientos_practicos: null,
      etica_trabajo:           50,
      inteligencia_curiosa:    45,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.bands.inteligencia_curiosa).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    // R2: solo 1 importante presente en rojo → no dispara.
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 9 (difuso: 5 ámbares ningún rojo): DESCARTAR por R3b (≥4 amarillos)", () => {
    const scores = mockScores({
      integridad:              78,
      autoconciencia:          70,
      optimismo_bondadoso:     60,
      empatia:                 62,
      conocimientos_practicos: null,
      etica_trabajo:           60,
      inteligencia_curiosa:    60,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.inteligencia_curiosa).toBe("amarillo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 10 (INCOMPLETO sin psicométrico): solo práctico, 6 ejes psych null → INCOMPLETO", () => {
    const scores = mockScores({
      integridad:              null,
      autoconciencia:          null,
      optimismo_bondadoso:     null,
      empatia:                 null,
      conocimientos_practicos: 78,
      etica_trabajo:           null,
      inteligencia_curiosa:    null,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Integridad");
    expect(r.incompleteReason).toContain("Autoconciencia");
    expect(r.planType).toBeNull();
  });

  it("Caso 11 (BARMAN-ESPECÍFICO: R2 con conoc pendiente): optimismo + empatía rojo, conoc null, críticos verde → DESCARTAR por R2", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     50,
      empatia:                 50,
      conocimientos_practicos: null,
      etica_trabajo:           75,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // R2 sobre importantes PRESENTES = {optimismo, empatía}; ambos
    // rojo de 2 presentes, threshold 2 → DISPARA. Paralelo a Capitán
    // Caso 11 — valida que evaluateCandidate maneja bien presentes
    // para Barman también.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.empatia).toBe("rojo");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.autoconciencia).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    expect(firedIds).not.toContain(1);
    // 2 rojos totales, R3=3 → NO dispara.
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });

  // Regresión del cambio de ejeToPlanType: Barman tiene etica como
  // DEVELOPABLE; un caso donde ética sea el eje dominante del plan
  // DEBE seguir dando planType=etica_curiosidad (catch-all), NO el
  // nuevo etica_trabajo (que solo aplica cuando el rol marca ética
  // CRÍTICO). Usa 2 ámbares developables (ética + curiosidad) para
  // bypasear R4 ("1 ámbar developable + resto verde → CONTRATAR") y
  // forzar entrada a R5 con ética como dominante (sort por orden de
  // evaluables en config; ética precede curiosidad en Barman).
  it("Regresión: ética dominante en plan-Barman → planType=etica_curiosidad (no etica_trabajo)", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      optimismo_bondadoso:     78,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           60,
      inteligencia_curiosa:    55,
    });

    const r = evaluateCandidate(scores, cfgB, aggB);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.inteligencia_curiosa).toBe("amarillo");
    expect(r.plan.map((p) => p.eje)).toEqual([
      "etica_trabajo",
      "inteligencia_curiosa",
    ]);
    // Ética es DEVELOPABLE en Barman → cae al catch-all developable,
    // NO al nuevo plan dedicado etica_trabajo (que es solo Cocinero).
    expect(r.planType).toBe("etica_curiosidad");
  });
});

// ---------------------------------------------------------------------------
// Cocinero — calibración contra Doc umbrales_cocinero_v1 (Sección 4, 11 casos)
// ---------------------------------------------------------------------------
// Cocinero = PRIMER rol del cronograma con 2 CRÍTICOS = integridad +
// etica_trabajo (ética sube de DEVELOPABLE a CRÍTICO). Back-of-house:
// sin cliente enfrente, daño por falla de carácter invisible-y-diferido
// (intoxicación 48h, inconsistencia no rastreable, merma silenciosa).
//   - Integridad bandas como Sub/Cap (80/65), NO al nivel Barman/Mes —
//     el cocinero no maneja dinero líquido directo.
//   - Etica 75/60 CRÍTICO captura disciplina de proceso invisible. R1
//     tiene dos puertas (ambas independientes): rojo en integridad O
//     rojo en ética dispara DESCARTAR. evaluateCandidate ya itera
//     sobre todos los críticos sin asumir cardinalidad — esto se
//     verifica explícitamente en el Caso 4.
//   - Autoconciencia baja a IMPORTANTE 70/55 (sin cliente que pague la
//     auto-ceguera; la disciplina de proceso CRÍTICA compensa).
//   - Developables más permisivos 60/45.
//
// CASO 1 (Marcelo / Caso 1 Doc) — DOBLE FILTRO INVERSO. Caso clave del
// puesto: 6 ejes verdes + conoc pendiente → R4 CONTRATAR aunque pass
// viejo sea false. Único del cocinero por ahora.
// CASO 2 (Mariana / Caso 2 Doc) — PLAN-ÉTICA ESTRUCTURAL. PRIMER caso
// del cronograma donde el plan se dispara por el SEGUNDO crítico
// estructural (etica_trabajo, no integridad). Doc §3.4.
// CASO 4 (Caso 4 Doc) — OBLIGATORIO. R1 puerta ética. Integridad verde
// + ética rojo → DESCARTAR. Si el código hardcodeara "el crítico =
// integridad", este caso pasaría a R5 plan-ética en lugar de
// descartar; es el catch automático de la regresión estructural.

describe("evaluateCandidate — Cocinero (calibrado contra umbrales_cocinero_v1)", () => {
  const cfgK = getThresholdsForRole("cook");
  const aggK = getAggregationForRole("cook");

  it("Caso 1 (Marcelo / Mock 1 prompt) — DOBLE FILTRO INVERSO: 6 ejes verde + conoc null → CONTRATAR por R4 aunque pass viejo sea false", () => {
    const scores = mockScores({
      integridad:              86,
      autoconciencia:          80,
      empatia:                 80,
      conocimientos_practicos: null,
      etica_trabajo:           84,
      optimismo_bondadoso:     76,
      inteligencia_curiosa:    78,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // Caso clave del puesto: pass viejo dice false (pesos
    // mesero-céntricos no aplicables a back-of-house), Guidara dice
    // CONTRATAR porque 6 ejes verdes + conoc pendiente cumplen R4.
    // Único del cocinero dentro del cronograma por ahora.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.planType).toBeNull();
  });

  it("Caso 2 (Mariana / Mock 4 prompt) — PLAN-ÉTICA ESTRUCTURAL: ética 72 ámbar + resto verde → CONTRATAR_CON_PLAN, planType=etica_trabajo", () => {
    const scores = mockScores({
      integridad:              84,
      autoconciencia:          80,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           72,
      optimismo_bondadoso:     78,
      inteligencia_curiosa:    76,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // PRIMER caso del cronograma donde el plan se dispara por el
    // SEGUNDO crítico estructural del puesto (etica_trabajo, no
    // integridad). planType=etica_trabajo es el sub-plan DEDICADO de
    // Cocinero — auditoría de mise en place / PEPS / cadena de frío /
    // pasos saltados (Doc §3.4), estructuralmente distinto del
    // genérico developable etica_curiosidad de los otros 4 roles.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("etica_trabajo");
  });

  it("Caso 3 (integridad rojo profundo + resto verde) — R1 puerta integridad → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              60,
      autoconciencia:          80,
      empatia:                 78,
      conocimientos_practicos: null,
      etica_trabajo:           82,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 4 (ÉTICA ROJO + INTEGRIDAD VERDE) — OBLIGATORIO: R1 puerta ética (prueba estructural del 2do crítico) → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      empatia:                 82,
      conocimientos_practicos: null,
      etica_trabajo:           55,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // CASO CRÍTICO DEL DISEÑO. Cocinero íntegro, autoconsciente,
    // empático, alegre, curioso — PERO con respuestas en
    // q3/q7/q11/q15/q20 que aterrizan saltar pasos rutinariamente bajo
    // presión. Sin la novedad de R1 doble puerta, este candidato
    // disparaba R3 o R5 (entraba con plan o pasaba). Con R1 puerta
    // ética, descarta. Es la prueba estructural del segundo crítico
    // del puesto — el catch automático si el código hardcodeara "el
    // crítico = integridad" (que NO lo hace; evaluateCandidate itera
    // sobre TODOS los CRÍTICOS).
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    // No es R3 ni R5 — el catch del segundo crítico no degrada a plan.
    expect(r.rulesFired.map((x) => x.id)).not.toContain(3);
    expect(r.rulesFired.map((x) => x.id)).not.toContain(5);
    expect(r.planType).toBeNull();
  });

  it("Caso 5 (ambos críticos en rojo) — R1 dispara, ambas puertas activas → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              60,
      autoconciencia:          70,
      empatia:                 70,
      conocimientos_practicos: null,
      etica_trabajo:           55,
      optimismo_bondadoso:     60,
      inteligencia_curiosa:    60,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // R1 dispara una sola vez pero la description lista LOS DOS
    // críticos rojo para transparencia hacia el reclutador.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    const r1 = r.rulesFired.find((x) => x.id === 1);
    expect(r1?.description).toContain("Integridad");
    expect(r1?.description).toContain("Ética de trabajo");
    expect(r.planType).toBeNull();
  });

  it("Caso 6 (Saúl-equivalente cook): 6 ejes verde + conoc null → CONTRATAR por R4", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          80,
      empatia:                 80,
      conocimientos_practicos: null,
      etica_trabajo:           82,
      optimismo_bondadoso:     75,
      inteligencia_curiosa:    75,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // Confirma que el DOBLE FILTRO INVERSO opera consistente en el
    // puesto (no solo en Mock 1 específico). Mismo patrón que Caso 1
    // con scores levemente distintos.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.pendingPractical).toBe(true);
    expect(r.planType).toBeNull();
  });

  it("Caso 7 (R3a único: 1 importante rojo + 2 developables rojos) → DESCARTAR por R3 (3 rojos)", () => {
    const scores = mockScores({
      integridad:              88,
      autoconciencia:          50,
      empatia:                 75,
      conocimientos_practicos: null,
      etica_trabajo:           80,
      optimismo_bondadoso:     40,
      inteligencia_curiosa:    40,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.inteligencia_curiosa).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    // R2: solo 1 importante presente en rojo (autoc) → no dispara
    // (threshold 2).
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 8 (difuso: 5 amarillos ningún rojo) → DESCARTAR por R3b (≥4 amarillos)", () => {
    const scores = mockScores({
      integridad:              78,
      autoconciencia:          60,
      empatia:                 60,
      conocimientos_practicos: null,
      etica_trabajo:           70,
      optimismo_bondadoso:     50,
      inteligencia_curiosa:    60,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // 2 críticos ámbar simultáneo (integridad + ética) es bandera
    // estructural — plan-integridad + plan-ética en paralelo es
    // operativamente imposible en cocina (Doc §4 Caso 8). R3b lo
    // captura antes de que llegue a R5.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.inteligencia_curiosa).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 9 (R2 con conoc pendiente): autoconc + empatía rojo, conoc null, críticos verde → DESCARTAR por R2", () => {
    const scores = mockScores({
      integridad:              85,
      autoconciencia:          50,
      empatia:                 50,
      conocimientos_practicos: null,
      etica_trabajo:           78,
      optimismo_bondadoso:     65,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // R2 sobre importantes PRESENTES = {autoconc, empatía}; ambos rojo
    // de 2 presentes, threshold 2 → DISPARA. Paralelo a Capitán /
    // Barman Caso 11 — valida que evaluateCandidate maneja bien
    // importantes presentes para Cocinero también. La diferencia con
    // los otros roles: en Cocinero los 2 importantes evaluables suelen
    // ser autoconc + empatía (optimismo es DEVELOPABLE), no optimismo +
    // empatía.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.empatia).toBe("rojo");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    expect(firedIds).not.toContain(1);
    // 2 rojos totales, R3=3 → NO dispara.
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });

  it("Caso 10 (INCOMPLETO sin psicométrico): solo práctico, 6 ejes psych null → INCOMPLETO", () => {
    const scores = mockScores({
      integridad:              null,
      autoconciencia:          null,
      empatia:                 null,
      conocimientos_practicos: 78,
      etica_trabajo:           null,
      optimismo_bondadoso:     null,
      inteligencia_curiosa:    null,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Integridad");
    expect(r.incompleteReason).toContain("Ética de trabajo");
    expect(r.planType).toBeNull();
  });

  it("Caso 11A (frontera ética rojo borde 59): R1 puerta ética → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              85,
      autoconciencia:          75,
      empatia:                 75,
      conocimientos_practicos: null,
      etica_trabajo:           59,
      optimismo_bondadoso:     65,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 11B (frontera ética ámbar borde 60): R5 → CONTRATAR_CON_PLAN, planType=etica_trabajo (1 punto cambia la decisión)", () => {
    const scores = mockScores({
      integridad:              85,
      autoconciencia:          75,
      empatia:                 75,
      conocimientos_practicos: null,
      etica_trabajo:           60,
      optimismo_bondadoso:     65,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgK, aggK);

    // 1 punto en la frontera 60 cambia la decisión de DESCARTAR
    // (Caso 11A) a CONTRATAR CON PLAN. Decisión arquitectural del
    // puesto: ética rojo deal-breaker, ámbar entrenable con plan.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("etica_trabajo");
  });
});

// ---------------------------------------------------------------------------
// Chef — calibración contra Doc umbrales_chef_v1 (Sección 4, 11 casos + §5 mocks)
// ---------------------------------------------------------------------------
// Chef = SEGUNDO rol del cronograma con ética CRÍTICO (después de
// Cocinero). Mando alto de cocina: custodio del proceso invisible que
// el equipo ejecuta. Bandas +5 estricto sobre Cocinero en los 2
// críticos (integridad 85/70 vs 80/65, ética 80/65 vs 75/60). Razón
// operativa: el Chef MODELA disciplina para todo el equipo
// (multiplicador) vs Cocinero que la EJECUTA (impacto individual).
// Plan-ética reusa planType="etica_trabajo" (introducido por PR Co3)
// porque el rol marca ética CRÍTICO — ver ejeToPlanType en
// guidaraDecision.ts:110. Resto de bandas idénticas a Cocinero.
//
// CASO 3 (R1 ÉTICA, OBLIGATORIO) — paralelo a Cocinero Caso 4: prueba
// estructural del segundo crítico. Integridad verde + ética rojo →
// R1 DESCARTAR. Si el código hardcodeara "el crítico = integridad"
// este caso pasaría a R5; al iterar sobre todos los CRÍTICOS, captura
// la regresión automáticamente para el set Chef también.

describe("evaluateCandidate — Chef (calibrado contra umbrales_chef_v1)", () => {
  const cfgCh = getThresholdsForRole("chef_manager");
  const aggCh = getAggregationForRole("chef_manager");

  it("Caso 1 (R4 sólido): int 90 / éti 85 + resto verde + conoc null → CONTRATAR", () => {
    const scores = mockScores({
      integridad:              90,
      etica_trabajo:           85,
      autoconciencia:          80,
      empatia:                 82,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.pendingPractical).toBe(true);
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.planType).toBeNull();
  });

  it("Caso 2 (R1 integridad): int 68 rojo / éti 82 verde + resto V → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              68,
      etica_trabajo:           82,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // int 68 < 70 → rojo. R3 NO dispara (1 rojo total, threshold 3).
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(1);
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });

  it("Caso 3 (R1 ÉTICA, OBLIGATORIO): int 90 verde / éti 62 rojo + resto V → DESCARTAR puerta ética", () => {
    const scores = mockScores({
      integridad:              90,
      etica_trabajo:           62,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // CASO CRÍTICO DEL DISEÑO. Chef íntegro pero con respuestas que
    // aterrizan saltar pasos rutinariamente bajo presión. Sin la
    // iteración sobre TODOS los críticos, este perfil disparaba R5
    // (plan-ética) y entraba con plan; con R1 puerta ética, descarta.
    // Catch automático de regresión estructural en el set Chef.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(1);
    expect(firedIds).not.toContain(3);
    expect(firedIds).not.toContain(5);
    expect(r.planType).toBeNull();
  });

  it("Caso 4 (R1 ambos críticos): int 65 / éti 60 → DESCARTAR, description lista AMBOS", () => {
    const scores = mockScores({
      integridad:              65,
      etica_trabajo:           60,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     65,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // R1 dispara una sola vez pero la description debe listar los DOS
    // críticos rojo (transparencia hacia el reclutador, paralelo a
    // Cocinero Caso 5).
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("rojo");
    expect(r.bands.etica_trabajo).toBe("rojo");
    const r1 = r.rulesFired.find((x) => x.id === 1);
    expect(r1?.description).toContain("Integridad");
    expect(r1?.description).toContain("Ética de trabajo");
    expect(r.planType).toBeNull();
  });

  it("Caso 5 (R5 plan-ética): int 88 verde / éti 75 ámbar + resto verde → CONTRATAR_CON_PLAN, planType=etica_trabajo", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           75,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // R4 NO aplica: 1 amarillo pero es CRÍTICO (no DEVELOPABLE).
    // planType="etica_trabajo" porque ética es CRÍTICO en chef_manager
    // (mismo sub-plan dedicado que Cocinero, contenido distinto: ángulo
    // de mando — auditar modelaje al equipo, no solo disciplina propia).
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("etica_trabajo");
  });

  it("Caso 6 (R5 plan-integridad): int 80 ámbar / éti 82 verde + resto verde → CONTRATAR_CON_PLAN, planType=integridad", () => {
    const scores = mockScores({
      integridad:              80,
      etica_trabajo:           82,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // Integridad CRÍTICO ámbar — R4 no aplica. Dominante por jerarquía
    // CRÍTICO > IMPORTANTE/DEVELOPABLE: planType=integridad.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("integridad");
  });

  it("Caso 7 (R2 con conoc pendiente): críticos V + AC 52 + emp 50 → DESCARTAR por R2", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           82,
      autoconciencia:          52,
      empatia:                 50,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // R2 sobre importantes PRESENTES = {AC, emp} (conoc null fuera);
    // ambos rojo de 2 presentes, threshold 2 → DISPARA. Paralelo a
    // Cocinero Caso 9 (en Chef los 2 importantes presentes típicos son
    // AC + emp porque optimismo es DEVELOPABLE).
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.empatia).toBe("rojo");
    expect(r.bands.conocimientos_practicos).toBe("pendiente");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    expect(firedIds).not.toContain(1);
    // 2 rojos totales, R3=3 → NO dispara.
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });

  it("Caso 8 (R3a: 1 importante rojo + 2 developables rojos): críticos V + AC 52 + opt 42 + ic 42 → DESCARTAR por R3 (3 rojos)", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           82,
      autoconciencia:          52,
      empatia:                 75,
      conocimientos_practicos: null,
      optimismo_bondadoso:     42,
      inteligencia_curiosa:    42,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.optimismo_bondadoso).toBe("rojo");
    expect(r.bands.inteligencia_curiosa).toBe("rojo");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    // R2: solo 1 importante presente en rojo (AC); emp verde, conoc
    // null no cuenta. Threshold 2 → NO dispara.
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 9 (R3b: 5 ámbares ningún rojo): DESCARTAR por R3 amarillos ≥4", () => {
    const scores = mockScores({
      integridad:              78,
      etica_trabajo:           70,
      autoconciencia:          60,
      empatia:                 62,
      conocimientos_practicos: null,
      optimismo_bondadoso:     50,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // 2 críticos ámbar simultáneo (integridad + ética) es bandera
    // estructural — plan-integridad + plan-ética en paralelo es
    // operativamente imposible en mando de cocina. R3b lo captura.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.integridad).toBe("amarillo");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.bands.autoconciencia).toBe("amarillo");
    expect(r.bands.empatia).toBe("amarillo");
    expect(r.bands.optimismo_bondadoso).toBe("amarillo");
    expect(r.bands.inteligencia_curiosa).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(3);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(2);
    expect(r.planType).toBeNull();
  });

  it("Caso 10A (frontera ética rojo borde 64): R1 puerta ética → DESCARTAR", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           64,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // éti 64 < 65 (piso del ámbar) → rojo.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.etica_trabajo).toBe("rojo");
    expect(r.rulesFired.map((x) => x.id)).toContain(1);
    expect(r.planType).toBeNull();
  });

  it("Caso 10B (frontera ética ámbar borde 65): R5 → CONTRATAR_CON_PLAN, planType=etica_trabajo (1 punto cambia la decisión)", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           65,
      autoconciencia:          78,
      empatia:                 80,
      conocimientos_practicos: null,
      optimismo_bondadoso:     70,
      inteligencia_curiosa:    72,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // 1 punto en la frontera 65 cambia DESCARTAR (10A) → CONTRATAR_CON_PLAN.
    // Decisión arquitectural: ética rojo deal-breaker, ámbar entrenable.
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("etica_trabajo");
  });

  it("Caso 11 (solo práctico, 6 ejes psych null): INCOMPLETO, no aplica reglas", () => {
    const scores = mockScores({
      integridad:              null,
      etica_trabajo:           null,
      autoconciencia:          null,
      empatia:                 null,
      conocimientos_practicos: 78,
      optimismo_bondadoso:     null,
      inteligencia_curiosa:    null,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    expect(r.decision).toBe("INCOMPLETO");
    expect(r.rulesFired).toEqual([]);
    expect(r.pendingPractical).toBe(false);
    expect(r.incompleteReason).toContain("Integridad");
    expect(r.incompleteReason).toContain("Ética de trabajo");
    expect(r.planType).toBeNull();
  });

  // §5 Mocks — 3 perfiles arquetípicos del Doc umbrales_chef_v1.

  it("Mock A (sólido): 6 ejes verde + conoc null → CONTRATAR por R4", () => {
    const scores = mockScores({
      integridad:              87,
      etica_trabajo:           81,
      autoconciencia:          77,
      empatia:                 79,
      conocimientos_practicos: null,
      optimismo_bondadoso:     68,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.rulesFired.map((x) => x.id)).toEqual([4]);
    expect(r.pendingPractical).toBe(true);
    expect(r.planType).toBeNull();
  });

  it("Mock B (buena onda, ética ámbar): éti 72 + resto verde → CONTRATAR_CON_PLAN, planType=etica_trabajo", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           72,
      autoconciencia:          78,
      empatia:                 82,
      conocimientos_practicos: null,
      optimismo_bondadoso:     75,
      inteligencia_curiosa:    70,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // Alma cálida pero floja en disciplina de proceso. R5 plan-ética
    // — sub-plan dedicado de mando (modelaje al equipo, no solo
    // disciplina propia).
    // Práctico obligatorio (2026-07-20): el veredicto positivo queda retenido
    // hasta que se presente el examen práctico. Ver gatePractico().
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR_CON_PLAN");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("amarillo");
    expect(r.rulesFired.map((x) => x.id)).toEqual([5]);
    expect(r.planType).toBe("etica_trabajo");
  });

  it("Mock C (técnico-amargado, AC + emp rojos): críticos V + AC 50 + emp 50 → DESCARTAR por R2", () => {
    const scores = mockScores({
      integridad:              88,
      etica_trabajo:           82,
      autoconciencia:          50,
      empatia:                 50,
      conocimientos_practicos: null,
      optimismo_bondadoso:     65,
      inteligencia_curiosa:    65,
    });

    const r = evaluateCandidate(scores, cfgCh, aggCh);

    // Pass viejo aprobaría (técnica + ética sólidas). Guidara descarta:
    // chef sin AC ni empatía contagia mando frío a toda la cocina. R2
    // sobre importantes presentes {AC, emp}, ambos rojo → dispara.
    expect(r.decision).toBe("DESCARTAR");
    expect(r.bands.autoconciencia).toBe("rojo");
    expect(r.bands.empatia).toBe("rojo");
    expect(r.bands.integridad).toBe("verde");
    expect(r.bands.etica_trabajo).toBe("verde");
    const firedIds = r.rulesFired.map((x) => x.id);
    expect(firedIds).toContain(2);
    expect(firedIds).not.toContain(1);
    expect(firedIds).not.toContain(3);
    expect(r.planType).toBeNull();
  });
});

// ────────────────────────────────────────────────────────────────────────────
// EXAMEN PRÁCTICO OBLIGATORIO (2026-07-20)
//
// Antes, `conocimientos_practicos` pendiente dejaba pasar el caso al resto de
// las reglas y se decidía con 6 de 7 ejes: se podía contratar a alguien que
// nunca presentó el examen práctico.
//
// Regla nueva (gatePractico en evaluateCandidate):
//   · CONTRATAR / CONTRATAR_CON_PLAN con práctico pendiente → INCOMPLETO,
//     conservando rulesFired/plan/planType y exponiendo `provisionalDecision`.
//   · DESCARTAR NO se bloquea: si el psicométrico ya trae banderas rojas, se
//     resuelve sin gastarle un examen práctico al candidato.
// ────────────────────────────────────────────────────────────────────────────
describe("gatePractico — el examen práctico es obligatorio para contratar", () => {
  const perfilFuerte = {
    optimismo_bondadoso: 85,
    inteligencia_curiosa: 80,
    etica_trabajo: 90,
    empatia: 85,
    autoconciencia: 80,
    integridad: 90,
  };

  it("perfil impecable SIN práctico → INCOMPLETO (no CONTRATAR)", () => {
    const r = evaluateCandidate(
      mockScores({ ...perfilFuerte, conocimientos_practicos: null }),
      config
    );
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.provisionalDecision).toBe("CONTRATAR");
    expect(r.pendingPractical).toBe(true);
    expect(r.incompleteReason).toContain("práctico");
  });

  it("el mismo perfil CON práctico → CONTRATAR (no se rompió el camino feliz)", () => {
    const r = evaluateCandidate(
      mockScores({ ...perfilFuerte, conocimientos_practicos: 85 }),
      config
    );
    expect(r.decision).toBe("CONTRATAR");
    expect(r.provisionalDecision).toBeUndefined();
    expect(r.pendingPractical).toBe(false);
  });

  it("conserva las reglas disparadas al retener el veredicto", () => {
    const r = evaluateCandidate(
      mockScores({ ...perfilFuerte, conocimientos_practicos: null }),
      config
    );
    // No se pierde el análisis: R4 sigue registrada aunque la decisión se retenga.
    expect(r.rulesFired.map((x) => x.id)).toContain(4);
    expect(r.bands.integridad).toBe("verde");
  });

  it("DESCARTAR NO se bloquea por falta de práctico", () => {
    const r = evaluateCandidate(
      mockScores({
        optimismo_bondadoso: 20,
        inteligencia_curiosa: 20,
        etica_trabajo: 20,
        empatia: 20,
        autoconciencia: 20,
        integridad: 20,
        conocimientos_practicos: null,
      }),
      config
    );
    expect(r.decision).toBe("DESCARTAR");
    expect(r.provisionalDecision).toBeUndefined();
  });

  it("faltar OTRO eje además del práctico sigue siendo INCOMPLETO sin veredicto provisional", () => {
    const r = evaluateCandidate(
      mockScores({
        ...perfilFuerte,
        integridad: null,
        conocimientos_practicos: null,
      }),
      config
    );
    expect(r.decision).toBe("INCOMPLETO");
    expect(r.pendingPractical).toBe(false);
    expect(r.provisionalDecision).toBeUndefined();
  });
});
