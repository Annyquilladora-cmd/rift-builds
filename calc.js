// Rift Builds: camada de cálculo sobre o motor do riftinfos (pasta engine/).
import * as D from "./engine/dados.js";
import * as C from "./engine/combate.js";
import * as E from "./engine/simulador/estado.js";

export { D, C, E };
export const SLOTS = ["weapon", "helmet", "armor", "ring"];
export const NOME_SLOT = { weapon: "Arma", helmet: "Elmo", armor: "Armadura", ring: "Anel" };
export const ATRIBUTOS = ["str", "agi", "vit", "def", "luk"];
export const NOME_ATR = { str: "Força", agi: "Agilidade", vit: "Vitalidade", def: "Defesa", luk: "Sorte" };
export const DESC_ATR = {
  str: "+1,5 de ataque e +1,5% do ataque total",
  agi: "+2% de velocidade de ataque",
  vit: "+10 de vida e +1,5% da vida total",
  def: "+0,8 de defesa e +1,5% da defesa total",
  luk: "+0,4% de crítico; acima de 60%, cada 1% vira +3% de dano crítico",
};
export const ENGASTES = [0, 1, 2, 3, 4, 3, 5, 6, 6];
export const TIPOS_GEMA = Object.keys(D.catalogoGemas);
export const NOME_TIER = ["", "Lasca", "Comum", "Lapidada", "Perfeita", "Suprema", "Prismática"];
export const tierMax = (raridade) => (raridade >= 6 ? 6 : 5);
// Evolução recomendada: Prismática (T6) só no Celestial; Suprema (T5) no Arcano e abaixo.
export const tierRecomendado = (raridade) => (raridade >= 8 ? 6 : 5);
export const engastesDe = (item) => (Number(item.itemLevel) >= 20 ? ENGASTES[item.rarity] ?? 0 : 0);

// Custo de atributo: ajustado a dois valores reais do jogo (Força 160→161 = 8.025.343; Agilidade 150→151 = 4.079.678).
export const CUSTO_BASE = 159.61;
export const custoNivel = (nivel, fator = 1) => Math.round(CUSTO_BASE * 1.07 ** nivel * fator);

export function setsDaClasse(cls) {
  return Object.entries(D.catalogoConjuntos)
    .filter(([, s]) => s.classe === cls || s.compartilhado)
    .map(([k, s]) => ({ k, ...s }))
    .sort((a, b) => b.raridadePadrao - a.raridadePadrao || a.nome.localeCompare(b.nome));
}
export function aneis() {
  return Object.entries(D.catalogoAneis).map(([look, a]) => ({ look: Number(look), ...a }))
    .sort((a, b) => b.raridadeMin - a.raridadeMin || a.nome.localeCompare(b.nome));
}
const campo = { weapon: "arma", helmet: "elmo", armor: "armadura" };
export const kindDoSet = (setK, slot) => D.catalogoConjuntos[setK]?.[campo[slot] + "Kind"] || "";
export const nomeDoSet = (setK, slot) => D.catalogoConjuntos[setK]?.[campo[slot] + "Nome"] || NOME_SLOT[slot];

export function statsEstimados(item, cls) {
  E.simulacao.estadoSimulador ??= { cls, itens: [] };
  E.simulacao.estadoSimulador.cls = cls;
  const copia = { slot: item.slot, kind: item.kind || "", set: item.set || null, look: item.look ?? 0, rarity: item.rarity, itemLevel: item.itemLevel, gems: [] };
  E.aplicarAtributosPadraoNoItem(copia, false);
  return { atk: copia.atk, def: copia.def, hp: copia.hp, crit: copia.crit, spd: copia.spd };
}

export function criarGema(tipo, slot, tier, itemLevel, roll = 1) {
  const g = E.criarGemaPreset(tipo, slot, tier, itemLevel, roll);
  if (g) g.roll = roll;
  return g;
}

// Item do estado (JSON simples) → item que o motor entende.
export function paraMotor(item) {
  const sockets = engastesDe(item);
  return {
    slot: item.slot, kind: item.kind || "", set: item.set || null, look: item.look ?? 0,
    rarity: item.rarity, itemLevel: item.itemLevel, sockets,
    name: item.slot === "ring" ? (D.catalogoAneis[item.look]?.nome || "Anel") : item.name,
    ...item.base,
    gems: (item.gems || []).slice(0, sockets).filter(Boolean),
  };
}

export function avaliar(estado, sobrescrever = {}) {
  const cls = estado.cls, nivel = Number(estado.level) || 1;
  const atr = sobrescrever.atr || estado.atr;
  const itens = (sobrescrever.itens || SLOTS.map((s) => estado.itens[s]).filter(Boolean)).map((i) => (i.sockets !== undefined && i.gems && !i.base ? i : paraMotor(i)));
  const status = C.calcularStatusSimulados(cls, nivel, atr, itens);
  const m = C.calcularMetricasCombate(cls, nivel, status, itens);
  const fc = C.calcularFc(cls, status);
  const tot = C.agregarItens(itens);
  const curaSeg = cls === "cleric" ? m.healPower * (m.cadenciaReal || 0) : 0;
  return { status, m, fc, dps: m.dpsCombateMedio || 0, cura: curaSeg, totais: tot, itens };
}
export const valorAlvo = (r, alvo) => (alvo === "dps" ? (r.cls === "cleric" ? r.cura : r.dps) : r.fc);
function alvoDe(r, alvo, cls) { return alvo === "dps" ? (cls === "cleric" ? r.cura : r.dps) : r.fc; }

// Otimização por engaste: tenta os 5 tipos em cada engaste e repete até parar de melhorar.
// modoTier: "atual" mantém o tier de cada engaste; um número força esse tier (limitado pela raridade).
export function otimizarGemas(estado, alvo = "fc", modoTier = "atual", roll = 1) {
  const cls = estado.cls;
  const itens = SLOTS.map((s) => estado.itens[s]).filter(Boolean).map((i) => {
    const n = engastesDe(i);
    const gems = Array.from({ length: n }, (_, k) => {
      const g = i.gems?.[k];
      const tier = modoTier === "atual" ? (g?.tier || tierMax(i.rarity)) : Math.min(Number(modoTier), tierRecomendado(i.rarity));
      return { tipo: g?.type || "emerald", tier };
    });
    return { item: i, gems };
  });
  const cache = new Map();
  const gemaDe = (it, g) => {
    const chave = it.item.slot + g.tipo + g.tier;
    if (!cache.has(chave)) cache.set(chave, criarGema(g.tipo, it.item.slot, g.tier, it.item.itemLevel, roll));
    return cache.get(chave);
  };
  const montar = () => itens.map((it) => ({ ...paraMotor(it.item), gems: it.gems.map((g) => gemaDe(it, g)) }));
  const medir = () => alvoDe(avaliar(estado, { itens: montar() }), alvo, cls);
  let melhor = medir();
  for (let passada = 0; passada < 6; passada++) {
    let mudou = false;
    for (const it of itens) for (const g of it.gems) {
      const original = g.tipo;
      let melhorTipo = original;
      for (const tipo of TIPOS_GEMA) {
        if (tipo === original) continue;
        g.tipo = tipo;
        const v = medir();
        if (v > melhor * (1 + 1e-9)) { melhor = v; melhorTipo = tipo; mudou = true; }
      }
      g.tipo = melhorTipo;
    }
    if (!mudou) break;
  }
  const resultado = {};
  for (const it of itens) resultado[it.item.slot] = it.gems.map((g) => gemaDe(it, g));
  return { gems: resultado, valor: melhor };
}

// Melhores trocas de uma gema só (mesmo tier e rolagem) e melhores upgrades de tier.
export function sugestoes(estado, alvo = "fc", n = 5) {
  const base = alvoDe(avaliar(estado), alvo, estado.cls);
  const trocas = [], upgrades = [];
  const medir = (slot, it, gems) => alvoDe(avaliar({ ...estado, itens: { ...estado.itens, [slot]: { ...it, gems } } }), alvo, estado.cls);
  for (const slot of SLOTS) {
    const it = estado.itens[slot];
    if (!it) continue;
    const ns = engastesDe(it);
    const atuais = Array.from({ length: ns }, (_, i) => it.gems?.[i] || null);
    for (let k = 0; k < ns; k++) {
      const g = atuais[k];
      const tier = g?.tier || tierMax(it.rarity), roll = g?.roll || 1;
      let melhor = null;
      for (const tipo of TIPOS_GEMA) {
        if (g && g.type === tipo) continue;
        const nova = criarGema(tipo, slot, tier, it.itemLevel, roll);
        const gems = [...atuais]; gems[k] = nova;
        const v = medir(slot, it, gems);
        if (!melhor || v > melhor.v) melhor = { slot, k, de: g, para: nova, v };
      }
      if (melhor && melhor.v > base * 1.0005) trocas.push({ ...melhor, ganho: melhor.v / base - 1 });
      if (g && g.tier < tierRecomendado(it.rarity)) {
        const nova = criarGema(g.type, slot, tierRecomendado(it.rarity), it.itemLevel, roll);
        const gems = [...atuais]; gems[k] = nova;
        const v = medir(slot, it, gems);
        if (v > base * 1.0005) upgrades.push({ slot, k, de: g, para: nova, v, ganho: v / base - 1 });
      }
    }
  }
  const ordenar = (l) => l.sort((a, b) => b.ganho - a.ganho).slice(0, n);
  return { trocas: ordenar(trocas), upgrades: ordenar(upgrades) };
}

// Ganho de +n níveis em cada atributo.
export function ganhosAtributos(estado, n = 1) {
  const base = avaliar(estado);
  return ATRIBUTOS.map((a) => {
    const atr = { ...estado.atr, [a]: (Number(estado.atr[a]) || 0) + n };
    const r = avaliar(estado, { atr });
    let custo = 0;
    for (let k = 0; k < n; k++) custo += custoNivel((Number(estado.atr[a]) || 0) + k, estado.fatorCusto || 1);
    return {
      a, custo,
      fc: r.fc / base.fc - 1,
      dps: base.dps ? r.dps / base.dps - 1 : 0,
      cura: base.cura ? r.cura / base.cura - 1 : 0,
      fcAbs: r.fc - base.fc,
    };
  });
}

// Plano de ouro: compra níveis um a um no atributo que rende mais por ouro.
export function planoDeOuro(estado, ouro, alvo = "fc", bloquear = []) {
  const atr = { ...estado.atr };
  let resto = ouro, passos = 0;
  const comprados = Object.fromEntries(ATRIBUTOS.map((a) => [a, 0]));
  let atual = alvoDe(avaliar(estado, { atr }), alvo, estado.cls);
  const inicio = atual;
  while (passos++ < 3000) {
    let melhor = null;
    for (const a of ATRIBUTOS) {
      if (bloquear.includes(a)) continue;
      const custo = custoNivel(Number(atr[a]) || 0, estado.fatorCusto || 1);
      if (custo > resto) continue;
      const v = alvoDe(avaliar(estado, { atr: { ...atr, [a]: (Number(atr[a]) || 0) + 1 } }), alvo, estado.cls);
      const razao = (v - atual) / custo;
      if (!melhor || razao > melhor.razao) melhor = { a, custo, v, razao };
    }
    if (!melhor || melhor.razao <= 0) break;
    atr[melhor.a] = (Number(atr[melhor.a]) || 0) + 1;
    comprados[melhor.a]++;
    resto -= melhor.custo;
    atual = melhor.v;
  }
  return { atr, comprados, gasto: ouro - resto, ganho: inicio ? atual / inicio - 1 : 0 };
}

// FC/DPS de cada conjunto da classe usando os mesmos níveis e gemas que você tem hoje.
export function rankingConjuntos(estado) {
  return setsDaClasse(estado.cls).map((s) => {
    const itens = { ...estado.itens };
    for (const slot of ["weapon", "helmet", "armor"]) {
      const atual = estado.itens[slot];
      if (!atual) continue;
      itens[slot] = trocarConjunto(atual, s.k, estado.cls);
    }
    const r = avaliar({ ...estado, itens });
    return { set: s, fc: r.fc, dps: r.dps, cura: r.cura };
  });
}

export function trocarConjunto(item, setK, cls, nivel = item.itemLevel) {
  const s = D.catalogoConjuntos[setK];
  const novo = {
    slot: item.slot, set: setK, kind: kindDoSet(setK, item.slot), name: nomeDoSet(setK, item.slot),
    rarity: s.raridadePadrao, itemLevel: nivel, modo: "estimado",
  };
  novo.base = statsEstimados(novo, cls);
  novo.gems = refazerGemas(item.gems, novo);
  return novo;
}

export function refazerGemas(gems = [], item) {
  const n = engastesDe(item);
  return Array.from({ length: n }, (_, k) => {
    const g = gems[k];
    if (!g) return null;
    return criarGema(g.type, item.slot, Math.min(g.tier, tierMax(item.rarity)), item.itemLevel, rolagemDe(g));
  });
}

// Estima a rolagem de uma gema importada comparando com o valor de rolagem 100%.
export function rolagemDe(g) {
  if (g.roll) return g.roll;
  const ref = E.criarGemaPreset(g.type, g.slotOrigem || "weapon", g.tier, g.itemLevelOrigem || 300, 1);
  if (!ref || !ref.value) return 1;
  return Math.min(1.15, Math.max(0.85, g.value / ref.value));
}

// Importa o JSON de /api/profile/{nick}.
export function importarPerfil(perfil) {
  const cls = perfil.cls || "archer";
  const itens = {};
  for (const i of perfil.equipped || []) {
    if (!SLOTS.includes(i.slot)) continue;
    itens[i.slot] = {
      slot: i.slot, set: i.set || null, kind: i.kind || "", look: i.look ?? 0, name: i.name,
      rarity: i.rarity, itemLevel: i.itemLevel, modo: "real",
      tier: i.tier ?? 0, vKind: i.vKind ?? "", vLook: i.vLook ?? i.look ?? 0, vTier: i.vTier ?? i.tier ?? 0,
      base: { atk: i.atk, def: i.def, hp: i.hp, crit: i.crit, spd: i.spd },
      gems: (i.gems || []).map((g) => g && { ...g, slotOrigem: i.slot, itemLevelOrigem: i.itemLevel }),
    };
    for (const g of itens[i.slot].gems) if (g) g.roll = rolagemDe(g);
  }
  return {
    nick: perfil.displayName || perfil.login || "", cls, level: perfil.level,
    atr: C.inferirAtributosBase(perfil), itens, powerReal: perfil.power, statsReais: perfil.stats,
    cosmetico: (perfil.equipped || []).find((i) => i.slot === "cosmetic")?.kind || "",
  };
}

export function alertas(estado, r) {
  const out = [];
  const st = r.status;
  if (st.crit >= 60) out.push(["info", `Seu crítico já está no teto de 60%. Todo CRÍT a mais (gemas, Sorte, set) vira dano crítico: hoje +${Math.round(st.critDmg * 100)}%.`]);
  const cap = C.obterCapAspd(estado.cls);
  if (st.aspd > cap) out.push(["info", `Velocidade ${st.aspd.toFixed(2)} passa do teto de ${cap} ataques/s. O excesso vira multiplicador de dano (×${(st.aspd / cap).toFixed(2)}), então VEL continua valendo.`]);
  const cont = r.totais.contagemConjuntos || {};
  for (const [k, n] of Object.entries(cont)) {
    const s = D.catalogoConjuntos[k];
    if (s && n === 2) out.push(["aviso", `${s.nome}: 2 de 3 peças. Falta 1 para o bônus de 3 peças (${E.formatarBonusConjuntoCurto(s.b3)}).`]);
  }
  const pecas = ["weapon", "helmet", "armor"].map((s) => estado.itens[s]).filter(Boolean);
  if (pecas.length === 3 && !Object.values(cont).some((n) => n >= 2)) out.push(["aviso", "Nenhum bônus de conjunto ativo: as 3 peças são de sets diferentes."]);
  let vazios = 0, abaixo = 0, rubis = 0, prismaFora = 0;
  for (const i of SLOTS.map((s) => estado.itens[s]).filter(Boolean)) {
    const n = engastesDe(i);
    for (let k = 0; k < n; k++) {
      const g = i.gems?.[k];
      if (!g) vazios++;
      else { if (g.tier < tierRecomendado(i.rarity)) abaixo++; if (g.tier >= 6 && i.rarity < 8) prismaFora++; if (g.type === "ruby") rubis++; }
    }
  }
  if (vazios) out.push(["aviso", `${vazios} engaste(s) vazio(s).`]);
  if (abaixo) out.push(["dica", `${abaixo} gema(s) abaixo do tier recomendado (Prismática T6 no Celestial, Suprema T5 no Arcano e abaixo).`]);
  if (prismaFora) out.push(["dica", `${prismaFora} Prismática(s) fora de peça Celestial. Prefira guardar as T6 para o Celestial e usar Suprema (T5) no Arcano.`]);
  if (rubis && estado.cls !== "cleric") out.push(["dica", `${rubis} Rubi(s): não dão VEL nem CRÍT. Para Arqueiro e Guerreiro costumam render menos que Esmeralda, Safira ou Ametista.`]);
  return out;
}

export function nota(proporcao) {
  if (proporcao >= 0.985) return ["S", "Gemas no ponto ótimo"];
  if (proporcao >= 0.93) return ["A", "Muito perto do ótimo"];
  if (proporcao >= 0.85) return ["B", "Dá para melhorar trocando algumas gemas"];
  if (proporcao >= 0.7) return ["C", "Várias gemas no lugar errado"];
  return ["D", "Vale refazer os engastes"];
}

// ---------- Anéis ----------
// Avaliação de utilidade (tier) tirada das tabelas do riftinfos (src/tierlist.mjs), resumida.
// geral vale para qualquer classe; por classe sobrescreve quando existe.
const UTIL_ANEL_GERAL = {
  23: ["S+", "+30% de dano para o grupo a cada 10s, com muita VEL, HP e DEF"],
  20: ["S+", "Maior crítico do jogo; todo crítico explode em até 4 alvos (120%)"],
  21: ["S+", "Muita VEL; 20% dos golpes soltam raio de 160% em até 4 alvos"],
  22: ["S+", "Tanque: até +90% de dano conforme a vida perdida e 9% de roubo de vida"],
  17: ["S+", "Purifica o grupo a cada 10s, dá imunidade, escudo e cura"],
  15: ["S+", "Renasce uma vez com 70% de HP e 40% de escudo"],
  14: ["S+", "Eco sem recarga: ricochete de 60% e 20% de chance de repetir o golpe"],
  24: ["S", "+40% de dano nos críticos"],
  19: ["S", "Escudo pessoal de 15% da vida e lentidão nos inimigos"],
  18: ["S", "Críticos envenenam; +20% de dano em alvo envenenado ou sangrando"],
  16: ["A", "Até +40% ATK, mas depende de abater lacaios"],
  25: ["A", "Cura 12% no aliado mais ferido e escudo próprio"],
};
const UTIL_ANEL_CLASSE = {
  warrior: {
    14: ["S+", "Pode repetir a implosão da Singularidade"],
    17: ["S+", "Com o HP alto do Guerreiro, o escudo do grupo fica enorme"],
    15: ["S+", "Volta para a linha de frente na Raid"],
    19: ["S", "Escudo pessoal rende mais com a vida alta do Guerreiro"],
    18: ["S", "O sangramento do Domador já ativa os +20% de dano"],
    16: ["A", "Só rende com lacaios constantes"],
  },
  archer: {
    14: ["S+", "O eco age em todas as flechas e rajadas, sem recarga"],
    15: ["S+", "Segunda vida para a classe de menor vida base"],
    17: ["S", "Limpa sangramento e controle, mas o escudo fica menor com o HP do Arqueiro"],
    18: ["S", "Flechas críticas mantêm o veneno no chefe"],
    19: ["A", "Escudo menor por causa da vida base baixa"],
    16: ["A", "Bom em ondas cheias, fraco contra chefe isolado"],
  },
  cleric: {
    17: ["S+", "Prioridade máxima: remove o silêncio que trava a Luz Divina"],
    15: ["S+", "Se o Clérigo cai na Raid, o grupo fica sem cura"],
    19: ["S", "Escudo pessoal e VEL extra mantêm o suporte vivo"],
    18: ["A", "Só para Clérigo ofensivo"],
    14: ["A", "Só em build ofensiva; não repete curas"],
    16: ["B", "Pouco ajuda na função de suporte"],
  },
};
const ORDEM_TIER = { "S+": 0, S: 1, A: 2, B: 3, C: 4 };

export function utilidadeAnel(look, cls) {
  const u = UTIL_ANEL_CLASSE[cls]?.[look] || UTIL_ANEL_GERAL[look];
  return u ? { tier: u[0], motivo: u[1] } : { tier: "—", motivo: "" };
}

// Ranking dos anéis Arcanos e Celestiais na sua build: mesmo nível do seu anel e gemas
// no tier máximo da raridade (Suprema no Arcano, Prismática no Celestial), arranjadas pelo otimizador.
// Monta um anel na sua build: mesmo nível do seu anel atual e gemas no tier recomendado
// (Suprema no Arcano, Prismática no Celestial), arranjadas pelo otimizador.
export function anelSimulado(estado, look, alvo = "fc") {
  const a = D.catalogoAneis[look];
  const nivel = Number(estado.itens.ring?.itemLevel) || 300;
  const anel = { slot: "ring", kind: "ring", look: Number(look), name: a.nome, rarity: a.raridadeMin, itemLevel: nivel, modo: "estimado" };
  anel.base = statsEstimados(anel, estado.cls);
  anel.gems = refazerGemas([], anel);
  const ot = otimizarGemas({ ...estado, itens: { ...estado.itens, ring: anel } }, alvo, tierRecomendado(anel.rarity), 1);
  anel.gems = ot.gems.ring || anel.gems;
  return anel;
}

// Ranking dos anéis Arcanos e Celestiais na sua build.
export function rankingAneis(estado, alvo = "fc") {
  return Object.entries(D.catalogoAneis)
    .filter(([, a]) => a.raridadeMin >= 7)
    .map(([look, a]) => {
      const anel = anelSimulado(estado, look, alvo);
      const r = avaliar({ ...estado, itens: { ...estado.itens, ring: anel } });
      return { look: Number(look), nome: a.nome, rarity: a.raridadeMin, foco: a.foco, fc: r.fc, dps: r.dps, cura: r.cura, ...utilidadeAnel(Number(look), estado.cls) };
    });
}

// Melhores anéis por classe (escolha manual a partir do ranking e da utilidade).
export const ANEIS_RECOMENDADOS = {
  archer: {
    8: [[20, "Mais dano em farm: crítico máximo e explosão em área"], [23, "Raid e grupo: +30% de dano para todos a cada 10s"], [22, "Maior FC e mais sobrevivência"]],
    7: [[14, "Eco em todas as flechas, sem recarga"], [24, "Maior DPS entre os Arcanos (+40% no crítico)"], [15, "Segunda vida na Raid"]],
  },
  warrior: {
    8: [[22, "Maior FC e tanque com roubo de vida"], [23, "+30% de dano para o grupo"], [20, "Mais dano com crítico e explosão"]],
    7: [[14, "Repete a implosão da Singularidade"], [17, "Escudo enorme para o grupo com o HP do Guerreiro"], [15, "Volta para a linha de frente na Raid"]],
  },
  cleric: {
    8: [[23, "Buff de +30% de dano para o grupo, a maior utilidade"], [22, "Maior FC e maior cura por segundo"], [20, "Para Clérigo ofensivo"]],
    7: [[17, "Prioridade do suporte: tira o silêncio que trava a Luz Divina"], [15, "Mantém o curandeiro vivo na Raid"], [19, "Escudo pessoal e VEL"]],
  },
};
export { ORDEM_TIER };

// ---------- Evolução: alquimia e forja ----------
// Faixas de nível dos itens criados em cada nível da Alquimia (riftinfos, src/alquimia.mjs).
export const FAIXAS_ALQUIMIA = [[1, 25, 49], [2, 50, 79], [3, 80, 110], [4, 111, 150], [5, 151, 185], [6, 186, 249], [7, 250, 330]];
// Sequência de raridades na forja (Evento não entra) e chance base de sucesso (wiki do jogo).
const PROXIMA_RAR = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 6, 6: 7, 7: 8 };
const CHANCE_FORJA = { 4: 0.5, 6: 0.35, 7: 0.25, 8: 0.2 };
const PISO_FORJA = { 6: 100, 7: 130, 8: 140 };

// O resultado da forja sai entre 115% e 130% do nível médio das 4 peças usadas (com piso por raridade).
export function projecaoForja(nivelMedio, rarInicial = 3) {
  let min = nivelMedio, med = nivelMedio, max = nivelMedio, r = Number(rarInicial);
  const passos = [];
  while (PROXIMA_RAR[r] !== undefined) {
    const p = PROXIMA_RAR[r], piso = PISO_FORJA[p] || 0;
    min = Math.max(piso, Math.floor(min * 1.15));
    med = Math.max(piso, Math.floor(med * 1.225));
    max = Math.max(piso, Math.floor(max * 1.3));
    passos.push({ de: r, para: p, min, med, max, chance: CHANCE_FORJA[p] ?? null });
    r = p;
  }
  return passos;
}
