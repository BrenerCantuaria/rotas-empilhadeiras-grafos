// Motion dos slides técnicos (arquitetura, fluxo de dados, módulos) com GSAP.
// Cada slide tem uma introdução (aparece uma vez) e um ciclo que se repete mostrando a comunicação.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let ativos = [];
  gsap.ticker.lagSmoothing(0); // sem suavizar saltos de tempo: a animação acompanha o relógio real

  // pacote de dados: círculo (com rótulo opcional) que viaja por um caminho SVG
  function pacote(svg, rotulo, vermelho) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'pk' + (vermelho ? ' red' : ''));
    g.innerHTML = '<circle r="12"></circle>' + (rotulo ? `<text y="-24">${rotulo}</text>` : '');
    svg.appendChild(g);
    gsap.set(g, { opacity: 0 });
    return g;
  }
  function viajar(t, caminho, g, dur, at) {
    const len = caminho.getTotalLength();
    const o = { p: 0 };
    t.call(() => { const q = caminho.getPointAtLength(0); gsap.set(g, { x: q.x, y: q.y, opacity: 1 }); }, null, at);
    t.to(o, { p: 1, duration: dur, ease: 'power1.inOut', onUpdate() { const q = caminho.getPointAtLength(o.p * len); gsap.set(g, { x: q.x, y: q.y }); } }, at);
    t.set(g, { opacity: 0 }, at + dur + 0.02);
  }
  const pulso = (t, alvos, at) => t.fromTo(alvos, { strokeWidth: 3.5 }, { strokeWidth: 10, duration: 0.25, yoyo: true, repeat: 1, ease: 'power2.out' }, at);
  function iluminar(t, el, at, dur) {
    t.to(el, { backgroundColor: 'rgba(255,196,0,.26)', duration: 0.2 }, at).to(el, { backgroundColor: 'rgba(255,196,0,0)', duration: 0.35 }, at + dur);
  }

  // ---------- arquitetura: fontes -> API -> servidor -> banco -> saída ----------
  function arquitetura() {
    const svg = $('#arq');
    $$('.pk', svg).forEach((n) => n.remove());
    const nd = $$('.nd', svg), links = $$('.links path', svg);
    const fb = $('#afb'), fbRot = $('.rot-fb', svg);
    gsap.set(nd, { opacity: 0, y: 26 });
    gsap.set([...links, fb, fbRot], { opacity: 0 });
    const boxes = (n) => $$('.box', nd[n]);
    const p = (id) => $('#' + id, svg);
    const chips = $$('.chip', svg);

    const ciclo = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.2 });
    ['a1', 'a2', 'a3'].forEach((id, i) => viajar(ciclo, p(id), pacote(svg, ['pedidos', 'materiais', 'recebimento'][i]), 1.1, i * 0.25));
    pulso(ciclo, boxes(1), 1.5);
    viajar(ciclo, p('a4'), pacote(svg, 'JSON'), 0.9, 1.6);
    pulso(ciclo, boxes(2), 2.5);
    chips.forEach((c, i) => {
      const r = $('rect', c), tx = $('text', c), at = 2.7 + i * 0.65;
      ciclo.to(r, { fill: '#FFC400', duration: 0.15 }, at).to(tx, { fill: '#14171A', duration: 0.15 }, at)
        .to(r, { fill: '#2B3238', duration: 0.3 }, at + 0.5).to(tx, { fill: '#F4F2EC', duration: 0.3 }, at + 0.5);
    });
    viajar(ciclo, p('a5'), pacote(svg, 'ordem + rota'), 1.0, 4.8);
    pulso(ciclo, boxes(3), 5.8);
    ['a6', 'a7', 'a8'].forEach((id, i) => viajar(ciclo, p(id), pacote(svg, ['ordem', 'rota', 'telas'][i]), 1.0, 6.0 + i * 0.12));
    pulso(ciclo, [...$$('.out .box', svg)], 7.1);
    viajar(ciclo, fb, pacote(svg, 'novo evento', true), 2.8, 8.0);
    pulso(ciclo, boxes(1), 10.7);

    const intro = gsap.timeline({ delay: 0.6, onComplete: () => ciclo.play() });
    intro.to(nd, { opacity: 1, y: 0, duration: 0.6, stagger: 0.18, ease: 'power2.out' })
      .to(links, { opacity: 1, duration: 0.4, stagger: 0.07 }, 1.0)
      .to([fb, fbRot], { opacity: 1, duration: 0.5 }, 1.5);
    return [intro, ciclo];
  }

  // ---------- fluxo de dados: entrada -> processamento -> saída, com retorno ----------
  function fluxo() {
    const colunas = $$('.col'), setas = $$('.seta-col i'), ret = $('#retorno');
    const its = (id) => $$('.it', $(id));
    $$('.pkr', ret).forEach((n) => n.remove());
    const dot = document.createElement('div');
    dot.className = 'pkr';
    ret.appendChild(dot);
    gsap.set($$('.it'), { backgroundColor: 'rgba(255,196,0,0)', opacity: 0, x: -16 });
    gsap.set(setas, { opacity: 0.25 });

    const ciclo = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.0 });
    its('#cEnt').forEach((el, i) => iluminar(ciclo, el, i * 0.38, 0.3));
    ciclo.to(setas[0], { opacity: 1, scale: 1.5, duration: 0.25, yoyo: true, repeat: 1 }, 2.0);
    its('#cProc').forEach((el, i) => iluminar(ciclo, el, 2.5 + i * 0.6, 0.45));
    ciclo.to(setas[1], { opacity: 1, scale: 1.5, duration: 0.25, yoyo: true, repeat: 1 }, 5.5);
    its('#cSai').forEach((el, i) => iluminar(ciclo, el, 6.0 + i * 0.45, 0.35));
    ciclo.fromTo(dot, { x: () => ret.clientWidth - 60, opacity: 1 }, { x: 0, duration: 2.2, ease: 'power1.inOut' }, 8.0)
      .to(dot, { opacity: 0, duration: 0.2 }, 10.2)
      .to($('h3 i', colunas[0]), { scale: 1.35, duration: 0.25, yoyo: true, repeat: 1 }, 10.2);

    const intro = gsap.timeline({ delay: 0.6, onComplete: () => ciclo.play() });
    intro.from(colunas, { opacity: 0, y: 30, duration: 0.6, stagger: 0.2 })
      .to($$('.it'), { opacity: 1, x: 0, duration: 0.4, stagger: 0.05 }, 0.5)
      .to(setas, { opacity: 0.25, duration: 0.2 }, 0.6);
    return [intro, ciclo];
  }

  // ---------- módulos: quem chama quem ----------
  function modulos() {
    const svg = $('#mod');
    $$('.pk', svg).forEach((n) => n.remove());
    const nd = $$('.nd', svg), links = $$('.links path', svg), rots = $$('.rot-m', svg);
    gsap.set(nd, { opacity: 0, y: 26 });
    gsap.set([...links, ...rots], { opacity: 0 });
    const p = (id) => $('#' + id, svg);
    const box = (n) => $$('.box', nd[n]);

    const ciclo = gsap.timeline({ paused: true, repeat: -1, repeatDelay: 1.2 });
    pulso(ciclo, box(0), 0);
    viajar(ciclo, p('m1'), pacote(svg, ''), 0.8, 0.3);
    viajar(ciclo, p('m2'), pacote(svg, ''), 0.8, 0.3);
    pulso(ciclo, [...box(1), ...box(2)], 1.1);
    viajar(ciclo, p('m6'), pacote(svg, ''), 3.2, 1.3);
    viajar(ciclo, p('m3'), pacote(svg, ''), 0.8, 1.5);
    viajar(ciclo, p('m5'), pacote(svg, ''), 2.2, 1.5);
    pulso(ciclo, box(3), 2.3);
    viajar(ciclo, p('m4'), pacote(svg, ''), 0.8, 2.6);
    pulso(ciclo, box(4), 3.7);
    viajar(ciclo, p('m7'), pacote(svg, ''), 0.8, 3.9);
    pulso(ciclo, box(5), 4.6);

    const intro = gsap.timeline({ delay: 0.6, onComplete: () => ciclo.play() });
    intro.to(nd, { opacity: 1, y: 0, duration: 0.6, stagger: 0.15, ease: 'power2.out' })
      .to(links, { opacity: 1, duration: 0.4, stagger: 0.07 }, 1.0)
      .to(rots, { opacity: 1, duration: 0.5 }, 1.5);
    return [intro, ciclo];
  }

  const CONSTRUTORES = { arquitetura, fluxo, modulos };
  window.Tecnico = {
    entrar(id) { if (CONSTRUTORES[id]) ativos = CONSTRUTORES[id](); },
    sair() { ativos.forEach((t) => t.kill()); ativos = []; },
  };
})();
