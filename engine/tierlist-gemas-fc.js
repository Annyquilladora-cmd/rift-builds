// Motor de cálculo do riftinfos (github.com/Nandosts/riftinfos, licença ISC), commit 403740f de 2026-12-17. Usado no Rift Builds sem alterações de fórmula.
import { agregarItens, calcularFc, calcularStatusSimulados } from "./combate.js";
import { catalogoGemas, dadosClasses } from "./dados.js";
import { criarGemaPreset, limitarTierGema } from "./simulador/estado.js";

const tipos = Object.keys(catalogoGemas);
const statsGemas = ["atk", "spd", "crit", "hp", "def"];

function combinacoes(gemas, vagas, inicio = 0) {
  if (!vagas) return [[]];
  return gemas.slice(inicio).flatMap((gema, indice) =>
    combinacoes(gemas, vagas - 1, inicio + indice).map((resto) => [gema, ...resto])
  );
}

function fatoresFc({ atk, aspd, crit, critDmg, maxHp, def }) {
  return [atk, aspd, 1 + (crit / 100) * (0.5 + critDmg), maxHp, 1 + def * 0.04];
}

export function otimizarGemasFc(classe, nivel, atributos, itens, tierMax, rolagem) {
  const vazios = itens.map((item) => ({ ...item, gems: [] }));
  const totais = agregarItens(vazios);
  const status = (arredondar = true) => calcularStatusSimulados(classe, nivel, atributos, null, { arredondar, totais });
  const statusBase = status(false);
  const base = fatoresFc(statusBase);
  function somar(opcao, sinal) {
    for (const stat of statsGemas) {
      totais.gemasFixas[stat] += sinal * opcao.gemasFixas[stat];
      totais.gemasPercent[stat] += sinal * opcao.gemasPercent[stat];
    }
  }
  const opcoes = itens.map((item) => {
    const tier = limitarTierGema(tierMax, item.rarity);
    const gemas = tipos.map((tipo) => criarGemaPreset(tipo, item.slot, tier, item.itemLevel, rolagem));
    return combinacoes(gemas, item.sockets).map((combinacao) => {
      const peca = { ...item, gems: combinacao, tiersEngastes: combinacao.map(() => tier) };
      const { gemasFixas, gemasPercent } = agregarItens([peca]);
      const opcao = { peca, gemasFixas, gemasPercent };
      somar(opcao, 1);
      opcao.ganhos = fatoresFc(status(false)).map((fator, j) => fator - base[j]);
      somar(opcao, -1);
      return opcao;
    });
  });

  let melhores = opcoes.map((grupo) => grupo[0]);
  melhores.forEach((opcao) => somar(opcao, 1));
  let melhorFc = calcularFc(classe, status());
  for (let rodada = 0; rodada < 3; rodada++) {
    for (const [indice, grupo] of opcoes.entries()) {
      somar(melhores[indice], -1);
      for (const opcao of grupo) {
        somar(opcao, 1);
        const valor = calcularFc(classe, status());
        somar(opcao, -1);
        if (valor <= melhorFc) continue;
        melhorFc = valor;
        melhores[indice] = opcao;
      }
      somar(melhores[indice], 1);
    }
  }
  melhores.forEach((opcao) => somar(opcao, -1));

  // Com crítico já no teto, os fatores são aditivos entre engastes, com folga para os arredondamentos do motor.
  const folga = [0.05, 0.005, 0.0003, 0.5, 0.002];
  const tetoBase = base.map((fator, i) => fator + folga[i]);
  const centro = tetoBase.map((fator, i) => melhores.reduce((soma, opcao) => soma + opcao.ganhos[i], fator));
  const logBase = centro.reduce((soma, fator, i) => soma + Math.log(fator) + (tetoBase[i] - fator) / fator, 0);
  const restantes = new Array(opcoes.length + 1).fill(0);
  for (let i = opcoes.length - 1; i >= 0; i--) {
    for (const opcao of opcoes[i]) {
      opcao.limite = opcao.ganhos.reduce((soma, ganho, j) => soma + ganho / centro[j], 0);
    }
    opcoes[i].sort((a, b) => b.limite - a.limite);
    restantes[i] = restantes[i + 1] + opcoes[i][0].limite;
  }

  const k = dadosClasses[classe].k;
  const noTetoCrit = statusBase.crit === 60;
  const atual = [];
  let logAlvo = 2 * Math.log((melhorFc - 0.5) / k) - 1e-10;
  function buscar(indice, limite) {
    if (indice === opcoes.length) {
      const valor = calcularFc(classe, status());
      if (valor > melhorFc) {
        melhorFc = valor;
        melhores = [...atual];
        logAlvo = 2 * Math.log((melhorFc - 0.5) / k) - 1e-10;
      }
      return;
    }
    for (const opcao of opcoes[indice]) {
      const proximo = limite + opcao.limite;
      if (noTetoCrit && logBase + proximo + restantes[indice + 1] < logAlvo) break;
      somar(opcao, 1);
      atual.push(opcao);
      buscar(indice + 1, proximo);
      atual.pop();
      somar(opcao, -1);
    }
  }
  buscar(0, 0);
  return melhores.map(({ peca }) => peca);
}