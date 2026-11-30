import type {
  Eje,
  EjeConfig,
  RoleThresholds,
  RoleAggregationConfig,
  Categoria,
} from "./thresholds.js";
import { DEFAULT_AGGREGATION } from "./thresholds.js";

export type Band = "verde" | "amarillo" | "rojo" | "pendiente";

export type Decision =
  | "CONTRATAR"
  | "CONTRATAR_CON_PLAN"
  | "DESCARTAR"
  | "INCOMPLETO";

// Sub-tipo de plan de desarrollo cuando R5 dispara (ver Doc
// umbrales_mesero_v1 §3.4). Null cuando decision !== CONTRATAR_CON_PLAN
// o cuando no hay eje débil identificable. La UI del Modal del radar
// decide cómo renderizar cada tipo (ventana de evaluación, criterio de
// salida, etc.); aquí solo se determina el tipo.
//
// "etica_trabajo" es el sub-plan DEDICADO cuando el rol marca ética
// como CRÍTICO (Cocinero per umbrales_cocinero_v1 §3.4 — auditoría de
// mise en place / PEPS / cadena de frío / pasos saltados). En los 4
// roles previos (Sub/Mes/Cap/Barman) la ética es DEVELOPABLE y cae al
// catch-all "etica_curiosidad" compartido con inteligencia_curiosa.
// La decisión la toma `ejeToPlanType` consultando config[eje].categoria
// — el role's config es lo que distingue ambos planes.
//
// NOTA: conocimientos_practicos NO aparece como sub-plan porque ese
// eje se evalúa en el examen práctico (otro endpoint). En el psych
// siempre llega null → band "pendiente" → nunca entra al plan. Si en
// el futuro se integra práctico con scores Guidara y se quiere un
// sub-plan dedicado, agregar primero al Doc umbrales + a la UI, luego
// extender este tipo.
export type PlanType =
  | "integridad"
  | "autoconciencia"
  | "optimismo"
  | "empatia"
  | "etica_trabajo"
  | "etica_curiosidad"
  | null;

export type EjeScore = { score: number | null; evidence?: string };

export type CompetenciesGuidara = Record<Eje, EjeScore>;

export type RuleFired = {
  id: 1 | 2 | 3 | 4 | 5;
  description: string;
};

export type PlanItem = {
  eje: Eje;
  score: number;
  band: Band;
  labelEs: string;
};

export type EvaluationResult = {
  decision: Decision;
  rulesFired: RuleFired[];
  bands: Record<Eje, Band>;
  pendingPractical: boolean;
  plan: PlanItem[];
  planType: PlanType;
  incompleteReason?: string;
  /**
   * Veredicto que habría salido si el examen práctico ya estuviera presentado.
   * Sólo se llena cuando `decision === "INCOMPLETO"` por práctico pendiente
   * (ver gatePractico en evaluateCandidate). Permite a la UI mostrar
   * "iba para CONTRATAR, falta el práctico" sin perder el análisis.
   */
  provisionalDecision?: Decision;
};

export function bandFor(
  score: number | null | undefined,
  cfg: Pick<EjeConfig, "verde" | "amarillo">
): Band {
  if (score === null || score === undefined) return "pendiente";
  if (score >= cfg.verde) return "verde";
  if (score >= cfg.amarillo) return "amarillo";
  return "rojo";
}

const CATEGORY_RANK: Record<Categoria, number> = {
  CRITICO: 0,
  IMPORTANTE: 1,
  DEVELOPABLE: 2,
};

const BAND_RANK: Record<Band, number> = {
  rojo: 0,
  amarillo: 1,
  verde: 2,
  pendiente: 3,
};

function ejeToPlanType(
  eje: Eje,
  config: RoleThresholds
): Exclude<PlanType, null> {
  if (eje === "integridad") return "integridad";
  if (eje === "autoconciencia") return "autoconciencia";
  if (eje === "optimismo_bondadoso") return "optimismo";
  if (eje === "empatia") return "empatia";
  // etica_trabajo se separa cuando el rol lo marca CRÍTICO (Cocinero):
  // plan dedicado de auditoría de mise en place / PEPS / cadena de frío
  // / pasos saltados per umbrales_cocinero_v1 §3.4 — estructuralmente
  // distinto del genérico developable. En Sub/Mes/Cap/Barman la ética
  // es DEVELOPABLE y cae al catch-all etica_curiosidad compartido con
  // inteligencia_curiosa (sin regresión).
  if (eje === "etica_trabajo" && config[eje].categoria === "CRITICO") {
    return "etica_trabajo";
  }
  // etica_trabajo (DEVELOPABLE) e inteligencia_curiosa comparten plan
  // developable. conocimientos_practicos NUNCA llega aquí (ver
  // derivePlanType filter abajo); el catch-all es solo salvaguarda.
  return "etica_curiosidad";
}

// Eje "dominante" en el plan: jerarquía CRÍTICO > IMPORTANTE >
// DEVELOPABLE, dentro de cada nivel rojo > amarillo. El planType del
// candidato se determina por este eje (peor banda en la categoría más
// alta).
//
// Excluye conocimientos_practicos del eje dominante: el Doc
// umbrales_mesero_v1 §3.4 solo define sub-planes para los 6 ejes
// evaluados en el psicométrico. Si el plan contiene SOLO
// conocimientos_practicos (caso hipotético cuando se integre práctico
// con scores Guidara), retorna null y la UI muestra "con plan" sin
// sub-tipo dedicado hasta que se agregue al Doc.
function derivePlanType(
  plan: PlanItem[],
  config: RoleThresholds
): PlanType {
  const evaluablesEnPlan = plan.filter(
    (p) => p.eje !== "conocimientos_practicos"
  );
  if (evaluablesEnPlan.length === 0) return null;
  const sorted = [...evaluablesEnPlan].sort((a, b) => {
    const catCmp =
      CATEGORY_RANK[config[a.eje].categoria] -
      CATEGORY_RANK[config[b.eje].categoria];
    if (catCmp !== 0) return catCmp;
    return BAND_RANK[a.band] - BAND_RANK[b.band];
  });
  return ejeToPlanType(sorted[0].eje, config);
}

export function evaluateCandidate(
  scores: CompetenciesGuidara,
  config: RoleThresholds,
  aggregation: RoleAggregationConfig = DEFAULT_AGGREGATION
): EvaluationResult {
  const ejes = Object.keys(config) as Eje[];

  const bands = ejes.reduce((acc, e) => {
    acc[e] = bandFor(scores[e]?.score ?? null, config[e]);
    return acc;
  }, {} as Record<Eje, Band>);

  const pendientes = ejes.filter((e) => bands[e] === "pendiente");
  const pendingPractical =
    pendientes.length === 1 && pendientes[0] === "conocimientos_practicos";

  if (pendientes.length > 0 && !pendingPractical) {
    return {
      decision: "INCOMPLETO",
      rulesFired: [],
      bands,
      pendingPractical: false,
      plan: [],
      planType: null,
      incompleteReason: `Faltan scores en: ${pendientes
        .map((e) => config[e].labelEs)
        .join(", ")}`,
    };
  }

  const evaluables = ejes.filter((e) => bands[e] !== "pendiente");
  const criticos = evaluables.filter((e) => config[e].categoria === "CRITICO");
  const importantes = evaluables.filter(
    (e) => config[e].categoria === "IMPORTANTE"
  );

  const rulesFired: RuleFired[] = [];

  // R1 — rojo en algún eje CRÍTICO.
  const criticosEnRojo = criticos.filter((e) => bands[e] === "rojo");
  if (criticosEnRojo.length > 0) {
    rulesFired.push({
      id: 1,
      description: `Rojo en eje crítico: ${criticosEnRojo
        .map((e) => config[e].labelEs)
        .join(", ")}`,
    });
  }

  // R2 — N+ rojos en IMPORTANTES.
  // Tolerante a pendientes parciales: evalúa sobre los importantes
  // PRESENTES (evaluables) con el threshold del aggregation. NO
  // neutraliza la regla entera porque haya 1 importante pendiente —
  // si los demás importantes son rojo, R2 dispara igual. Para
  // Subgerente este cambio es no-op porque solo hay 2 importantes y
  // si 1 es pendiente el otro no puede alcanzar 2+ rojos por sí solo.
  const rojosEnImportantes = importantes.filter((e) => bands[e] === "rojo");
  if (
    importantes.length > 0 &&
    rojosEnImportantes.length >= aggregation.rule2MinRojosImportantes
  ) {
    rulesFired.push({
      id: 2,
      description: `${rojosEnImportantes.length} eje(s) importante(s) en rojo (umbral: ≥${aggregation.rule2MinRojosImportantes}): ${rojosEnImportantes
        .map((e) => config[e].labelEs)
        .join(", ")}`,
    });
  }

  // R3 — acumulación de rojos o amarillos. Thresholds del aggregation.
  const rojos = evaluables.filter((e) => bands[e] === "rojo");
  const amarillos = evaluables.filter((e) => bands[e] === "amarillo");
  if (
    rojos.length >= aggregation.rule3MinRojosTotales ||
    amarillos.length >= aggregation.rule3MinAmarillosTotales
  ) {
    rulesFired.push({
      id: 3,
      description: `${rojos.length} rojo(s) y ${amarillos.length} amarillo(s) (umbral: ≥${aggregation.rule3MinRojosTotales} rojos o ≥${aggregation.rule3MinAmarillosTotales} amarillos)`,
    });
  }

  if (rulesFired.length > 0) {
    return {
      decision: "DESCARTAR",
      rulesFired,
      bands,
      pendingPractical,
      plan: [],
      planType: null,
    };
  }

  // 2026-07-20 — EL EXAMEN PRÁCTICO ES OBLIGATORIO PARA CONTRATAR.
  //
  // Antes, `pendingPractical` dejaba pasar el caso al resto de las reglas y se
  // decidía con 6 de 7 ejes: un candidato podía salir CONTRATAR sin haber
  // presentado nunca el examen práctico.
  //
  // Sólo se bloquea el lado POSITIVO. DESCARTAR ya se resolvió arriba a
  // propósito: si el psicométrico trae banderas rojas no tiene caso gastarle
  // un examen práctico al candidato.
  //
  // Se conservan rulesFired / plan / planType y se expone `provisionalDecision`
  // para que la UI pueda decir "iba para CONTRATAR, falta el práctico" en vez
  // de perder el análisis ya calculado.
  const gatePractico = (resultado: EvaluationResult): EvaluationResult => {
    if (!pendingPractical) return resultado;
    if (
      resultado.decision !== "CONTRATAR" &&
      resultado.decision !== "CONTRATAR_CON_PLAN"
    ) {
      return resultado;
    }
    return {
      ...resultado,
      decision: "INCOMPLETO",
      provisionalDecision: resultado.decision,
      incompleteReason:
        "Falta el examen práctico (Conocimientos prácticos). Es obligatorio antes de contratar.",
    };
  };

  // R4 — todos verde, o todos verde + 1 amarillo en eje DEVELOPABLE.
  const amarillosDevelopable = amarillos.filter(
    (e) => config[e].categoria === "DEVELOPABLE"
  );
  const todosVerde = rojos.length === 0 && amarillos.length === 0;
  const todosVerdeConUnDevelopable =
    rojos.length === 0 &&
    amarillos.length === 1 &&
    amarillosDevelopable.length === 1;

  if (todosVerde || todosVerdeConUnDevelopable) {
    rulesFired.push({
      id: 4,
      description: todosVerde
        ? "Todos los ejes evaluados en verde"
        : `Todos verde con 1 amarillo developable (${amarillosDevelopable
            .map((e) => config[e].labelEs)
            .join(", ")})`,
    });
    return gatePractico({
      decision: "CONTRATAR",
      rulesFired,
      bands,
      pendingPractical,
      plan: [],
      planType: null,
    });
  }

  // R5 — catch-all. Plan derivado del eje más débil (jerarquía
  // CRÍTICO > IMPORTANTE > DEVELOPABLE, luego rojo > amarillo).
  const plan: PlanItem[] = evaluables
    .filter((e) => bands[e] === "rojo" || bands[e] === "amarillo")
    .map((e) => ({
      eje: e,
      score: scores[e].score as number,
      band: bands[e],
      labelEs: config[e].labelEs,
    }));

  rulesFired.push({
    id: 5,
    description: "Caso mixto: requiere plan de desarrollo",
  });

  return gatePractico({
    decision: "CONTRATAR_CON_PLAN",
    rulesFired,
    bands,
    pendingPractical,
    plan,
    planType: derivePlanType(plan, config),
  });
}
