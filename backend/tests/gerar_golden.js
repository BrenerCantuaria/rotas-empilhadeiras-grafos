// Gera backend/tests/golden.json a partir do protótipo JS (a referência).
// O Python deve reproduzir exatamente esses resultados (teste de conformidade).
//   node backend/tests/gerar_golden.js
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..', '..');
const { LAYOUT } = require(path.join(raiz, 'dados/layout.js'));
const { criarAleatorio, criarCatalogo, gerarTarefas } = require(path.join(raiz, 'dados/materiais.js'));
const { menorCaminho, construirGrafo } = require(path.join(raiz, 'algoritmo/grafo.js'));
const { Simulador } = require(path.join(raiz, 'simulacao/simulador.js'));

const golden = { prng: [], catalogo: null, tarefas: [], rotas: [], simulacoes: [] };

for (const semente of [1, 7, 12345]) {
  const r = criarAleatorio(semente);
  golden.prng.push({ semente, valores: Array.from({ length: 8 }, () => r()) });
}

const catalogo = criarCatalogo(LAYOUT);
golden.catalogo = catalogo;

for (const [semente, quantidade, janela] of [[1, 24, 60], [5, 60, 60], [9, 40, 600]]) {
  const t = gerarTarefas(catalogo, LAYOUT, { semente, quantidade, janela });
  golden.tarefas.push({ semente, quantidade, janela, tarefas: t.map((x) => ({ id: x.id, criacao: x.criacao, codigo: x.material.codigo })) });
}

const grafo = construirGrafo(LAYOUT);
for (const destino of ['R1_8', 'R2_3', 'R3_1', 'R4_5']) {
  const m = menorCaminho(grafo, 'REC', destino);
  golden.rotas.push({ destino, caminho: m.caminho, tempo: m.tempo, distancia: m.distancia });
}

const CASOS = [
  ['chegada', {}],
  ['algoritmo', {}],
  ['algoritmo', { w1: 0.9, w2: 0.1, w3: 0.5, precedencia: false }],
  ['algoritmo', { w1: 0.2, w2: 0.8, w3: 1.0 }],
];
for (const [semente, quantidade, janela, nOp] of [[1, 24, 60, 5], [5, 60, 60, 5], [9, 40, 600, 3], [3, 30, 60, 1]]) {
  const tarefas = gerarTarefas(catalogo, LAYOUT, { semente, quantidade, janela });
  for (const [politica, params] of CASOS) {
    const s = new Simulador({ layout: LAYOUT, tarefas, politica, params, nOperadores: nOp });
    const metricas = s.executar();
    golden.simulacoes.push({
      semente, quantidade, janela, nOperadores: nOp, politica, params, metricas,
      brutos: {
        tempoEspera: s.ops.reduce((a, o) => a + o.tempoEspera, 0),
        distancia: s.ops.reduce((a, o) => a + o.distancia, 0),
        t: s.t,
        esperaPorRua: s.esperaPorRua,
      },
      ordemConclusao: s.concluidas.map((t) => [t.id, t.inicio, t.fim]),
    });
  }
}

fs.writeFileSync(path.join(__dirname, 'golden.json'), JSON.stringify(golden));
console.log('golden.json:', golden.simulacoes.length, 'simulações');
