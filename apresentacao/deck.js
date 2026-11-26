// Navegação, transição (faixa amarela com o símbolo), modo automático e gancho de cada slide.
(function () {
  const $ = (id) => document.getElementById(id);
  const palco = $('palco');
  const slides = [...document.querySelectorAll('.slide')];
  const wipe = $('wipe');
  const DURACAO = { capa: 14, problema: 20, numeros: 22, como: 20, arquitetura: 36, fluxo: 30, modulos: 30, demo: 44, resultados: 30, fim: 16 }; // s por slide no modo automático
  const idDe = (i) => slides[i].dataset.id;
  let atual = -1, travado = false, auto = false, tAuto = null;

  // ---------- escala do palco ----------
  function escalar() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    palco.style.transform = `translate(-50%,-50%) scale(${s})`;
  }
  addEventListener('resize', escalar);
  escalar();

  // ---------- demo 3D: passeio de câmera sincronizado com as legendas ----------
  const CAMS = [
    ['Visão geral do galpão', 'Docas, recebimento e quatro ruas de armazenagem, cada uma com sua categoria.'],
    ['Ruas sem saída', 'Cada rua tem acesso só pela frente. Quem para para guardar bloqueia o trecho.'],
    ['Recebimento', 'De onde saem os paletes. O Slotline decide quem leva qual e em que ordem.'],
    ['Dentro da rua', 'A empilhadeira gira a torre, sobe ao nível do endereço e guarda o palete.'],
    ['Vista de cima', 'O grafo na prática: rotas e esperas de todas as empilhadeiras ao mesmo tempo.'],
    ['Outro ângulo', 'Verde, amarelo e vermelho mostram a curva ABC. Vermelho no alto bloqueia por mais tempo.'],
  ];
  let tCam = null, iCam = 0;
  function mostrarCam(i) {
    const [t, d] = CAMS[i];
    $('camNum').textContent = `${i + 1} / ${CAMS.length}`;
    $('camTitulo').textContent = t;
    $('camDesc').textContent = d;
    const box = document.querySelector('.cam-txt');
    box.classList.remove('troca'); void box.offsetWidth; box.classList.add('troca');
    $('camPontos').innerHTML = CAMS.map((_, k) => `<i class="${k < i ? 'feito' : k === i ? 'atual' : ''}">${k === i ? '<b></b>' : ''}</i>`).join('');
  }
  function iniciarCams() {
    clearInterval(tCam); iCam = 0; mostrarCam(0);
    tCam = setInterval(() => { iCam = (iCam + 1) % CAMS.length; mostrarCam(iCam); }, 7000);
  }
  const quadro = $('quadro3d');
  quadro.addEventListener('load', () => { if (quadro.src.includes('tour=1')) { quadro.contentWindow.postMessage('reiniciar', '*'); iniciarCams(); } });

  // ---------- ganchos por slide ----------
  const entrar = {
    numeros() { window.ResultadosSlide.animarProblema(); },
    arquitetura() { window.Tecnico.entrar('arquitetura'); },
    fluxo() { window.Tecnico.entrar('fluxo'); },
    modulos() { window.Tecnico.entrar('modulos'); },
    demo() { quadro.src = '../site3d/index.html?tour=1&politica=algoritmo&vel=8'; mostrarCam(0); },
    resultados() { window.ResultadosSlide.animar(); },
  };
  const sair = {
    arquitetura() { window.Tecnico.sair(); },
    fluxo() { window.Tecnico.sair(); },
    modulos() { window.Tecnico.sair(); },
    demo() { clearInterval(tCam); quadro.src = 'about:blank'; },
  };

  // ---------- trocar de slide ----------
  function mostrar(n) {
    if (atual >= 0) { if (sair[idDe(atual)]) sair[idDe(atual)](); slides[atual].classList.remove('ativo'); }
    atual = n;
    slides[n].classList.add('ativo');
    palco.classList.toggle('t-am', slides[n].classList.contains('s-amarelo'));
    $('contador').textContent = String(n + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
    $('progresso').firstElementChild.style.width = ((n + 1) / slides.length) * 100 + '%';
    if (entrar[idDe(n)]) entrar[idDe(n)]();
    history.replaceState(null, '', '#' + (n + 1));
    if (auto) agendarAuto();
  }

  function ir(n, dir) {
    if (travado || n < 0 || n >= slides.length || n === atual) return;
    if (atual < 0) { slides[n].classList.add('inicial'); mostrar(n); return; }
    travado = true;
    wipe.className = '';
    void wipe.offsetWidth;
    wipe.className = dir < 0 ? 'b' : 'f';
    setTimeout(() => mostrar(n), 500);
    setTimeout(() => { travado = false; wipe.className = ''; }, 1050);
  }
  const proximo = () => ir(atual + 1, 1);
  const anterior = () => ir(atual - 1, -1);

  // ---------- modo automático (para ficar rodando no estande) ----------
  function agendarAuto() {
    clearTimeout(tAuto);
    tAuto = setTimeout(() => { if (atual === slides.length - 1) ir(0, 1); else proximo(); }, (DURACAO[idDe(atual)] || 20) * 1000);
  }
  function alternarAuto() {
    auto = !auto;
    $('auto').classList.toggle('ligado', auto);
    $('auto').textContent = auto ? '■ Automático' : '▶ Automático';
    if (auto) agendarAuto(); else clearTimeout(tAuto);
  }

  // ---------- controles ----------
  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Enter') { proximo(); e.preventDefault(); }
    else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace') { anterior(); e.preventDefault(); }
    else if (k === 'Home') ir(0, -1);
    else if (k === 'End') ir(slides.length - 1, 1);
    else if (k === 'p' || k === 'P') alternarAuto();
    else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
    else if (/^[1-9]$/.test(k)) ir(+k - 1, +k - 1 > atual ? 1 : -1);
  });
  $('prox').onclick = proximo;
  $('ant').onclick = anterior;
  $('auto').onclick = alternarAuto;
  let x0 = null;
  addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
  addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 60) (dx < 0 ? proximo : anterior)(); x0 = null; });
  setTimeout(() => $('dica-teclas').classList.add('some'), 5000);

  const inicio = Math.min(Math.max((parseInt(location.hash.slice(1), 10) || 1) - 1, 0), slides.length - 1);
  ir(inicio, 1);
  if (new URLSearchParams(location.search).get('auto') === '1') alternarAuto();
})();
