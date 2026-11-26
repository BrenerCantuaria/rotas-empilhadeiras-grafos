// Slide de resultados: roda o simulador do projeto (30 dias, mesmo cenário nas 3 formas de decidir)
// e desenha os gráficos. Nada aqui é número fixo: tudo sai da simulação, inclusive quando piora.
(function () {
  const { LAYOUT, criarCatalogo, gerarTarefas, Simulador } = window.Rotas;
  const catalogo = criarCatalogo(LAYOUT);
  const N_OPS = 5, N_TAREFAS = 24, DIAS = 30, PASSO_GRADE = 30;
  const SERIES = [
    { id: 'chegada', nome: 'Operação atual', politica: 'chegada', params: {} },
    { id: 'padrao', nome: 'Slotline padrão', politica: 'algoritmo', params: { w1: 0.5, w2: 0.5, w3: 0.5 } },
    { id: 'giro', nome: 'Slotline com foco no giro', politica: 'algoritmo', params: { w1: 0.9, w2: 0.1, w3: 0.5, precedencia: false } },
  ];
  const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
  const fmt = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const $ = (id) => document.getElementById(id);

  const METRICAS = [
    { k: 'tempoTotal', nome: 'Tempo para guardar tudo', sub: 'do primeiro ao último palete', un: 'min', f: (v) => fmt(v / 60), frase: ['O dia termina', 'mais cedo', 'mais tarde'] },
    { k: 'cicloMedio', nome: 'Tempo médio por palete', sub: 'da chegada até o endereço', un: 'min', f: (v) => fmt(v / 60), frase: ['O tempo médio por palete ficou', 'menor', 'maior'] },
    { k: 'cicloA', nome: 'Itens de alto giro (curva A)', sub: 'os que mais importam ter à mão', un: 'min', f: (v) => fmt(v / 60), frase: ['Itens de alto giro guardados', 'mais rápido', 'mais devagar'] },
    { k: 'esperaSeg', nome: 'Tempo perdido esperando a rua', sub: 'soma dos 5 operadores', un: 'min', f: (v) => fmt(v / 60), frase: ['O tempo esperando a rua ficou', 'menor', 'maior'] },
  ];

  function rodarDia(serie, semente) {
    const tarefas = gerarTarefas(catalogo, LAYOUT, { semente, quantidade: N_TAREFAS });
    const sim = new Simulador({ layout: LAYOUT, tarefas, politica: serie.politica, params: serie.params, nOperadores: N_OPS });
    sim.executar();
    const c = sim.concluidas;
    const ciclo = (t) => t.fim - t.criacao;
    return {
      tempoTotal: c.reduce((m, t) => Math.max(m, t.fim), 0),
      cicloMedio: media(c.map(ciclo)),
      cicloA: media(c.filter((t) => t.material.curva === 'A').map(ciclo)),
      esperaSeg: sim.ops.reduce((s, o) => s + o.tempoEspera, 0),
      fins: c.map((t) => t.fim),
    };
  }

  let dados = null;
  function calcular() {
    const brutos = {};
    for (const s of SERIES) brutos[s.id] = Array.from({ length: DIAS }, (_, i) => rodarDia(s, i + 1));
    const tmax = Math.max(...SERIES.flatMap((s) => brutos[s.id].map((d) => d.tempoTotal)));
    const grade = [];
    for (let t = 0; t <= Math.ceil(tmax / PASSO_GRADE) * PASSO_GRADE; t += PASSO_GRADE) grade.push(t);
    dados = { grade, tmax };
    for (const s of SERIES) {
      const ag = {};
      for (const m of METRICAS) ag[m.k] = media(brutos[s.id].map((d) => d[m.k]));
      ag.curva = grade.map((t) => media(brutos[s.id].map((d) => d.fins.filter((f) => f <= t).length)));
      dados[s.id] = ag;
    }
  }

  const variacao = (m, id) => {
    const a = dados.chegada[m.k], b = dados[id][m.k];
    const pct = a ? ((b - a) / a) * 100 : 0;
    return { pct, cls: Math.abs(pct) < 0.5 ? 'igual' : pct < 0 ? 'bom' : 'ruim' };
  };
  const seloDelta = (v) => `<span class="delta ${v.cls}">${v.cls === 'igual' ? '=' : v.pct < 0 ? '▼' : '▲'} ${v.cls === 'igual' ? '0' : fmt(Math.abs(v.pct), 0)}%</span>`;

  function montarMinis() {
    $('minis').innerHTML = METRICAS.map((m) => {
      const max = Math.max(...SERIES.map((s) => dados[s.id][m.k])) * 1.04 || 1;
      const linhas = SERIES.map((s, i) => {
        const v = dados[s.id][m.k];
        const d = i === 0 ? '' : seloDelta(variacao(m, s.id));
        return `<div class="linha-barra"><div class="barra-wrap"><div class="barra s${i}" data-w="${(100 * v / max).toFixed(1)}"></div></div>` +
          `<div class="valor" data-v="${v}" data-k="${m.k}">${m.f(v)} <small>${m.un}</small>${d}</div></div>`;
      }).join('');
      return `<div class="mini-g"><h3>${m.nome}<small>${m.sub}</small></h3>${linhas}</div>`;
    }).join('');
  }

  function montarLinhas() {
    const W = 700, H = 228, L = 46, R = 130, T = 12, B = 46;
    const pw = W - L - R, ph = H - T - B;
    const tmax = dados.grade[dados.grade.length - 1];
    const x = (t) => L + (pw * t) / tmax;
    const y = (n) => T + ph - (ph * n) / N_TAREFAS;
    let s = '';
    for (const n of [0, 6, 12, 18, 24]) s += `<line class="eixo" x1="${L}" x2="${W - R}" y1="${y(n)}" y2="${y(n)}"/><text x="${L - 8}" y="${y(n) + 5}" text-anchor="end">${n}</text>`;
    for (let min = 0; min * 60 <= tmax; min += 2) s += `<text x="${x(min * 60)}" y="${H - 24}" text-anchor="middle">${min}</text>`;
    s += `<text x="${L + pw / 2}" y="${H - 2}" text-anchor="middle">minutos desde o início do dia</text>`;
    const cores = ['#6B7076', '#FFC400', '#F4F2EC'];
    SERIES.forEach((se, i) => {
      const pts = dados.grade.map((t, j) => `${x(t).toFixed(1)},${y(dados[se.id].curva[j]).toFixed(1)}`).join(' ');
      s += `<polyline class="lin" pathLength="1" points="${pts}" stroke="${cores[i]}"/>`;
    });
    // rótulos diretos no fim das linhas (evita depender só da cor)
    const fins = SERIES.map((se, i) => ({ i, y: y(dados[se.id].curva[dados.grade.length - 1]) })).sort((a, b) => a.y - b.y);
    let ultimo = -99;
    const nomes = ['atual', 'padrão', 'foco giro'];
    fins.forEach((f) => { const yy = Math.max(f.y, ultimo + 23); ultimo = yy; s += `<text x="${W - R + 10}" y="${yy + 5}" style="fill:${cores[f.i]};font-size:20px;font-weight:700">${nomes[f.i]}</text>`; });
    $('linhas').innerHTML = s;
  }

  // Frases geradas dos números. Mostra o que melhora e o que piora, sem esconder nada.
  function montarLeitura() {
    let html = '';
    for (const s of SERIES.slice(1)) {
      html += `<li class="cab"><span>${s.nome}</span></li>`;
      for (const m of METRICAS) {
        const v = variacao(m, s.id);
        const [ini, bom, ruim] = m.frase;
        const txt = v.cls === 'igual' ? `${ini} no mesmo ritmo.` : `${ini} ${fmt(Math.abs(v.pct), 0)}% ${v.cls === 'bom' ? bom : ruim}.`;
        html += `<li class="${v.cls}"><b>${v.cls === 'bom' ? 'MELHOR' : v.cls === 'ruim' ? 'PIOR' : 'IGUAL'}</b><span>${txt}</span></li>`;
      }
    }
    $('leitura').innerHTML = html;
  }

  function contar(el, alvo, f, dur) {
    const t0 = performance.now();
    (function passo(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / dur)); // rAF pode chegar com carimbo anterior a t0
      const e = 1 - Math.pow(1 - p, 3);
      el.firstChild.nodeValue = f(alvo * e) + ' ';
      if (p < 1) requestAnimationFrame(passo);
    })(t0);
  }

  // Chamado pelo deck ao entrar no slide: reinicia barras, contadores e linhas.
  function animar() {
    const slide = document.querySelector('.s-resultados');
    if (!dados) { setTimeout(animar, 150); return; }
    slide.classList.remove('res-pronto');
    document.querySelectorAll('.barra').forEach((b) => (b.style.width = '0'));
    void slide.offsetWidth;
    setTimeout(() => {
      slide.classList.add('res-pronto');
      document.querySelectorAll('.mini-g').forEach((c, i) => (c.style.transitionDelay = i * 0.15 + 's'));
      setTimeout(() => {
        document.querySelectorAll('.barra').forEach((b) => (b.style.width = b.dataset.w + '%'));
        document.querySelectorAll('.valor').forEach((el) => {
          const m = METRICAS.find((x) => x.k === el.dataset.k);
          contar(el, +el.dataset.v, m.f, 1400);
        });
      }, 500);
    }, 650);
  }

  setTimeout(() => { calcular(); montarMinis(); montarLinhas(); montarLeitura(); }, 80);
  window.ResultadosSlide = { animar, get dados() { return dados; } };
})();
