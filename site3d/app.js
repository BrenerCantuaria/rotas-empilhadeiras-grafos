(function () {
  const { LAYOUT, criarCatalogo, gerarTarefas, Simulador, ordemSugerida, noDestino, tempoOperacao } = window.Rotas;
  const M3 = window.Rotas3D;
  const catalogo = criarCatalogo(LAYOUT);
  const PASSO = 0.25; // s de simulação por passo
  const COR_CURVA = { A: 0x2fbf71, B: 0xf5b400, C: 0xf0524f };
  const COR_ESTADO = { esperando: 0xe5484d, operando: 0xf08c00, normal: 0x2f6fed };
  const $ = (id) => document.getElementById(id);
  const amortecer = (atual, alvo, k) => atual + (alvo - atual) * k;
  const normalizar = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

  // ---------- cena ----------
  const cena = new THREE.Scene();
  const corCeu = M3.lin(0xd5e1ee);
  cena.background = corCeu;
  cena.fog = new THREE.Fog(corCeu, 120, 320);
  // `mundo` é espelhado em x (R1 à esquerda na tela); textos vão em `fixo`, sem espelho (ver modelos.js).
  const mundo = new THREE.Group();
  mundo.scale.x = -1;
  const fixo = new THREE.Group();
  cena.add(mundo, fixo);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('cena').appendChild(renderer.domElement);

  cena.add(new THREE.HemisphereLight(0xffffff, 0x8d949e, 0.95));
  const sol = new THREE.DirectionalLight(0xfff3dd, 0.95);
  sol.position.set(-2, 75, -8);
  sol.target.position.set(-22, 0, 19);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 160 });
  sol.shadow.bias = -0.0004;
  sol.shadow.normalBias = 0.04;
  cena.add(sol, sol.target);

  // ---------- câmera orbital simples ----------
  const alvo = new THREE.Vector3(-22, 0, 20);
  const orb = { theta: 0.0, phi: 0.95, raio: 58 };
  const PRESETS = {
    geral: { theta: 0, phi: 0.95, raio: 58, alvo: [-22, 0, 20] },
    topo: { theta: 0, phi: 0.2, raio: 72, alvo: [-22, 0, 19] },
    recebimento: { theta: 0.35, phi: 1.0, raio: 27, alvo: [-22, 0, 5] },
    corredor: { theta: 0, phi: 1.15, raio: 24, alvo: [-18, 1, 22] },
  };
  let meta = null;
  let kCam = 0.1;
  function posicionarCamera() {
    camera.position.set(
      alvo.x + orb.raio * Math.sin(orb.phi) * Math.sin(orb.theta),
      alvo.y + orb.raio * Math.cos(orb.phi),
      alvo.z - orb.raio * Math.sin(orb.phi) * Math.cos(orb.theta)
    );
    camera.lookAt(alvo);
  }
  function irPara(nome) {
    const p = PRESETS[nome];
    meta = { theta: p.theta, phi: p.phi, raio: p.raio, alvo: new THREE.Vector3(...p.alvo) };
    document.querySelectorAll('[data-cam]').forEach((b) => b.classList.toggle('ativo', b.dataset.cam === nome));
  }
  function animarCamera() {
    if (!meta) return;
    const k = kCam;
    orb.theta = amortecer(orb.theta, meta.theta, k);
    orb.phi = amortecer(orb.phi, meta.phi, k);
    orb.raio = amortecer(orb.raio, meta.raio, k);
    alvo.lerp(meta.alvo, k);
    posicionarCamera();
    if (Math.abs(orb.raio - meta.raio) < 0.05 && Math.abs(orb.theta - meta.theta) < 0.002 && Math.abs(orb.phi - meta.phi) < 0.002) meta = null;
  }
  let arrastando = false, ultimoX = 0, ultimoY = 0;
  renderer.domElement.addEventListener('mousedown', (e) => { arrastando = true; meta = null; ultimoX = e.clientX; ultimoY = e.clientY; });
  window.addEventListener('mouseup', () => (arrastando = false));
  window.addEventListener('mousemove', (e) => {
    if (!arrastando) return;
    orb.theta -= (e.clientX - ultimoX) * 0.006;
    orb.phi = Math.min(1.45, Math.max(0.15, orb.phi - (e.clientY - ultimoY) * 0.006));
    ultimoX = e.clientX; ultimoY = e.clientY;
    posicionarCamera();
  });
  renderer.domElement.addEventListener('wheel', (e) => {
    meta = null;
    orb.raio = Math.min(120, Math.max(12, orb.raio + e.deltaY * 0.05));
    posicionarCamera();
    e.preventDefault();
  }, { passive: false });
  function redimensionar() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', redimensionar);

  // ---------- layout estático ----------
  M3.criarGalpao(LAYOUT, mundo, fixo);
  M3.criarRacks(LAYOUT, mundo, fixo);

  // ---------- estado da simulação ----------
  let sim = null;
  let pausado = false;
  let acumulado = 0;
  const grupoGuardados = new THREE.Group();
  const grupoFila = new THREE.Group();
  mundo.add(grupoGuardados, grupoFila);
  let viewOps = [];
  let guardadasMostradas = 0;
  let assinaturaFila = '';

  // posição do palete no endereço (y = base do palete, sobre a viga do nível)
  const posEndereco = (e) => {
    const rua = LAYOUT.ruas.find((r) => r.id === e.rua);
    return {
      x: rua.x + (e.lado === 'E' ? -1 : 1) * 2.4,
      y: M3.alturaNivel(e.nivel),
      z: LAYOUT.ruaInicioZ + (e.posicao - 1) * LAYOUT.passoPosicao,
    };
  };

  function params() {
    return { w1: +$('w1').value, w2: +$('w2').value, w3: +$('w3').value };
  }

  function cenarioAtual() {
    return gerarTarefas(catalogo, LAYOUT, { semente: +$('semente').value, quantidade: +$('nTarefas').value });
  }

  function novaSimulacao() {
    sim = new Simulador({
      layout: LAYOUT, tarefas: cenarioAtual(), politica: $('politica').value, params: params(), nOperadores: +$('nOps').value,
    });
    acumulado = 0;
    guardadasMostradas = 0;
    assinaturaFila = '';
    grupoGuardados.clear();
    grupoFila.clear();
    viewOps.forEach((v) => mundo.remove(v.grupo));
    viewOps = sim.ops.map((op) => {
      const f = M3.criarEmpilhadeira(COR_CURVA);
      const rot = M3.etiqueta(String(op.id + 1), 0.95, { redonda: true, bg: 'rgba(20,30,50,.9)' });
      rot.position.y = 3.1;
      f.grupo.add(rot);
      // palete "já colocado no rack" durante o final da operação
      const colocados = {};
      Object.keys(COR_CURVA).forEach((k) => { const p = M3.criarPalete(COR_CURVA[k]); p.visible = false; mundo.add(p); colocados[k] = p; });
      mundo.add(f.grupo);
      return Object.assign(f, { alt: 0.2, giro: 0, ext: 0, colocados });
    });
  }

  function atualizarCena(dtSim, t) {
    const k = 1 - Math.exp(-Math.min(dtSim, 2) * 0.9);
    sim.ops.forEach((op, i) => {
      const v = viewOps[i];
      const parado = op.estado === 'ocioso' || op.estado === 'pegando';
      v.grupo.position.set(op.x + (parado ? (i - sim.ops.length / 2) * 1.8 : 0), 0, op.z);
      // orientação: de frente para o próximo nó
      const prox = op.caminho[op.i + 1] && sim.grafo.nos[op.caminho[op.i + 1]];
      if (prox) {
        const a = sim.grafo.nos[op.caminho[op.i]];
        v.grupo.rotation.y = Math.atan2(prox.x - a.x, prox.z - a.z);
      }

      // fases da operação de guardar: gira a torre -> sobe -> estende -> coloca -> recolhe e desce
      let p = 0, giroAlvo = 0, altAlvo = 0.2, extAlvo = 0;
      const e = op.tarefa && op.tarefa.endereco;
      if (op.estado === 'operando' && e) {
        p = 1 - Math.max(0, op.restante) / tempoOperacao(LAYOUT, op.tarefa);
        const lado = e.lado === 'E' ? -1 : 1;
        if (p > 0.04 && p < 0.9) giroAlvo = normalizar(lado * Math.PI / 2 - v.grupo.rotation.y);
        if (p > 0.1 && p < 0.9) altAlvo = M3.alturaNivel(e.nivel) + 0.03;
        if (p > 0.35 && p < 0.8) extAlvo = 0.25;
      }
      const kk = op.estado === 'operando' ? Math.min(1, k * 2.2) : Math.min(1, k * 1.5);
      v.giro = amortecer(v.giro, giroAlvo, kk);
      v.alt = amortecer(v.alt, altAlvo, kk);
      v.ext = amortecer(v.ext, extAlvo, kk);
      v.torre.rotation.y = v.giro;
      v.garfos.position.y = v.alt;
      v.garfos.position.z = 1.3 + v.ext;

      const emTransporte = op.estado === 'pegando' || op.estado === 'indo' || (op.estado === 'operando' && p < 0.72);
      Object.keys(v.cargas).forEach((c) => (v.cargas[c].visible = emTransporte && op.tarefa && op.tarefa.material.curva === c));
      Object.keys(v.colocados).forEach((c) => {
        const mostra = op.estado === 'operando' && p >= 0.72 && e && op.tarefa.material.curva === c;
        v.colocados[c].visible = !!mostra;
        if (mostra) { const q = posEndereco(e); v.colocados[c].position.set(q.x, q.y, q.z); }
      });

      const estado = op.esperando ? 'esperando' : op.estado === 'operando' ? 'operando' : 'normal';
      M3.setCor(v.acento, COR_ESTADO[estado]);
      const piscando = estado === 'normal' ? 0.5 : 0.25 + 0.75 * (Math.sin(t * 9) > 0 ? 1 : 0);
      M3.setCor(v.farolMat, estado === 'esperando' ? 0xff3b30 : 0xff9500);
      v.farolMat.emissive.copy(v.farolMat.color);
      v.farolMat.emissiveIntensity = piscando;
    });

    // palete guardado fica no endereço
    while (guardadasMostradas < sim.concluidas.length) {
      const tarefa = sim.concluidas[guardadasMostradas++];
      const p = posEndereco(tarefa.endereco);
      const pal = M3.criarPalete(COR_CURVA[tarefa.material.curva]);
      pal.position.set(p.x, p.y, p.z);
      grupoGuardados.add(pal);
    }
  }

  // Fila: destinos das tarefas esperando, numerados na ordem sugerida pela política atual.
  function atualizarFila() {
    sim.politica = $('politica').value;
    Object.assign(sim.params, params());
    const ordem = ordemSugerida(sim.politica, sim.fila, sim.contexto());
    const assinatura = sim.politica + ordem.map((t) => t.id).join(',');
    if (assinatura === assinaturaFila) return;
    assinaturaFila = assinatura;

    grupoFila.clear();
    ordem.forEach((t, k) => {
      const p = posEndereco(t.endereco);
      const fantasma = M3.criarFantasma(COR_CURVA[t.material.curva]);
      fantasma.position.set(p.x, p.y, p.z);
      const num = M3.etiqueta(String(k + 1), 1.1, { redonda: true, bg: k === 0 ? '#2f6fed' : 'rgba(20,30,50,.9)' });
      num.position.set(p.x, p.y + 2.2, p.z);
      grupoFila.add(fantasma, num);
    });

    $('filaLista').innerHTML = ordem.length
      ? ordem.map((t, k) =>
          `<div class="item${k === 0 ? ' prox' : ''}"><b>${k + 1}</b><span class="tag ${t.material.curva}">${t.material.curva}</span>` +
          `<span class="cod">${t.material.codigo}</span><span class="peq">${t.endereco.rua} · pos ${t.endereco.posicao} · nív ${t.endereco.nivel}</span></div>`
        ).join('')
      : '<span class="peq">sem tarefas na fila</span>';
    $('filaTotal').textContent = ordem.length;
  }

  function atualizarPainel() {
    ['w1', 'w2', 'w3'].forEach((k) => ($(k + 'v').textContent = (+$(k).value).toFixed(2)));
    const m = sim.metricas();
    const esperando = sim.ops.filter((o) => o.esperando).length;
    $('kTempo').textContent = sim.t.toFixed(0) + ' s';
    $('kConc').textContent = m.concluidas + '/' + sim.totalTarefas;
    $('kEsp').textContent = esperando;
    $('kEsp').classList.toggle('alerta', esperando > 0);
    $('kBloq').textContent = m.bloqueios;
    $('kEspTotal').textContent = m.esperaBloqueio + ' s';
    $('kDist').textContent = m.distancia + ' m';
    $('barra').style.width = (sim.totalTarefas ? (100 * m.concluidas) / sim.totalTarefas : 0) + '%';
    $('fim').style.display = sim.terminou() ? 'block' : 'none';
  }

  // Roda o mesmo cenário nas duas políticas, sem animação, e compara.
  function compararPoliticas() {
    const tarefas = cenarioAtual();
    const roda = (politica) =>
      new Simulador({ layout: LAYOUT, tarefas, politica, params: params(), nOperadores: +$('nOps').value }).executar();
    const a = roda('chegada');
    const b = roda('algoritmo');
    const linhas = [
      ['Espera por bloqueio (s)', 'esperaBloqueio'],
      ['Bloqueios (nº)', 'bloqueios'],
      ['Distância (m)', 'distancia'],
      ['Tempo total (s)', 'tempoTotal'],
      ['Ciclo médio (s)', 'cicloMedio'],
      ['Ciclo médio curva A (s)', 'cicloMedioCurvaA'],
    ];
    $('resultado').innerHTML =
      '<hr><h3>Comparação (mesmo cenário)</h3><table><tr><th></th><th>Chegada</th><th>Algoritmo</th><th>Var.</th></tr>' +
      linhas.map(([nome, k]) => {
        const var_ = a[k] ? ((b[k] - a[k]) / a[k]) * 100 : 0;
        const cls = var_ < 0 ? 'bom' : var_ > 0 ? 'ruim' : '';
        return `<tr><td>${nome}</td><td>${a[k]}</td><td>${b[k]}</td><td class="${cls}">${var_.toFixed(0)}%</td></tr>`;
      }).join('') + '</table><p class="peq">Variação negativa = o algoritmo melhorou.</p>';
  }

  // ---------- eventos ----------
  $('reiniciar').onclick = novaSimulacao;
  $('pausar').onclick = () => { pausado = !pausado; $('pausar').textContent = pausado ? 'Continuar' : 'Pausar'; };
  $('comparar').onclick = compararPoliticas;
  document.querySelectorAll('[data-cam]').forEach((b) => (b.onclick = () => irPara(b.dataset.cam)));
  ['politica', 'w1', 'w2', 'w3'].forEach((id) => $(id).addEventListener('input', () => { assinaturaFila = ''; }));
  ['nOps', 'nTarefas', 'semente'].forEach((id) => $(id).addEventListener('change', novaSimulacao));
  $('filaToggle').onclick = () => { grupoFila.visible = !grupoFila.visible; $('filaToggle').classList.toggle('ativo', grupoFila.visible); };

  redimensionar();
  posicionarCamera();
  novaSimulacao();
  // ?avancar=N adianta a simulação em N segundos (útil para conferir o visual no meio da operação)
  const avancar = +(new URLSearchParams(location.search).get('avancar') || 0);
  for (let s = 0; s < avancar; s += PASSO) sim.step(PASSO);
  const camInicial = new URLSearchParams(location.search).get('cam');
  if (camInicial && PRESETS[camInicial]) { irPara(camInicial); Object.assign(orb, PRESETS[camInicial]); alvo.set(...PRESETS[camInicial].alvo); meta = null; posicionarCamera(); }

  const seguir = +(new URLSearchParams(location.search).get('seguir') || 0); // depuração: câmera acompanha a empilhadeira N
  if (seguir) { orb.raio = 12; orb.phi = 1.0; orb.theta = 0.5; }

  // ---------- modo apresentação: ?tour=1 (sem painéis, câmera em passeio) ----------
  const URLP = new URLSearchParams(location.search);
  const tour = URLP.get('tour') === '1';
  const ROTEIRO = [
    { theta: 0, phi: 0.95, raio: 58, alvo: [-22, 0, 20], v: 0.05 },
    { theta: 0.55, phi: 0.75, raio: 44, alvo: [-22, 0, 22], v: 0.04 },
    { theta: 0.35, phi: 1.0, raio: 27, alvo: [-22, 0, 5], v: 0.03 },
    { theta: -0.3, phi: 1.2, raio: 22, alvo: [-18, 1, 22], v: -0.04 },
    { theta: 0, phi: 0.25, raio: 70, alvo: [-22, 0, 19], v: 0.06 },
    { theta: -0.8, phi: 0.85, raio: 48, alvo: [-22, 0, 20], v: 0.05 },
  ];
  let tTour = 0, kf = 0;
  const kfFixo = URLP.get('kf'); // ?kf=N congela o ângulo N do roteiro (usado para gerar imagens)
  if (kfFixo !== null) kf = +kfFixo % ROTEIRO.length;
  if (tour) {
    document.body.classList.add('tour');
    kCam = 0.03;
    if (URLP.get('politica')) $('politica').value = URLP.get('politica');
    if (URLP.get('vel')) $('velocidade').value = URLP.get('vel');
    novaSimulacao();
    const kf0 = ROTEIRO[kf]; Object.assign(orb, kf0); alvo.set(...kf0.alvo); posicionarCamera();
  }
  window.addEventListener('message', (e) => { if (e.data === 'reiniciar') { novaSimulacao(); kf = 0; tTour = 0; } });

  let ultimo = performance.now();
  let contador = 0;
  const acumuladoReal = () => performance.now() / 1000;
  function animar(agora) {
    requestAnimationFrame(animar);
    const dtReal = Math.min((agora - ultimo) / 1000, 0.1);
    ultimo = agora;
    let dtSim = 0;
    if (!pausado) {
      dtSim = dtReal * +$('velocidade').value;
      acumulado += dtSim;
      while (acumulado >= PASSO) { sim.step(PASSO); acumulado -= PASSO; }
    }
    if (tour) {
      if (kfFixo === null) tTour += dtReal;
      if (kfFixo === null && tTour > 7) { tTour = 0; kf = (kf + 1) % ROTEIRO.length; }
      const f = ROTEIRO[kf];
      meta = { theta: f.theta + tTour * f.v, phi: f.phi, raio: f.raio - tTour * 0.4, alvo: new THREE.Vector3(...f.alvo) };
      if (kfFixo === null && sim.terminou()) { if (!sim.__fimEm) sim.__fimEm = acumuladoReal(); else if (acumuladoReal() - sim.__fimEm > 4) novaSimulacao(); }
    }
    animarCamera();
    if (seguir && sim.ops[seguir - 1]) { const o = sim.ops[seguir - 1]; alvo.set(-o.x, 1, o.z); posicionarCamera(); }
    atualizarCena(Math.max(dtSim, dtReal), agora / 1000);
    atualizarFila();
    if (contador++ % 6 === 0) atualizarPainel();
    renderer.render(cena, camera);
  }
  requestAnimationFrame(animar);
  window.__rotas = { irPara, orb }; // útil para depurar no console
})();
