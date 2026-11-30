export type RoleCode = "assistant_manager" | "waiter" | "captain" | "barman" | "cook" | "chef_manager";

export type Eje =
  | "optimismo_bondadoso"
  | "inteligencia_curiosa"
  | "etica_trabajo"
  | "empatia"
  | "autoconciencia"
  | "integridad"
  | "conocimientos_practicos";

export type Categoria = "CRITICO" | "IMPORTANTE" | "DEVELOPABLE";

export type EjeConfig = {
  verde: number;
  amarillo: number;
  categoria: Categoria;
  labelEs: string;
};

export type RoleThresholds = Record<Eje, EjeConfig>;

// Reglas de agregación parametrizadas por role. R2 y R3 usan estos
// thresholds en lugar de constantes hardcoded.
//
// Subgerente (histórico): rule2=2 reproduce el `every()` viejo porque
// Subgerente tenía 2 importantes (empatía + conoc_prácticos). rule3=2
// y rule3Am=4 son los valores originales del Doc umbrales_subgerente_v2.
//
// Mesero: rule2=2 (2+ rojos en importantes; ahora hay 4 importantes,
// así que ya no es "todos"). rule3=3 (Doc umbrales_mesero_v1 sube el
// umbral porque Mesero tiene más amarillos posibles por bandas
// estrictas).
//
// Capitán: rule2=2 sobre importantes PRESENTES (Doc umbrales_capitan_v1
// §3.1 R2). Capitán tiene 3 importantes nominales (optimismo + empatía
// + conoc_prácticos) pero conoc_prácticos.score === null casi siempre en
// el psych submit. En la práctica R2 opera sobre {optimismo, empatía} y
// exige ambos en rojo. La función ya filtra `evaluables` antes de
// contar (ver guidaraDecision.ts:159-161), así que el threshold 2 es
// correcto sin lógica adicional. rule3=3/4 igual que Mesero.
//
// Barman: misma estructura que Capitán (2 CRÍTICOS + 3 IMPORTANTES + 2
// DEVELOPABLES) por razones distintas — Capitán es mando, Barman es
// ejecutor único con aislamiento + cliente a 60cm + máxima exposición
// dinero+alcohol+propinas. rule2=2 sobre {optimismo, empatía} cuando
// conoc null. rule3=3/4 igual que Mesero/Capitán. La diferenciación de
// Barman queda en las BANDAS (integridad verde ≥85, +5 estricto sobre
// Sub/Cap, al nivel de Mesero) y en las CATEGORÍAS (autoconciencia
// CRÍTICO captura tipología "técnico amargado del mercado de barra").
//
// Cocinero: PRIMER rol del cronograma con 2 CRÍTICOS = integridad +
// etica_trabajo (ética sube de DEVELOPABLE a CRÍTICO). Doc
// umbrales_cocinero_v1 §1. R1 tiene dos puertas, ambas independientes
// — el código de evaluateCandidate ya itera sobre todos los críticos
// sin asumir cardinalidad, así que esta novedad es config-only.
// rule2=2 sobre {autoconc, empatía} cuando conoc null (igual que Cap /
// Barman). rule3=3/4. Bandas más permisivas que Barman porque cocinero
// no tiene cliente enfrente: autoconciencia baja a IMPORTANTE 70/55,
// developables 60/45 (vs 65-70 en Sub/Cap/Barman).
export type RoleAggregationConfig = {
  rule2MinRojosImportantes: number;
  rule3MinRojosTotales: number;
  rule3MinAmarillosTotales: number;
};

export const EJES_ORDER: Eje[] = [
  "integridad",
  "autoconciencia",
  "empatia",
  "conocimientos_practicos",
  "etica_trabajo",
  "inteligencia_curiosa",
  "optimismo_bondadoso",
];

export const THRESHOLDS_BY_ROLE: Record<RoleCode, RoleThresholds> = {
  assistant_manager: {
    integridad:              { verde: 80, amarillo: 65, categoria: "CRITICO",     labelEs: "Integridad" },
    autoconciencia:          { verde: 75, amarillo: 60, categoria: "CRITICO",     labelEs: "Autoconciencia" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    etica_trabajo:           { verde: 70, amarillo: 55, categoria: "DEVELOPABLE", labelEs: "Ética de trabajo" },
    inteligencia_curiosa:    { verde: 65, amarillo: 50, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
    optimismo_bondadoso:     { verde: 60, amarillo: 45, categoria: "DEVELOPABLE", labelEs: "Optimismo bondadoso" },
  },
  waiter: {
    integridad:              { verde: 85, amarillo: 70, categoria: "CRITICO",     labelEs: "Integridad" },
    autoconciencia:          { verde: 75, amarillo: 60, categoria: "IMPORTANTE",  labelEs: "Autoconciencia" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    optimismo_bondadoso:     { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Optimismo bondadoso" },
    etica_trabajo:           { verde: 70, amarillo: 55, categoria: "DEVELOPABLE", labelEs: "Ética de trabajo" },
    inteligencia_curiosa:    { verde: 65, amarillo: 50, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
  },
  // Capitán (umbrales_capitan_v1) — estructura INTERMEDIA entre Sub y
  // Mes: hereda 2 CRÍTICOS de Subgerente (integridad + autoconciencia,
  // rol de mando) y mantiene Optimismo IMPORTANTE como Mesero (motor
  // del piso). Integridad bandas como Sub (verde ≥80), NO +5 estricto
  // como Mes — capitán media descuentos con responsabilidad jerárquica,
  // no tiene caja directa.
  captain: {
    integridad:              { verde: 80, amarillo: 65, categoria: "CRITICO",     labelEs: "Integridad" },
    autoconciencia:          { verde: 75, amarillo: 60, categoria: "CRITICO",     labelEs: "Autoconciencia" },
    optimismo_bondadoso:     { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Optimismo bondadoso" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    etica_trabajo:           { verde: 70, amarillo: 55, categoria: "DEVELOPABLE", labelEs: "Ética de trabajo" },
    inteligencia_curiosa:    { verde: 65, amarillo: 50, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
  },
  // Barman (umbrales_barman_v1) — estructura 2 CRÍTICOS + 3 IMPORTANTES +
  // 2 DEVELOPABLES paralela a Capitán pero por razones distintas:
  // ejecutor único con aislamiento operativo + cliente a 60 cm sin escape
  // físico + MÁXIMA exposición directa a dinero líquido + alcohol +
  // propinas de los 6 puestos del piso. Integridad verde ≥85 (+5
  // estricto sobre Sub/Cap, al nivel de Mesero) por tentación directa al
  // barman (propinas sin testigo, cambio del cliente, trago del
  // compañero). Autoconciencia CRÍTICO captura tipología "técnico
  // amargado del mercado de barra" que pasa el filtro técnico pero
  // pierde al cliente regular.
  barman: {
    integridad:              { verde: 85, amarillo: 70, categoria: "CRITICO",     labelEs: "Integridad" },
    autoconciencia:          { verde: 75, amarillo: 60, categoria: "CRITICO",     labelEs: "Autoconciencia" },
    optimismo_bondadoso:     { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Optimismo bondadoso" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    etica_trabajo:           { verde: 70, amarillo: 55, categoria: "DEVELOPABLE", labelEs: "Ética de trabajo" },
    inteligencia_curiosa:    { verde: 65, amarillo: 50, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
  },
  // Cocinero (umbrales_cocinero_v1) — PRIMER rol del cronograma con
  // ética CRÍTICO. Back-of-house: sin cliente enfrente, el daño por
  // falla de carácter es invisible-y-diferido (intoxicación 48h,
  // inconsistencia no rastreable, merma silenciosa). Integridad
  // bandas como Sub/Cap (80/65), NO al nivel Barman/Mesero — el
  // cocinero no maneja dinero líquido directo. Ética 75/60 CRÍTICO
  // captura disciplina de proceso invisible (mise en place, PEPS,
  // cadena de frío, no cortar camino bajo presión); rojo en ética
  // dispara R1 igual que rojo en integridad. Autoconciencia baja a
  // IMPORTANTE 70/55 (el cocinero no tiene cliente que pague la
  // auto-ceguera — el PLATO sí, pero la disciplina de proceso
  // crítica compensa parcialmente). Developables 60/45 (más
  // permisivo que los otros 4 roles porque pesan menos relativamente
  // que los dos críticos).
  cook: {
    integridad:              { verde: 80, amarillo: 65, categoria: "CRITICO",     labelEs: "Integridad" },
    etica_trabajo:           { verde: 75, amarillo: 60, categoria: "CRITICO",     labelEs: "Ética de trabajo" },
    autoconciencia:          { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Autoconciencia" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    optimismo_bondadoso:     { verde: 60, amarillo: 45, categoria: "DEVELOPABLE", labelEs: "Optimismo bondadoso" },
    inteligencia_curiosa:    { verde: 60, amarillo: 45, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
  },
  // Chef (umbrales_chef_v1) — SEGUNDO rol del cronograma con
  // ética CRÍTICO (después de Cocinero). Mando alto de cocina:
  // custodio del proceso invisible que el equipo ejecuta.
  // Bandas +5 estricto sobre Cocinero en los 2 críticos
  // (integridad 85/70 vs 80/65, ética 80/65 vs 75/60). Razón
  // operativa: el Chef MODELA disciplina para todo el equipo
  // (multiplicador) vs Cocinero que la EJECUTA (impacto
  // individual). Plan-ética reusa el planType "etica_trabajo"
  // introducido en PR Co3 pero con CONTENIDO distinto: ángulo
  // de mando (auditar modelaje al equipo, no solo disciplina
  // propia). Resto de bandas idénticas a Cocinero — el extra
  // de mando se absorbe en los 2 críticos, no en AC/empatía.
  chef_manager: {
    integridad:              { verde: 85, amarillo: 70, categoria: "CRITICO",     labelEs: "Integridad" },
    etica_trabajo:           { verde: 80, amarillo: 65, categoria: "CRITICO",     labelEs: "Ética de trabajo" },
    autoconciencia:          { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Autoconciencia" },
    empatia:                 { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Empatía" },
    conocimientos_practicos: { verde: 70, amarillo: 55, categoria: "IMPORTANTE",  labelEs: "Conocimientos prácticos" },
    optimismo_bondadoso:     { verde: 60, amarillo: 45, categoria: "DEVELOPABLE", labelEs: "Optimismo bondadoso" },
    inteligencia_curiosa:    { verde: 60, amarillo: 45, categoria: "DEVELOPABLE", labelEs: "Inteligencia curiosa" },
  },
};

export const AGGREGATION_BY_ROLE: Record<RoleCode, RoleAggregationConfig> = {
  assistant_manager: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     2,
    rule3MinAmarillosTotales: 4,
  },
  waiter: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     3,
    rule3MinAmarillosTotales: 4,
  },
  captain: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     3,
    rule3MinAmarillosTotales: 4,
  },
  barman: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     3,
    rule3MinAmarillosTotales: 4,
  },
  cook: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     3,
    rule3MinAmarillosTotales: 4,
  },
  chef_manager: {
    rule2MinRojosImportantes: 2,
    rule3MinRojosTotales:     3,
    rule3MinAmarillosTotales: 4,
  },
};

// Default = comportamiento histórico Subgerente. evaluateCandidate lo
// usa cuando no se pasa aggregation explícita, para que los call sites
// pre-Mesero (incluyendo los 5 tests Subgerente calibrados a
// #659/#660/#661) sigan funcionando sin tocarlos.
export const DEFAULT_AGGREGATION: RoleAggregationConfig =
  AGGREGATION_BY_ROLE.assistant_manager;

export function getThresholdsForRole(role: RoleCode): RoleThresholds {
  return THRESHOLDS_BY_ROLE[role];
}

export function getAggregationForRole(role: RoleCode): RoleAggregationConfig {
  return AGGREGATION_BY_ROLE[role];
}
