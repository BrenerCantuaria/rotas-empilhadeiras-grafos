// Cenários de volume da apresentação: roda o simulador do projeto e devolve os números agregados.
// Universal: no Node (gerar_dados.js) e no navegador (reserva, se resultados_dados.js não existir).
(function (root) {
  // SUPOSIÇÕES (a confirmar com o Marcio):
  //  - 100 mil peças/dia ≈ 24 paletes por operador x 5 operadores = 120 paletes  =>  ~833 peças por palete.
  //  - todos os paletes do dia entram na fila do recebimento na primeira janela (JANELA s): é o pior caso de fila.
  const N_OPS = 5, PASSO_GRADE = 30;
  const PECAS_PALETE = 100000 / (5 * 24);
  const JANELA = 60;
  const SERIES = [
    { id: 'chegada', nome: 'Operação atual', politica: 'chegada', params: {} },
    { id: 'padrao', nome: 'Slotline padrão', politica: 'algoritmo', params: { w1: 0.5, w2: 0.5, w3: 0.5 } },
    { id: 'giro', nome: 'Slotline com foco no giro', politica: 'algoritmo', params: { w1: 0.9, w2: 0.1, w3: 0.5, precedencia: false } },
  ];
  // volume de peças recebidas por dia: faixa [min, max] sorteada com semente (min = max => fixo)
  const CENARIOS = [
    { id: 'tipico', rotulo: 'Dia típico', pecas: [80000, 110000], dias: 30 },
    { id: 'sazonal', rotulo: 'Pico da estiagem', pecas: [200000, 200000], dias: 30 },
  ];
  const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);

  function calcular(R, opcoes = {}) {
    const { LAYOUT, criarCatalogo, gerarTarefas, criarAleatorio, Simulador } = R;
    const catalogo = criarCatalogo(LAYOUT);
    const dias = opcoes.dias; // para testes rápidos
    const out = { nOps: N_OPS, pecasPorPalete: PECAS_PALETE, janela: JANELA, series: SERIES.map(({ id, nome }) => ({ id, nome })), cenarios: {} };

    for (const c of CENARIOS) {
      const nDias = dias || c.dias;
      // volume e quantidade de paletes de cada dia (mesmos nas 3 formas de decidir)
      const plano = Array.from({ length: nDias }, (_, i) => {
        const rnd = criarAleatorio(1000 + i);
        const pecas = Math.round(c.pecas[0] + rnd() * (c.pecas[1] - c.pecas[0]));
        return { semente: i + 1, pecas, paletes: Math.round(pecas / PECAS_PALETE) };
      });
      const brutos = {};
      for (const s of SERIES) {
        brutos[s.id] = plano.map((d) => {
          const tarefas = gerarTarefas(catalogo, LAYOUT, { semente: d.semente, quantidade: d.paletes, janela: JANELA });
          const sim = new Simulador({ layout: LAYOUT, tarefas, politica: s.politica, params: s.params, nOperadores: N_OPS });
          sim.executar();
          const cl = sim.concluidas, ciclo = (t) => t.fim - t.criacao;
          const tempoTotal = cl.reduce((m, t) => Math.max(m, t.fim), 0);
          const esperaSeg = sim.ops.reduce((a, o) => a + o.tempoEspera, 0);
          return {
            tempoTotal, esperaSeg, n: cl.length,
            cicloMedio: media(cl.map(ciclo)),
            cicloA: media(cl.filter((t) => t.material.curva === 'A').map(ciclo)),
            fins: cl.map((t) => t.fim),
            bloqueios: sim.bloqueios,
            esperaRua: sim.esperaPorRua,
            pctEspera: (esperaSeg / (N_OPS * tempoTotal)) * 100,
          };
        });
      }
      const tmax = Math.max(...SERIES.flatMap((s) => brutos[s.id].map((d) => d.tempoTotal)));
      const grade = [];
      for (let t = 0; t <= Math.ceil(tmax / PASSO_GRADE) * PASSO_GRADE; t += PASSO_GRADE) grade.push(t);
      const cen = {
        id: c.id, rotulo: c.rotulo, dias: nDias, pecasMin: c.pecas[0], pecasMax: c.pecas[1],
        pecasMedia: media(plano.map((d) => d.pecas)), paletesMedio: media(plano.map((d) => d.paletes)),
        porOperador: media(plano.map((d) => d.paletes)) / N_OPS, grade, tmax,
      };
      const at = brutos.chegada;
      cen.problema = {
        esperaMin: media(at.map((d) => d.esperaSeg)) / 60,
        bloqueios: media(at.map((d) => d.bloqueios)),
        pct: media(at.map((d) => d.pctEspera)),
        ruas: LAYOUT.ruas.map((r) => ({ id: r.id, nome: r.deposito, min: media(at.map((d) => d.esperaRua[r.id] || 0)) / 60 })),
      };
      for (const s of SERIES) {
        const ag = {};
        for (const k of ['tempoTotal', 'cicloMedio', 'cicloA', 'esperaSeg']) ag[k] = media(brutos[s.id].map((d) => d[k]));
        // % dos paletes do dia já guardados em cada instante
        ag.curva = grade.map((t) => media(brutos[s.id].map((d) => (100 * d.fins.filter((f) => f <= t).length) / d.n)));
        cen[s.id] = ag;
      }
      out.cenarios[c.id] = cen;
    }
    return out;
  }

  const api = { calcularCenarios: calcular, CENARIOS_SERIES: SERIES };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Rotas = Object.assign(root.Rotas || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this);
