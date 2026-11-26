// Slides de números e resultados. Os dados vêm do simulador do projeto: pré-calculados por gerar_dados.js
// (resultados_dados.js) ou, se esse arquivo não existir, calculados aqui ao abrir. Nada é número fixo:
// as frases saem dos números, inclusive quando o algoritmo piora.
(function () {
  const SERIES = [{ id: 'chegada' }, { id: 'padrao' }, { id: 'giro' }];
  const fmt = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const mil = (v) => fmt(v / 1000, 0) + ' mil';
  const $ = (id) => document.getElementById(id);

  const METRICAS = [
    { k: 'tempoTotal', nome: 'Tempo para guardar tudo', sub: 'do primeiro ao último palete', un: 'min', f: (v) => fmt(v / 60), frase: ['O dia termina', 'mais cedo', 'mais tarde'] },
    { k: 'cicloMedio', nome: 'Tempo médio por palete', sub: 'da chegada até o endereço', un: 'min', f: (v) => fmt(v / 60), frase: ['O tempo médio por palete ficou', 'menor', 'maior'] },
    { k: 'cicloA', nome: 'Itens de alto giro (curva A)', sub: 'os que mais importam ter à mão', un: 'min', f: (v) => fmt(v / 60), frase: ['Itens de alto giro guardados', 'mais rápido', 'mais devagar'] },
    { k: 'esperaSeg', nome: 'Tempo perdido esperando a rua', sub: 'soma dos operadores', un: 'min', f: (v) => fmt(v / 60), frase: ['O tempo esperando a rua ficou', 'menor', 'maior'] },
  ];

  let dados = window.ResultadosDados || null;
  let cenId = 'tipico', tTroca = null;
  const C = () => dados.cenarios[cenId];

  function calcularAoAbrir() {
    if (dados || !window.Rotas || !window.Rotas.calcularCenarios) return;
    dados = window.Rotas.calcularCenarios(window.Rotas, { dias: 8 }); // reserva: poucos dias para não travar
  }

  const variacao = (m, id) => {
    const a = C().chegada[m.k], b = C()[id][m.k];
    const pct = a ? ((b - a) / a) * 100 : 0;
    return { pct, cls: Math.abs(pct) < 0.5 ? 'igual' : pct < 0 ? 'bom' : 'ruim' };
  };
  const seloDelta = (v) => `<span class="delta ${v.cls}">${v.cls === 'igual' ? '=' : v.pct < 0 ? '▼' : '▲'} ${v.cls === 'igual' ? '0' : fmt(Math.abs(v.pct), 0)}%</span>`;

  const descricao = (c) => {
    const faixa = c.pecasMin === c.pecasMax ? `${mil(c.pecasMin)} peças/dia` : `${mil(c.pecasMedia)} peças/dia (de ${mil(c.pecasMin)} a ${mil(c.pecasMax)})`;
    return `${faixa} ≈ ${fmt(c.paletesMedio, 0)} paletes · ${fmt(c.porOperador, 0)} por operador`;
  };

  function montarMinis() {
    $('minis').innerHTML = METRICAS.map((m) => {
      const max = Math.max(...SERIES.map((s) => C()[s.id][m.k])) * 1.04 || 1;
      const linhas = SERIES.map((s, i) => {
        const v = C()[s.id][m.k];
        const d = i === 0 ? '' : seloDelta(variacao(m, s.id));
        return `<div class="linha-barra"><div class="barra-wrap"><div class="barra s${i}" data-w="${(100 * v / max).toFixed(1)}"></div></div>` +
          `<div class="valor" data-v="${v}" data-k="${m.k}">${m.f(v)} <small>${m.un}</small>${d}</div></div>`;
      }).join('');
      return `<div class="mini-g"><h3>${m.nome}<small>${m.sub}</small></h3>${linhas}</div>`;
    }).join('');
  }

  function montarLinhas() {
    const W = 700, H = 228, L = 52, R = 130, T = 12, B = 46;
    const pw = W - L - R, ph = H - T - B;
    const tmax = C().grade[C().grade.length - 1];
    const x = (t) => L + (pw * t) / tmax;
    const y = (p) => T + ph - (ph * p) / 100;
    let s = '';
    for (const n of [0, 25, 50, 75, 100]) s += `<line class="eixo" x1="${L}" x2="${W - R}" y1="${y(n)}" y2="${y(n)}"/><text x="${L - 8}" y="${y(n) + 5}" text-anchor="end">${n}%</text>`;
    const passo = [2, 5, 10, 15, 20, 30, 60].find((p) => tmax / 60 / p <= 7) || 60;
    for (let min = 0; min * 60 <= tmax; min += passo) s += `<text x="${x(min * 60)}" y="${H - 24}" text-anchor="middle">${min}</text>`;
    s += `<text x="${L + pw / 2}" y="${H - 2}" text-anchor="middle">minutos desde o início do dia</text>`;
    const cores = ['#6B7076', '#FFC400', '#F4F2EC'];
    const n = C().grade.length;
    SERIES.forEach((se, i) => {
      const pts = C().grade.map((t, j) => `${x(t).toFixed(1)},${y(C()[se.id].curva[j]).toFixed(1)}`).join(' ');
      s += `<polyline class="lin" pathLength="1" points="${pts}" stroke="${cores[i]}"/>`;
    });
    // rótulos diretos no fim das linhas (evita depender só da cor)
    const fins = SERIES.map((se, i) => ({ i, y: y(C()[se.id].curva[n - 1]) })).sort((a, b) => a.y - b.y);
    let ultimo = -99;
    const nomes = ['atual', 'padrão', 'foco giro'];
    fins.forEach((f) => { const yy = Math.max(f.y, ultimo + 23); ultimo = yy; s += `<text x="${W - R + 10}" y="${yy + 5}" style="fill:${cores[f.i]};font-size:20px;font-weight:700">${nomes[f.i]}</text>`; });
    $('linhas').innerHTML = s;
  }

  function montarLeitura() {
    let html = '';
    for (const s of dados.series.slice(1)) {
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

  function montarBotoes() {
    $('cenBotoes').innerHTML = Object.values(dados.cenarios).map((c) =>
      `<button data-c="${c.id}" class="${c.id === cenId ? 'on' : ''}">${c.rotulo}<small>${mil(c.pecasMedia)}</small></button>`).join('');
    $('cenBotoes').querySelectorAll('button').forEach((b) => (b.onclick = () => { clearTimeout(tTroca); trocar(b.dataset.c); }));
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

  function desenhar() {
    $('resLead').textContent = `Mesmos paletes, mesmo dia · ${descricao(C())} · ${dados.nOps} empilhadeiras · média de ${C().dias} dias.`;
    montarBotoes();
    montarMinis();
    montarLinhas();
    montarLeitura();
  }

  // anima barras, contadores e linhas do cenário atual
  function animarBarras() {
    const slide = document.querySelector('.s-resultados');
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

  function trocar(id) {
    cenId = id;
    desenhar();
    animarBarras();
  }

  // Chamado pelo deck ao entrar no slide. No modo automático, passa sozinho do dia típico ao pico da estiagem.
  function animar() {
    if (!dados) { calcularAoAbrir(); if (!dados) { setTimeout(animar, 150); return; } }
    clearTimeout(tTroca);
    cenId = 'tipico';
    desenhar();
    animarBarras();
    tTroca = setTimeout(() => {
      if (document.querySelector('.s-resultados').classList.contains('ativo')) trocar('sazonal');
    }, 14000);
  }

  // Slide "problema em números": a operação atual, direto da simulação (dia típico).
  function contarNum(el, alvo, dec, dur) {
    const t0 = performance.now();
    (function passo(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / dur));
      el.textContent = fmt(alvo * (1 - Math.pow(1 - p, 3)), dec);
      if (p < 1) requestAnimationFrame(passo);
    })(t0);
  }
  function animarProblema() {
    if (!dados) { calcularAoAbrir(); if (!dados) { setTimeout(animarProblema, 150); return; } }
    const c = dados.cenarios.tipico, saz = dados.cenarios.sazonal, pr = c.problema;
    $('pnLead').textContent = `Operação atual, por ordem de chegada · ${descricao(c)} · ${dados.nOps} empilhadeiras · média de ${c.dias} dias simulados.`;
    $('pnSaz').textContent = `No pico da estiagem (${mil(saz.pecasMedia)} peças por dia) a espera sobe para ${fmt(saz.problema.esperaMin, 0)} min.`;
    $('pnNOps').textContent = dados.nOps;
    setTimeout(() => {
      contarNum($('pnEspera'), pr.esperaMin, 0, 1500);
      contarNum($('pnBloq'), pr.bloqueios, 0, 1500);
      contarNum($('pnPct'), pr.pct, 0, 1500);
      const max = Math.max(...pr.ruas.map((r) => r.min)) || 1;
      $('pnRuas').innerHTML = pr.ruas.map((r) =>
        `<div class="rr"><div class="rn"><span><b>${r.id}</b>${r.nome}</span><span>${fmt(r.min, 0)} min</span></div><div class="rb"><i data-w="${(100 * r.min / max).toFixed(1)}"></i></div></div>`
      ).join('');
      void $('pnRuas').offsetWidth;
      setTimeout(() => document.querySelectorAll('#pnRuas .rb i').forEach((i) => (i.style.width = i.dataset.w + '%')), 60);
    }, 700);
  }

  window.ResultadosSlide = { animar, animarProblema, get dados() { return dados; } };
})();
