import * as K from "./calc.js";
import { exemplo } from "./exemplo.js";

{
const { D, E } = K;
const API = "https://z6ywq6r3ub.execute-api.us-east-1.amazonaws.com/api/profile/";
const CHAVE = "riftbuilds:v1";
const NOME_CLS = { archer: "Arqueiro", warrior: "Guerreiro", cleric: "Clérigo" };
const ABAS = ["build", "conjuntos", "aneis", "atributos", "evolucao"];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const int = (n) => Math.round(Number(n) || 0).toLocaleString("pt-BR");
const curto = (n) => {
  n = Number(n) || 0;
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(2).replace(".", ",") + " bi";
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1).replace(".", ",") + "M";
  return int(n);
};
const pct = (x, d = 1) => (x >= 0 ? "+" : "") + (x * 100).toFixed(d).replace(".", ",") + "%";
const corRar = (r) => D.coresRaridade[r] || "#c9c5d8";
const nomeRar = (r) => D.nomesRaridade[r] || "?";
const corGema = (t) => D.coresGemas[t] || "#888";
const nomeGema = (g) => {
  const n = D.catalogoGemas[g.type]?.nome || g.type;
  const m = g.type === "ruby" || g.type === "topaz";
  if (g.tier <= 1) return "Lasca de " + n;
  if (g.tier === 2) return n;
  return n + " " + ["", "", "", m ? "Lapidado" : "Lapidada", m ? "Perfeito" : "Perfeita", m ? "Supremo" : "Suprema", m ? "Prismático" : "Prismática"][g.tier];
};
function formatar(g) {
  const p = [];
  for (const [s, v, pc] of [[g.stat, g.value, g.pct], [g.stat2, g.value2, g.pct2]]) {
    if (!s || !v) continue;
    p.push(`+${pc ? (v / 10).toFixed(1).replace(".", ",") + "%" : v} ${D.rotulosStats[s] || s}`);
  }
  return p.join(" · ");
}
const delta = (novo, velho) => {
  if (!velho) return "";
  const d = novo / velho - 1;
  if (Math.abs(d) < 0.0005) return `<small class="mut">igual</small>`;
  return `<small class="${d > 0 ? "up" : "down"}">${pct(d)}</small>`;
};

let S = null;
const hist = [];
let flash = null;

/* ---------- estado ---------- */
function resumoDe(s) {
  const r = K.avaliar(s);
  return { fc: r.fc, dps: r.dps, cura: r.cura, status: r.status };
}
function novoDoPerfil(perfil, origem) {
  const s = K.importarPerfil(perfil);
  Object.assign(s, { alvo: "fc", origem, fatorCusto: 1, ouro: 100000000, bloq: [], pincel: { tipo: "emerald", tier: 6, roll: 100 } });
  s.ref = resumoDe(s);
  return s;
}
function buildEmBranco(cls) {
  const set = K.setsDaClasse(cls).filter((s) => !s.compartilhado)[0];
  const itens = {};
  for (const slot of ["weapon", "helmet", "armor"]) {
    const it = { slot, set: set.k, kind: K.kindDoSet(set.k, slot), name: K.nomeDoSet(set.k, slot), rarity: set.raridadePadrao, itemLevel: 300, modo: "estimado" };
    it.base = K.statsEstimados(it, cls);
    it.gems = Array(K.engastesDe(it)).fill(null);
    itens[slot] = it;
  }
  const anel = { slot: "ring", look: 23, rarity: 8, itemLevel: 300, modo: "estimado", set: null, kind: "" };
  anel.base = K.statsEstimados(anel, cls);
  anel.gems = Array(K.engastesDe(anel)).fill(null);
  itens.ring = anel;
  const s = { nick: "", cls, level: 500, atr: { str: 100, agi: 100, vit: 100, def: 100, luk: 100 }, itens, alvo: "fc", origem: "manual", fatorCusto: 1, ouro: 100000000, bloq: [], pincel: { tipo: "emerald", tier: 6, roll: 100 } };
  s.ref = resumoDe(s);
  return s;
}
function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch {} }
function mudar(fn) {
  hist.push(JSON.stringify(S));
  if (hist.length > 50) hist.shift();
  fn();
  salvar();
  render();
}
function desfazer() {
  const v = hist.pop();
  if (!v) return;
  S = JSON.parse(v);
  salvar();
  render();
}
const valor = (r) => (S.alvo === "dps" ? (S.cls === "cleric" ? r.cura : r.dps) : r.fc);
const nomeAlvo = () => (S.alvo === "dps" ? (S.cls === "cleric" ? "cura" : "DPS") : "FC");

/* ---------- cache das contas pesadas ---------- */
let cache = { chave: "", ava: null, sug: null, aneis: null };
function contas() {
  const chave = JSON.stringify([S.cls, S.level, S.atr, S.itens, S.alvo]);
  if (cache.chave !== chave) {
    cache = {
      chave,
      ava: { mesmo: K.otimizarGemas(S, S.alvo, "atual"), maximo: K.otimizarGemas(S, S.alvo, 6) },
      sug: K.sugestoes(S, S.alvo, 5),
      aneis: null,
    };
  }
  return cache;
}

/* ---------- desenho ---------- */
function abaAtual() {
  const h = location.hash.slice(1);
  return ABAS.includes(h) ? h : "build";
}
function render() {
  const aba = abaAtual();
  document.querySelectorAll("nav.abas a").forEach((a) => a.classList.toggle("on", a.dataset.aba === aba));
  const nav = document.querySelector("nav.abas"), on = nav.querySelector("a.on");
  if (on && (on.offsetLeft < nav.scrollLeft || on.offsetLeft + on.offsetWidth > nav.scrollLeft + nav.clientWidth)) nav.scrollLeft = on.offsetLeft - 8;
  ABAS.forEach((a) => $("v-" + a).classList.toggle("on", a === aba));
  const r = K.avaliar(S);
  renderResumo(r);
  if (aba === "build") { renderBoneco(); renderPincel(); renderSugs(); renderAva(r); renderRes(r); }
  if (aba === "conjuntos") renderSets(r);
  if (aba === "aneis") renderAneis(r);
  if (aba === "atributos") renderAtr();
  if (aba === "evolucao") renderEvo();
  if (!$("fundo").classList.contains("on")) return;
  renderJanela();
}

function renderResumo(r) {
  const ref = S.ref || {};
  const { ava } = contas();
  const prop = ava.mesmo.valor ? valor(r) / ava.mesmo.valor : 1;
  const [letra, frase] = K.nota(prop);
  $("resumo").innerHTML = `
    <div class="num"><span>FC estimada</span><b class="fc">${int(r.fc)}</b>${delta(r.fc, ref.fc)}</div>
    <div class="num"><span>DPS</span><b>${curto(r.dps)}</b>${delta(r.dps, ref.dps)}</div>
    ${S.cls === "cleric" ? `<div class="num"><span>Cura/s</span><b>${curto(r.cura)}</b>${delta(r.cura, ref.cura)}</div>` : ""}
    <div class="linha" title="${esc(frase)}"><div class="letra">${letra}</div><div class="num"><span>Nota das gemas</span><small>${esc(frase)}</small></div></div>
    <div class="linha acoes">
      <button class="btn mini ${S.alvo === "fc" ? "on" : ""}" data-act="alvo" data-alvo="fc" title="Calcular nota e sugestões pela FC">FC</button>
      <button class="btn mini ${S.alvo === "dps" ? "on" : ""}" data-act="alvo" data-alvo="dps" title="Calcular nota e sugestões pelo ${S.cls === "cleric" ? "cura" : "DPS"}">${S.cls === "cleric" ? "Cura" : "DPS"}</button>
      <button class="btn mini" data-act="desfazer" ${hist.length ? "" : "disabled"}>Desfazer</button>
      <button class="btn mini pri" data-act="otim" data-modo="atual" ${prop >= 0.9995 ? "disabled" : ""}>Otimizar gemas</button>
    </div>`;
}

function nomeItem(it) {
  if (!it) return "Vazio";
  if (it.slot === "ring") return D.catalogoAneis[it.look]?.nome || it.name || "Anel";
  if (it.set) return K.nomeDoSet(it.set, it.slot);
  return it.name || K.NOME_SLOT[it.slot];
}
/* ---------- arte oficial (engine/sprites.js) ---------- */
function visual(it) {
  if (!it) return null;
  let kind = it.kind || "";
  if (!kind && it.set && it.slot !== "ring") kind = K.kindDoSet(it.set, it.slot) || "";
  return { slot: it.slot, kind, look: it.look ?? 0, rarity: it.rarity ?? 0, tier: it.tier ?? 0,
    vKind: it.vKind || kind, vLook: it.vLook ?? it.look ?? 0, vTier: it.vTier ?? it.tier ?? 0 };
}
const cvItem = (it, px = 48) => `<canvas class="spr" width="${px}" height="${px}" data-item="${esc(JSON.stringify(visual(it)))}" data-esc="${px / 16}" aria-hidden="true"></canvas>`;
const cvGema = (tipo, tier, px = 32) => `<canvas class="spr" width="${px}" height="${px}" data-gema="${tipo}|${tier}" data-esc="${px / 16}" aria-hidden="true"></canvas>`;
function pintar() {
  const R = window.RiftSprites;
  if (!R) return;
  document.querySelectorAll("canvas[data-item]:not([data-ok])").forEach((cv) => {
    try { R.desenharIconeItem(cv, JSON.parse(cv.dataset.item), S.cls, Number(cv.dataset.esc)); } catch {}
    cv.dataset.ok = 1;
  });
  document.querySelectorAll("canvas[data-gema]:not([data-ok])").forEach((cv) => {
    const [t, tier] = cv.dataset.gema.split("|");
    try { R.desenharIconeGema(cv, t, Number(tier), Number(cv.dataset.esc)); } catch {}
    cv.dataset.ok = 1;
  });
  const palco = $("heroi");
  if (palco && !palco.dataset.ok) {
    const itens = K.SLOTS.map((sl) => visual(S.itens[sl])).filter(Boolean).map((v) => ({ ...v, kind: v.vKind || v.kind, look: v.vLook, tier: v.vTier }));
    if (S.cosmetico) itens.push({ slot: "cosmetic", kind: S.cosmetico });
    try { R.iniciarPalcoHeroi(palco, S.cls, itens, Number(palco.dataset.esc) || 5); } catch {}
    palco.dataset.ok = 1;
  }
}

function subItem(it) {
  const conj = it.set ? D.catalogoConjuntos[it.set]?.nome : it.slot === "ring" ? "Anel" : "Peça avulsa";
  return `${esc(conj)} · ${nomeRar(it.rarity)}${it.modo === "estimado" ? " · estimado" : ""}`;
}

function renderBoneco() {
  const pers = `<div class="linha" style="grid-column:1/-1;margin-bottom:2px">
     <select id="cls" aria-label="Classe">${Object.entries(NOME_CLS).map(([k, v]) => `<option value="${k}" ${S.cls === k ? "selected" : ""}>${v}</option>`).join("")}</select>
     ${S.origem === "manual"
       ? `<label class="linha mut" style="font-size:14px">Nível do personagem <input id="nivel" type="number" min="1" max="5000" value="${esc(S.level)}" style="width:100px"></label>`
       : `<small>${S.nick ? esc(S.nick) + " · " : ""}personagem nível <b>${esc(S.level)}</b> (do perfil)</small>`}
   </div>`;
  const r = K.avaliar(S);
  const heroi = `<div class="heroi">
     <canvas id="heroi" width="160" height="160" data-esc="5" aria-label="Personagem com o equipamento atual"></canvas>
     <b>${esc(S.nick || NOME_CLS[S.cls])}</b>
     <small>${NOME_CLS[S.cls]} · Nv ${esc(S.level)}</small>
     <span class="heroi-fc">FC ${curto(r.fc)}</span>
   </div>`;
  $("boneco").innerHTML = pers + heroi + K.SLOTS.map((slot) => {
    const it = S.itens[slot];
    if (!it) return `<div class="slot s-${slot}"><span class="lugar">${K.NOME_SLOT[slot]}</span><small>Vazio</small></div>`;
    const n = K.engastesDe(it);
    const gemas = Array.from({ length: n }, (_, k) => {
      const g = it.gems?.[k];
      const f = flash && flash.slot === slot && flash.k === k;
      return `<button class="gema ${g ? "" : "vazia"} ${f ? "flash" : ""}" style="--c:${g ? corGema(g.type) : "transparent"}" data-act="eng" data-slot="${slot}" data-k="${k}" title="${esc(g ? nomeGema(g) + ": " + formatar(g) : "Engaste vazio")}" aria-label="${esc(K.NOME_SLOT[slot] + ", engaste " + (k + 1) + ": " + (g ? nomeGema(g) : "vazio"))}">${g ? cvGema(g.type, g.tier, 32) + `<i>${g.tier}</i>` : "+"}</button>`;
    }).join("");
    return `<div class="slot s-${slot}">
      <div class="slot-cab"><span class="lugar">${K.NOME_SLOT[slot]}</span><label class="nv-peca">Nível <input id="nv_${slot}" type="number" min="1" max="2000" value="${esc(it.itemLevel)}" aria-label="Nível ${K.NOME_SLOT[slot].toLowerCase()}"></label></div>
      <div class="peca"><button class="icone" data-act="peca" data-slot="${slot}" style="--r:${corRar(it.rarity)}" title="Editar peça">${cvItem(it, 48)}</button>
       <div><button class="nome" data-act="peca" data-slot="${slot}" style="color:${corRar(it.rarity)}">${esc(nomeItem(it))}</button><br>
       <small>${subItem(it)}</small></div></div>
      ${n ? `<div class="gemas">${gemas}</div>
      <div class="slot-pe">
        <button class="btn mini" data-act="encher" data-slot="${slot}">Encher com o pincel</button>
        <button class="btn mini" data-act="limpar" data-slot="${slot}">Esvaziar</button>
      </div>` : `<small>Sem engastes</small>`}
    </div>`;
  }).join("");
  flash = null;
}

function renderPincel() {
  const p = S.pincel ||= { tipo: "emerald", tier: 6, roll: 100 };
  const tintas = [...K.TIPOS_GEMA, null].map((t) => {
    const on = p.tipo === t;
    if (!t) return `<button class="tinta ${on ? "on" : ""}" data-act="tinta" data-tipo="" aria-pressed="${on}"><span class="bola borracha"></span><b style="font-size:13px">Borracha</b><small>tira a gema</small></button>`;
    const spec = D.catalogoGemas[t].porSlot;
    const r = (s) => [spec[s].stat, spec[s].stat2].map((x) => D.rotulosStats[x]).join("+");
    return `<button class="tinta ${on ? "on" : ""}" data-act="tinta" data-tipo="${t}" aria-pressed="${on}">${cvGema(t, p.tier, 32)}<b style="font-size:13px">${esc(D.catalogoGemas[t].nome)}</b><small>${r("helmet")}</small></button>`;
  }).join("");
  const tiers = [1, 2, 3, 4, 5, 6].map((t) => `<button class="btn ${p.tier === t ? "on" : ""}" data-act="tierP" data-t="${t}" title="${["", "Lasca", "Comum", "Lapidada", "Perfeita", "Suprema", "Prismática (prefira no Celestial; cabe em Imortal ou acima)"][t]}">T${t}</button>`).join("");
  let efeito = "Clique num engaste para tirar a gema.";
  if (p.tipo) {
    const nv = Math.round(K.SLOTS.map((s) => S.itens[s]?.itemLevel || 0).reduce((a, b) => a + b, 0) / 4) || 300;
    const g = (slot) => formatar(K.criarGema(p.tipo, slot, p.tier, nv, p.roll / 100));
    efeito = `<b>${esc(nomeGema({ type: p.tipo, tier: p.tier }))}</b> (nível de item ${nv}): arma ${g("weapon")} · elmo e armadura ${g("helmet")} · anel ${g("ring")}`;
  }
  $("pincel").innerHTML = `<h2>Pincel de gemas</h2>
    <p class="dica-topo">Escolha a gema e o tier, depois clique nos engastes.</p>
    <div class="paleta">${tintas}</div>
    <div class="tiers" role="group" aria-label="Tier">${tiers}</div>
    <div class="roll"><label for="roll">Rolagem</label><input type="range" id="roll" min="85" max="115" value="${p.roll}"><b id="rollTxt">${p.roll}%</b></div>
    <p class="efeito">${efeito}</p>
    <div class="linha" style="margin-top:8px"><button class="btn mini" data-act="encherTudo" ${p.tipo ? "" : "disabled"}>Encher todas as peças</button></div>`;
}

function rotuloSug(x) {
  const de = x.de ? `<span class="ponto" style="--c:${corGema(x.de.type)}"></span>${esc(nomeGema(x.de))}` : "vazio";
  return `<span><b>${K.NOME_SLOT[x.slot]} #${x.k + 1}</b>: ${de} → <span class="ponto" style="--c:${corGema(x.para.type)}"></span>${esc(nomeGema(x.para))}</span>`;
}
function renderSugs() {
  const { sug, ava } = contas();
  const linhas = (lista, tipo) => lista.map((x, i) => `<div class="sug">${rotuloSug(x)}<b class="up">${pct(x.ganho, 1)}</b><button class="btn mini" data-act="aplicaSug" data-tipo="${tipo}" data-i="${i}">Aplicar</button></div>`).join("");
  $("sugIntro").textContent = `Trocando uma gema por vez. Os ganhos são em ${nomeAlvo()} e não somam exatamente entre si.`;
  const r = K.avaliar(S);
  const ganhoTudo = ava.mesmo.valor / valor(r) - 1;
  $("sugs").innerHTML =
    (sug.trocas.length ? `<h3>Trocar o tipo da gema (mesmo tier)</h3>${linhas(sug.trocas, "trocas")}` : `<p class="mut">Nenhuma troca de uma gema só melhora a build. As gemas estão no melhor tipo para cada engaste.</p>`) +
    (sug.upgrades.length ? `<h3 style="margin-top:8px">Subir o tier</h3>${linhas(sug.upgrades, "upgrades")}` : "") +
    (ganhoTudo > 0.0005 ? `<div class="linha" style="margin-top:6px"><button class="btn pri" data-act="otim" data-modo="atual">Aplicar o melhor arranjo de uma vez (${pct(ganhoTudo)})</button></div>` : "");
}

function renderAva(r) {
  const { ava } = contas();
  const v = valor(r);
  const prop = ava.mesmo.valor ? v / ava.mesmo.valor : 1;
  const [letra, frase] = K.nota(prop);
  const fmtV = (x) => (S.alvo === "fc" ? int(x) : curto(x));
  $("ava").innerHTML = `
    <div class="linha"><div class="letra">${letra}</div><div style="flex:1"><b>${esc(frase)}</b><br><small>Suas gemas rendem ${(prop * 100).toFixed(1).replace(".", ",")}% do melhor arranjo com os mesmos tiers.</small></div></div>
    <div class="stats" style="margin-top:10px">
      <div class="stat"><span>Reorganizando as gemas</span><b>${fmtV(ava.mesmo.valor)}</b>${delta(ava.mesmo.valor, v)}</div>
      <div class="stat"><span>Com o tier recomendado (T6 no Celestial, T5 no Arcano)</span><b>${fmtV(ava.maximo.valor)}</b>${delta(ava.maximo.valor, v)}</div>
    </div>
    <div class="linha" style="margin-top:10px"><button class="btn mini" data-act="otim" data-modo="6">Simular tier recomendado</button></div>
    <ul class="alertas">${K.alertas(S, r).map(([t, txt]) => `<li class="${t}">${esc(txt)}</li>`).join("")}</ul>`;
}

function renderRes(r) {
  const ref = S.ref?.status || {};
  const st = r.status;
  const cap = K.C.obterCapAspd(S.cls);
  const linhas = [
    ["Ataque", int(st.atk), st.atk, ref.atk],
    ["Vida", int(st.maxHp), st.maxHp, ref.maxHp],
    ["Defesa", int(st.def), st.def, ref.def],
    ["Velocidade", st.aspd.toFixed(2).replace(".", ",") + "/s", st.aspd, ref.aspd, `teto ${String(cap).replace(".", ",")}/s`],
    ["Crítico", st.crit.toFixed(1).replace(".", ",") + "%", st.crit, ref.crit, "teto 60%"],
    ["Dano crítico", "+" + int(st.critDmg * 100) + "%", 1.75 + st.critDmg, ref.critDmg !== undefined ? 1.75 + ref.critDmg : 0],
  ];
  const cont = r.totais.contagemConjuntos || {};
  const bonus = Object.entries(cont).filter(([, n]) => n >= 2).map(([k, n]) => {
    const s = D.catalogoConjuntos[k];
    return `<p><b style="color:${corRar(s.raridadePadrao)}">${esc(s.nome)} ${n}/3</b>: 2 peças ${esc(E.formatarBonusConjuntoCurto(s.b2))}${n >= 3 ? " · 3 peças " + esc(E.formatarBonusConjuntoCurto(s.b3)) : ""}</p>`;
  }).join("") || `<p class="mut">Nenhum bônus de conjunto ativo.</p>`;
  const anel = S.itens.ring ? D.catalogoAneis[S.itens.ring.look] : null;
  $("res").innerHTML = `<div class="stats">${linhas.map(([l, txt, v, vr, nota]) => `<div class="stat"><span>${l}</span><b>${txt}</b> ${delta(v, vr)}${nota ? `<small class="mut">${nota}</small>` : ""}</div>`).join("")}</div>
    <div class="bonus">${bonus}${anel && (S.itens.ring.rarity ?? 0) >= 6 ? `<p><b style="color:${corRar(S.itens.ring.rarity)}">${esc(anel.nome)}</b>: ${esc(anel.efeito)}</p>` : ""}</div>
    <p class="mut" style="font-size:13px;margin-top:10px">As porcentagens comparam com a build ${S.origem === "manual" ? "inicial" : "importada"}.</p>
    <div class="linha" style="margin-top:6px"><button class="btn mini" data-act="marcar">Usar a build atual como comparação</button></div>`;
}

function renderSets(r) {
  const pecas = ["weapon", "helmet", "armor"].filter((s) => S.itens[s]);
  if (pecas.length < 3) { $("sets").innerHTML = `<p class="mut">Monte arma, elmo e armadura para comparar os conjuntos.</p>`; return; }
  const atualV = valor(r);
  const lista = K.rankingConjuntos(S).map((x) => ({ ...x, v: S.alvo === "dps" ? (S.cls === "cleric" ? x.cura : x.dps) : x.fc })).sort((a, b) => b.v - a.v);
  const max = lista[0]?.v || 1;
  const usados = ["weapon", "helmet", "armor"].map((s) => S.itens[s].set);
  $("sets").innerHTML = lista.map((x) => {
    const s = x.set;
    const tem = usados.filter((u) => u === s.k).length;
    return `<div class="set ${tem === 3 ? "atual" : ""}">
      <div><span class="trio">${["weapon", "helmet", "armor"].map((sl) => cvItem({ slot: sl, set: s.k, kind: K.kindDoSet(s.k, sl), rarity: s.raridadePadrao }, 32)).join("")}</span>
       <b style="color:${corRar(s.raridadePadrao)}">${esc(s.nome)}</b><br><small>${nomeRar(s.raridadePadrao)}${tem ? ` · você usa ${tem}/3` : ""}</small><br>
       <small>2 peças: ${esc(E.formatarBonusConjuntoCurto(s.b2))} · 3 peças: ${esc(E.formatarBonusConjuntoCurto(s.b3))}</small></div>
      <div class="barras"><div class="barra"><i style="width:${Math.max(2, (x.v / max) * 100).toFixed(1)}%"></i></div>
       <div class="nums"><b>${nomeAlvo()} ${curto(x.v)}</b>${delta(x.v, atualV)}</div></div>
      <button class="btn" data-act="usarSet" data-set="${s.k}" ${tem === 3 ? "disabled" : ""}>${tem === 3 ? "Equipado" : "Simular"}</button>
    </div>`;
  }).join("");
}

const tierCls = (t) => (t === "S+" ? "Sp" : t);
function renderAneis(r) {
  const c = contas();
  c.aneis ??= K.rankingAneis(S, S.alvo);
  const lista = c.aneis.map((x) => ({ ...x, v: S.alvo === "dps" ? (S.cls === "cleric" ? x.cura : x.dps) : x.fc }));
  const porLook = Object.fromEntries(lista.map((x) => [x.look, x]));
  const atualV = valor(r), lookAtual = S.itens.ring?.look;
  const tierRec = (rar) => (rar >= 8 ? "Prismática (T6)" : "Suprema (T5)");
  const botao = (look) => {
    if (look !== lookAtual || S.itens.ring?.rarity !== porLook[look]?.rarity) return `<button class="btn" data-act="usarAnel" data-look="${look}">Simular</button>`;
    return porLook[look].v > atualV * 1.005
      ? `<button class="btn" data-act="usarAnel" data-look="${look}" title="Mantém o anel e troca as gemas pelo arranjo do ranking">Aplicar gemas</button>`
      : `<button class="btn" disabled>Equipado</button>`;
  };
  $("anCls").textContent = NOME_CLS[S.cls];
  const recs = K.ANEIS_RECOMENDADOS[S.cls] || {};
  $("anRec").innerHTML = [8, 7].map((rar) => `<div>
      <h3 style="color:${corRar(rar)}">${nomeRar(rar)} <small class="mut">· gemas ${tierRec(rar)}</small></h3>
      ${(recs[rar] || []).map(([look, porque], i) => {
        const x = porLook[look];
        return `<div class="rec ${look === lookAtual ? "atual" : ""}">
          <div class="peca">${cvItem({ slot: "ring", look, rarity: x.rarity }, 40)}<div><b>${i + 1}. ${esc(x.nome)}</b> <span class="tier ${tierCls(x.tier)}">${x.tier}</span><br><small>${esc(porque)}</small><br>
           <small class="mut">${nomeAlvo()} ${curto(x.v)} ${delta(x.v, atualV)}</small></div></div>
          ${botao(look)}</div>`;
      }).join("")}</div>`).join("");
  $("anIntro").innerHTML = `Cada anel no nível do seu anel atual (${esc(S.itens.ring?.itemLevel ?? 300)}), com gemas no tier recomendado e arranjadas pelo otimizador. Ordenado por ${nomeAlvo()}.`;
  const max = Math.max(...lista.map((x) => x.v), 1);
  $("anRank").innerHTML = [8, 7].map((rar) => `<h3 style="color:${corRar(rar)};font-size:15px;margin:12px 0 6px">${nomeRar(rar)}</h3><div class="sets">${
    lista.filter((x) => x.rarity === rar).sort((a, b) => b.v - a.v).map((x) => `<div class="set ${x.look === lookAtual ? "atual" : ""}">
      <div class="peca">${cvItem({ slot: "ring", look: x.look, rarity: x.rarity }, 32)}<div><b>${esc(x.nome)}</b> <span class="tier ${tierCls(x.tier)}">${x.tier}</span><br><small>${esc(x.motivo || x.foco)}</small></div></div>
      <div class="barras"><div class="barra"><i style="width:${Math.max(2, (x.v / max) * 100).toFixed(1)}%"></i></div>
       <div class="nums"><b>${nomeAlvo()} ${curto(x.v)}</b>${delta(x.v, atualV)}</div></div>
      ${botao(x.look)}</div>`).join("")}</div>`).join("");
}

function renderEvo() {
  S.forja ??= { nv: 290, rar: 3 };
  const F = K.FAIXAS_ALQUIMIA;
  $("tabAlq").innerHTML = `<thead><tr><th>Alquimia</th>${F.map(([n]) => `<th class="${n === 7 ? "up" : ""}">Nv ${n}</th>`).join("")}</tr></thead>
    <tbody><tr><td>Itens saem no nível</td>${F.map(([n, lo, hi]) => `<td class="${n === 7 ? "up" : ""}">${n === 7 ? "<b>" : ""}${lo}–${hi}${n === 7 ? "</b>" : ""}</td>`).join("")}</tr></tbody>`;
  if (document.activeElement?.id !== "fjNv") $("fjNv").value = S.forja.nv;
  $("fjRar").innerHTML = [0, 1, 2, 3, 4, 6, 7].map((r) => `<option value="${r}" ${S.forja.rar === r ? "selected" : ""}>${nomeRar(r)}</option>`).join("");
  const passos = K.projecaoForja(Number(S.forja.nv) || 1, S.forja.rar);
  $("tabForja").innerHTML = `<thead><tr><th>Forja</th><th>Chance base</th><th>Azar</th><th>Médio</th><th>Sorte</th></tr></thead><tbody>${passos.map((p) => `
    <tr class="${p.para === 8 ? "melhor" : ""}"><td><span style="color:${corRar(p.de)}">${nomeRar(p.de)}</span> → <b style="color:${corRar(p.para)}">${nomeRar(p.para)}</b></td>
     <td>${p.chance ? Math.round(p.chance * 100) + "%" : "—"}</td><td>${int(p.min)}</td><td><b>${int(p.med)}</b></td><td class="up">${int(p.max)}</td></tr>`).join("")}</tbody>`;
}

function renderAtr() {
  const ganhos = K.ganhosAtributos(S, 1);
  const chaveG = S.alvo === "dps" ? (S.cls === "cleric" ? "cura" : "dps") : "fc";
  const melhor = ganhos.reduce((m, g) => (g[chaveG] / g.custo > m[chaveG] / m.custo ? g : m), ganhos[0]);
  $("atrIntro").innerHTML = `O que mais rende por ouro agora é <b class="up">${K.NOME_ATR[melhor.a]}</b>. Edite os níveis se mudaram no jogo.`;
  $("tabAtr").innerHTML = `<thead><tr><th>Atributo</th><th>Nível</th><th>Custo do próximo</th><th>+FC</th><th>${S.cls === "cleric" ? "+Cura" : "+DPS"}</th><th>Por 1M de ouro</th></tr></thead><tbody>${ganhos.map((g) => `
    <tr class="${g === melhor ? "melhor" : ""}">
      <td>${K.NOME_ATR[g.a]}<br><small>${K.DESC_ATR[g.a]}</small></td>
      <td><input id="atr_${g.a}" type="number" min="0" max="5000" value="${esc(S.atr[g.a])}" aria-label="Nível de ${K.NOME_ATR[g.a]}"></td>
      <td>${int(g.custo)}</td>
      <td>${pct(g.fc, 3)}</td>
      <td>${pct(S.cls === "cleric" ? g.cura : g.dps, 3)}</td>
      <td>${pct((g[chaveG] / g.custo) * 1e6, 3)}</td>
    </tr>`).join("")}</tbody>`;
  const p = S.planoRes;
  $("plano").innerHTML = `<h2>Onde gastar meu ouro</h2>
    <p class="dica-topo">Compra um nível por vez no atributo que mais rende por ouro, até acabar o ouro.</p>
    <div class="campos">
      <label>Ouro disponível<input id="ouro" type="number" min="0" step="1000000" value="${esc(S.ouro)}"></label>
      <label>Custo real do próximo nível de Força (opcional, calibra a conta)<input id="calib" type="number" min="0" placeholder="${int(K.custoNivel(S.atr.str))}" value="${S.calib ? esc(S.calib) : ""}"></label>
    </div>
    <p class="mut" style="font-size:13px;margin:10px 0 4px">Atributos que podem receber ouro:</p>
    <div class="linha">${K.ATRIBUTOS.map((a) => `<label class="chk"><input type="checkbox" id="usa_${a}" ${S.bloq?.includes(a) ? "" : "checked"}>${K.NOME_ATR[a]}</label>`).join("")}</div>
    <div class="linha" style="margin-top:12px"><button class="btn pri" data-act="plano">Calcular</button>${p ? `<button class="btn" data-act="aplicarPlano">Aplicar nos atributos</button>` : ""}</div>
    ${p ? `<p style="margin-top:12px"><b>Gasta ${int(p.gasto)} de ouro e aumenta ${nomeAlvo() === "FC" ? "a FC" : nomeAlvo() === "cura" ? "a cura" : "o DPS"} em <span class="up">${pct(p.ganho, 1)}</span>.</b></p>
      <div class="stats" style="margin-top:8px">${K.ATRIBUTOS.map((a) => `<div class="stat"><span>${K.NOME_ATR[a]}</span><b>${p.atr[a]}</b><small class="${p.comprados[a] ? "up" : "mut"}">+${p.comprados[a]} níveis</small></div>`).join("")}</div>` : ""}
    <p class="mut" style="font-size:13px;margin-top:10px">Custo estimado: 159,61 × 1,07^nível${S.fatorCusto && S.fatorCusto !== 1 ? ` × ${S.fatorCusto.toFixed(3).replace(".", ",")} (calibrado)` : ""}. A Sorte pode ter limite de nível no jogo.</p>`;
}

/* ---------- janela da peça ---------- */
let janelaSlot = null;
function abrirJanela(slot) { janelaSlot = slot; $("fundo").classList.add("on"); renderJanela(); $("janela").querySelector("select,input,button")?.focus(); }
function fecharJanela() { $("fundo").classList.remove("on"); janelaSlot = null; }
function renderJanela() {
  const it = S.itens[janelaSlot];
  if (!it) return fecharJanela();
  const slot = it.slot;
  let escolha;
  if (slot === "ring") {
    escolha = `<label>Anel<select id="pAnel">${K.aneis().map((a) => `<option value="${a.look}" ${Number(it.look) === a.look ? "selected" : ""}>${esc(a.nome)} (${nomeRar(a.raridadeMin)}+)</option>`).join("")}</select></label>`;
  } else {
    const sets = K.setsDaClasse(S.cls);
    escolha = `<label>Conjunto<select id="pSet">${it.set && sets.some((s) => s.k === it.set) ? "" : `<option value="">${esc(nomeItem(it))} (atual)</option>`}${sets.map((s) => `<option value="${s.k}" ${it.set === s.k ? "selected" : ""}>${esc(s.nome)} · ${nomeRar(s.raridadePadrao)}</option>`).join("")}</select></label>`;
  }
  const minR = slot === "ring" ? (D.catalogoAneis[it.look]?.raridadeMin ?? 3) : 3;
  const b = it.base || {};
  const arma = slot === "weapon" && it.kind ? D.catalogoArmas[it.kind] : null;
  const efeito = slot === "ring" ? D.catalogoAneis[it.look]?.efeito : arma?.efeito?.texto || arma?.notaSkill;
  $("janela").innerHTML = `
    <div class="janela-cab"><h2 id="jTit" style="color:${corRar(it.rarity)}">${K.NOME_SLOT[slot]}: ${esc(nomeItem(it))}</h2><button class="btn mini" data-act="fechar">Fechar</button></div>
    <small>${it.modo === "real" ? "Atributos reais, vindos do jogo." : it.modo === "manual" ? "Atributos digitados por você." : "Atributos estimados pela curva do riftinfos para esse nível e raridade."}</small>
    <div class="campos">${escolha}
      <label>Raridade<select id="pRar">${[3, 4, 5, 6, 7, 8].filter((r) => r >= minR).map((r) => `<option value="${r}" ${it.rarity === r ? "selected" : ""}>${nomeRar(r)} (${K.ENGASTES[r]} engastes)</option>`).join("")}</select></label>
      <label>Nível do item<input id="pNv" type="number" min="1" max="2000" value="${esc(it.itemLevel)}"></label>
    </div>
    <h3>Atributos base da peça</h3>
    <div class="campos">${["atk", "def", "hp", "crit", "spd"].map((k) => `<label>${D.rotulosStats[k]}<input id="pS_${k}" type="number" value="${esc(b[k])}"></label>`).join("")}</div>
    <div class="linha"><button class="btn mini" data-act="reestimar">Recalcular pela curva</button></div>
    ${efeito ? `<p class="mut" style="font-size:14px"><b>Efeito:</b> ${esc(efeito)}</p>` : ""}
    <p class="mut" style="font-size:13px">As mudanças valem na hora. As gemas acompanham o novo nível e o tier máximo da raridade.</p>`;
}
$("fundo").addEventListener("click", (e) => { if (e.target === $("fundo")) fecharJanela(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("fundo").classList.contains("on")) fecharJanela(); });

/* ---------- eventos ---------- */
function aplicarPincel(it, k) {
  const p = S.pincel;
  const n = K.engastesDe(it);
  it.gems = Array.from({ length: n }, (_, i) => it.gems?.[i] || null);
  it.gems[k] = p.tipo ? K.criarGema(p.tipo, it.slot, Math.min(p.tier, K.tierMax(it.rarity)), it.itemLevel, p.roll / 100) : null;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const act = b.dataset.act;
  const it = S.itens[b.dataset.slot] || S.itens[janelaSlot];
  if (act === "eng") { const k = Number(b.dataset.k); flash = { slot: b.dataset.slot, k }; mudar(() => aplicarPincel(S.itens[b.dataset.slot], k)); }
  else if (act === "encher") mudar(() => { for (let k = 0; k < K.engastesDe(it); k++) aplicarPincel(it, k); });
  else if (act === "encherTudo") mudar(() => { for (const s of K.SLOTS) { const x = S.itens[s]; if (x) for (let k = 0; k < K.engastesDe(x); k++) aplicarPincel(x, k); } });
  else if (act === "limpar") mudar(() => { it.gems = (it.gems || []).map(() => null); });
  else if (act === "tinta") { S.pincel.tipo = b.dataset.tipo || null; salvar(); renderPincel(); }
  else if (act === "tierP") { S.pincel.tier = Number(b.dataset.t); salvar(); renderPincel(); }
  else if (act === "peca") abrirJanela(b.dataset.slot);
  else if (act === "fechar") fecharJanela();
  else if (act === "desfazer") desfazer();
  else if (act === "alvo") mudar(() => { S.alvo = b.dataset.alvo; S.planoRes = null; });
  else if (act === "otim") { const modo = b.dataset.modo === "atual" ? "atual" : 6; mudar(() => { const o = K.otimizarGemas(S, S.alvo, modo); for (const [slot, gems] of Object.entries(o.gems)) S.itens[slot].gems = gems; }); }
  else if (act === "aplicaSug") { const x = contas().sug[b.dataset.tipo][Number(b.dataset.i)]; flash = { slot: x.slot, k: x.k }; mudar(() => { const alvo = S.itens[x.slot]; alvo.gems = Array.from({ length: K.engastesDe(alvo) }, (_, i) => alvo.gems?.[i] || null); alvo.gems[x.k] = x.para; }); }
  else if (act === "usarSet") mudar(() => { for (const slot of ["weapon", "helmet", "armor"]) S.itens[slot] = K.trocarConjunto(S.itens[slot], b.dataset.set, S.cls); });
  else if (act === "usarAnel") mudar(() => { S.itens.ring = K.anelSimulado(S, Number(b.dataset.look), S.alvo); });
  else if (act === "marcar") mudar(() => { S.ref = resumoDe(S); });
  else if (act === "reestimar") mudar(() => { it.base = K.statsEstimados(it, S.cls); it.modo = "estimado"; });
  else if (act === "plano") { lerPlano(); S.planoRes = K.planoDeOuro(S, Number(S.ouro) || 0, S.alvo, S.bloq); salvar(); renderAtr(); }
  else if (act === "aplicarPlano") mudar(() => { S.atr = { ...S.planoRes.atr }; S.planoRes = null; });
});
function lerPlano() {
  S.ouro = Number($("ouro").value) || 0;
  const c = Number($("calib").value) || 0;
  S.calib = c || null;
  S.fatorCusto = c ? c / K.custoNivel(Number(S.atr.str) || 0) : 1;
  S.bloq = K.ATRIBUTOS.filter((a) => !$("usa_" + a).checked);
}
document.addEventListener("input", (e) => {
  if (e.target.id === "roll") { S.pincel.roll = Number(e.target.value); $("rollTxt").textContent = S.pincel.roll + "%"; }
});
function reestimar(it) {
  it.base = K.statsEstimados(it, S.cls);
  it.modo = "estimado";
  it.gems = K.refazerGemas(it.gems, it);
}
// Muda o nível da peça. Peça com atributos reais ou digitados escala na mesma proporção
// (ATK, DEF, HP e CRÍT crescem por nível; VEL não muda); peça estimada usa a curva.
function mudarNivelPeca(it, nivel) {
  const novo = Math.max(1, Math.min(2000, Math.round(Number(nivel) || 1)));
  const velho = Number(it.itemLevel) || novo;
  if (novo === velho) return;
  if (it.modo === "estimado" || !it.base) {
    it.itemLevel = novo;
    reestimar(it);
    return;
  }
  const f = novo / velho;
  it.base = { ...it.base, atk: Math.round(it.base.atk * f), def: Math.round(it.base.def * f), hp: Math.round(it.base.hp * f), crit: Math.round(it.base.crit * f) };
  it.itemLevel = novo;
  it.gems = K.refazerGemas(it.gems, it);
}
document.addEventListener("change", (e) => {
  const t = e.target, id = t.id;
  if (id === "roll") { salvar(); renderPincel(); return; }
  if (id === "cls") return mudar(() => { S.cls = t.value; });
  if (id === "nivel") return mudar(() => { S.level = Math.max(1, Number(t.value) || 1); });
  if (id === "fjNv" || id === "fjRar") { S.forja = { nv: Math.max(1, Number($("fjNv").value) || 1), rar: Number($("fjRar").value) }; salvar(); renderEvo(); return; }
  if (id.startsWith("nv_")) return mudar(() => mudarNivelPeca(S.itens[id.slice(3)], t.value));
  if (id.startsWith("atr_")) return mudar(() => { S.atr[id.slice(4)] = Math.max(0, Number(t.value) || 0); S.planoRes = null; });
  if (id === "ouro" || id === "calib" || id.startsWith("usa_")) { lerPlano(); S.planoRes = null; salvar(); renderAtr(); return; }
  const it = S.itens[janelaSlot];
  if (!it) return;
  if (id === "pSet" && t.value) return mudar(() => { S.itens[janelaSlot] = K.trocarConjunto(it, t.value, S.cls); });
  if (id === "pAnel") return mudar(() => { it.look = Number(t.value); it.rarity = Math.max(it.rarity, D.catalogoAneis[it.look]?.raridadeMin ?? 3); it.name = D.catalogoAneis[it.look]?.nome; reestimar(it); });
  if (id === "pRar") return mudar(() => { it.rarity = Number(t.value); reestimar(it); });
  if (id === "pNv") return mudar(() => mudarNivelPeca(it, t.value));
  if (id.startsWith("pS_")) return mudar(() => { it.base = { ...it.base, [id.slice(3)]: Number(t.value) || 0 }; it.modo = "manual"; });
});
// Desenha a arte sempre que algum pedaço da página é redesenhado.
let pintando = 0;
new MutationObserver(() => { if (!pintando) pintando = requestAnimationFrame(() => { pintando = 0; pintar(); }); })
  .observe(document.body, { childList: true, subtree: true });
addEventListener("hashchange", () => { render(); scrollTo({ top: 0 }); });

/* ---------- importação ---------- */
const urlPerfil = (nick, cls) => API + encodeURIComponent(nick.trim()) + "?cls=" + cls;
function atualizarLink() {
  const u = urlPerfil($("nick").value || "seunick", $("clsImp").value);
  $("linkApi").href = u;
  $("linkApi").textContent = u;
}
function aviso(txt, erro = false) { $("msgImp").className = "msg" + (erro ? " erro" : ""); $("msgImp").textContent = txt; }
function carregarPerfil(perfil) {
  if (!perfil || !Array.isArray(perfil.equipped)) throw new Error("Esse texto não parece um perfil do RiftStream.");
  hist.push(JSON.stringify(S));
  const pincel = S?.pincel;
  S = novoDoPerfil(perfil, "importado");
  if (pincel) S.pincel = pincel;
  salvar();
  render();
  aviso(`${perfil.displayName || perfil.login}: ${NOME_CLS[S.cls]} nível ${S.level} importado. FC no jogo ${int(perfil.power)}, calculada ${int(S.ref.fc)}.`);
}
$("nick").addEventListener("input", atualizarLink);
$("clsImp").addEventListener("change", atualizarLink);
$("fImp").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nick = $("nick").value.trim();
  if (!nick) return aviso("Digite o nick.", true);
  atualizarLink();
  $("bImp").disabled = true;
  aviso("Buscando perfil…");
  try {
    const resp = await fetch(urlPerfil(nick, $("clsImp").value));
    if (!resp.ok) throw new Error(resp.status === 404 ? "Perfil não encontrado. Confira o nick e a classe." : "A API respondeu com erro " + resp.status + ".");
    carregarPerfil(await resp.json());
  } catch (err) {
    if (err instanceof TypeError) { aviso("Esta página não conseguiu acessar a API do jogo (no Claude as chamadas externas são bloqueadas). Use o link abaixo e cole o perfil.", true); $("cola").open = true; }
    else aviso(err.message, true);
  } finally { $("bImp").disabled = false; }
});
$("bCola").addEventListener("click", () => {
  try { carregarPerfil(JSON.parse($("jsonPerfil").value)); $("jsonPerfil").value = ""; $("cola").open = false; }
  catch (err) { aviso(err instanceof SyntaxError ? "Não consegui ler o texto colado. Copie a página inteira do link." : err.message, true); }
});
$("bBranco").addEventListener("click", () => {
  hist.push(JSON.stringify(S));
  const pincel = S?.pincel;
  S = buildEmBranco($("clsImp").value);
  if (pincel) S.pincel = pincel;
  salvar();
  location.hash = "#build";
  render();
  $("cola").open = false;
  aviso(`Build em branco de ${NOME_CLS[S.cls]} criada. Clique no nome de cada peça para escolher conjunto, nível e raridade.`);
});

/* ---------- início ---------- */
function iniciar(dados) {
  let salvo = dados?.S || null;
  if (!salvo) { try { salvo = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch {} }
  S = salvo && salvo.itens ? salvo : novoDoPerfil(exemplo, "exemplo");
  S.pincel ||= { tipo: "emerald", tier: 6, roll: 100 };
  if (S.origem === "exemplo") { aviso(`Exemplo carregado: perfil público de ${exemplo.displayName} (25/12/2026). Importe o seu pelo nick.`); $("nick").value = exemplo.displayName; }
  atualizarLink();
  render();
}
window.claude?.hot?.snapshot?.(() => ({ S }));
if (window.claude?.hot?.ready) window.claude.hot.ready(iniciar); else iniciar(window.claude?.hot?.data ?? {});
}
