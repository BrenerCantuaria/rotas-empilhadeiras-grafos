// Modelos 3D do site (somente visual, não afeta o algoritmo).
// Convenção: `mundo` é espelhado em x (R1 à esquerda na tela); tudo que tem TEXTO vai em `fixo`
// (sem espelho), com x negado por `fx`. Unidades em metros. Exporta em globalThis.Rotas3D.
(function (root) {
  const THREE = root.THREE;
  const PI = Math.PI;
  const fx = (x) => -x;

  // ---------- cores e materiais ----------
  // r128 não converte cores sRGB sozinho: convertemos para linear e a saída do renderer é sRGB.
  const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
  const setCor = (material, hex) => material.color.copy(lin(hex));
  const _mats = {};
  function mat(hex, o) {
    o = o || {};
    const k = hex + '|' + JSON.stringify(o);
    if (!_mats[k]) _mats[k] = new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.65, metalness: 0.05 }, o));
    return _mats[k];
  }
  function bloco(pai, w, h, d, material, x, y, z, sombra) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set(x, y, z);
    m.castShadow = sombra !== false;
    m.receiveShadow = true;
    if (pai) pai.add(m);
    return m;
  }
  function cilindro(pai, r, h, material, x, y, z, rotZ, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 20), material);
    m.position.set(x, y, z);
    if (rotZ) m.rotation.z = PI / 2;
    m.castShadow = true;
    m.receiveShadow = true;
    if (pai) pai.add(m);
    return m;
  }

  // ---------- texturas desenhadas em canvas ----------
  function textura(w, h, desenhar) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    desenhar(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  const _tex = {};
  function texturaTexto(texto, aspecto, o) {
    o = Object.assign({ bg: '#1f3a6b', fg: '#ffffff', borda: null, transp: false, peso: 700 }, o || {});
    const k = texto + '|' + aspecto + '|' + JSON.stringify(o);
    if (_tex[k]) return _tex[k];
    const ch = 128, cw = Math.round(ch * aspecto);
    return (_tex[k] = textura(cw, ch, (g) => {
      if (!o.transp) { g.fillStyle = o.bg; g.fillRect(0, 0, cw, ch); }
      if (o.borda) { g.strokeStyle = o.borda; g.lineWidth = ch * 0.07; g.strokeRect(ch * 0.04, ch * 0.04, cw - ch * 0.08, ch * 0.92); }
      g.fillStyle = o.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = ch * 0.58;
      const fonte = () => (g.font = o.peso + ' ' + fs + 'px "Segoe UI", system-ui, sans-serif');
      fonte();
      while (g.measureText(texto).width > cw * 0.88 && fs > 8) { fs -= 2; fonte(); }
      g.fillText(texto, cw / 2, ch / 2 + fs * 0.04);
    }));
  }
  const _geomPlano = {};
  const plano = (w, h) => _geomPlano[w + 'x' + h] || (_geomPlano[w + 'x' + h] = new THREE.PlaneGeometry(w, h));

  // Placa vertical com texto, de frente para o lado -z (câmera padrão). rotY gira a placa.
  function placa(fixo, texto, w, h, x, y, z, rotY, o) {
    const m = new THREE.Mesh(plano(w, h), new THREE.MeshBasicMaterial({ map: texturaTexto(texto, w / h, o) }));
    m.position.set(fx(x), y, z);
    m.rotation.y = rotY === undefined ? PI : rotY;
    fixo.add(m);
    return m;
  }
  // Texto pintado no piso (legível para quem olha do lado -z).
  function decalPiso(fixo, texto, w, d, x, z, o) {
    const m = new THREE.Mesh(plano(w, d), new THREE.MeshBasicMaterial({
      map: texturaTexto(texto, w / d, Object.assign({ transp: true, fg: '#ffffff' }, o || {})), transparent: true, depthWrite: false,
    }));
    m.rotation.set(-PI / 2, 0, PI);
    m.position.set(fx(x), 0.035, z);
    fixo.add(m);
    return m;
  }
  // Faixa/retângulo liso pintado no piso (em mundo; sem texto).
  function faixa(mundo, x0, z0, x1, z1, hex, y, opac) {
    const m = new THREE.Mesh(plano(Math.abs(x1 - x0), Math.abs(z1 - z0)), new THREE.MeshBasicMaterial({
      color: lin(hex), transparent: opac !== undefined, opacity: opac === undefined ? 1 : opac, depthWrite: false,
    }));
    m.rotation.x = -PI / 2;
    m.position.set((x0 + x1) / 2, y || 0.02, (z0 + z1) / 2);
    mundo.add(m);
    return m;
  }
  function texturaAlerta() {
    return textura(256, 64, (g, w, h) => {
      g.fillStyle = '#f2c200'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#17191d';
      for (let x = -h; x < w + h; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0); g.fill(); }
    });
  }
  function texturaPiso(w, d) {
    const ppm = 38;
    return textura(Math.round(w * ppm), Math.round(d * ppm), (g, cw, ch) => {
      g.fillStyle = '#a9aeb5'; g.fillRect(0, 0, cw, ch);
      // manchas suaves de concreto
      for (let i = 0; i < 260; i++) {
        const r = 30 + Math.random() * 140;
        const x = Math.random() * cw, y = Math.random() * ch;
        const gg = g.createRadialGradient(x, y, 0, x, y, r);
        gg.addColorStop(0, 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '60,66,74') + ',0.06)');
        gg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gg; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 9000; i++) { g.fillStyle = 'rgba(40,44,52,' + (Math.random() * 0.07) + ')'; g.fillRect(Math.random() * cw, Math.random() * ch, 2, 2); }
      // juntas de dilatação a cada 6 m
      g.strokeStyle = 'rgba(52,58,68,.55)'; g.lineWidth = 2;
      for (let x = 0; x <= cw; x += 6 * ppm) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ch); g.stroke(); }
      for (let y = 0; y <= ch; y += 6 * ppm) { g.beginPath(); g.moveTo(0, y); g.lineTo(cw, y); g.stroke(); }
    });
  }
  function texturaPorta() {
    return textura(128, 256, (g, w, h) => {
      g.fillStyle = '#c9ced6'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) { g.fillStyle = y % 32 ? '#b5bbc5' : '#d6dae1'; g.fillRect(0, y, w, 14); g.fillStyle = '#7d8591'; g.fillRect(0, y + 14, w, 2); }
    });
  }

  // ---------- etiquetas (sprites, sempre de frente para a câmera) ----------
  const _cacheEtiq = {};
  function etiqueta(texto, escala, o) {
    o = Object.assign({ bg: 'rgba(15,20,30,.82)', fg: '#ffffff', redonda: false }, o || {});
    const k = texto + JSON.stringify(o);
    if (!_cacheEtiq[k]) {
      const c = document.createElement('canvas');
      c.width = o.redonda ? 128 : 384; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = o.bg;
      if (o.redonda) { g.beginPath(); g.arc(64, 64, 58, 0, 2 * PI); g.fill(); g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke(); }
      else { const r = 40; g.beginPath(); g.moveTo(r, 8); g.arcTo(376, 8, 376, 120, r); g.arcTo(376, 120, 8, 120, r); g.arcTo(8, 120, 8, 8, r); g.arcTo(8, 8, 376, 8, r); g.fill(); }
      g.fillStyle = o.fg; g.font = '700 ' + (o.redonda ? 74 : 64) + 'px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(texto, c.width / 2, 68);
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
      _cacheEtiq[k] = t;
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _cacheEtiq[k], depthTest: false, transparent: true }));
    s.scale.set(escala * (o.redonda ? 1 : 3), escala, 1);
    s.renderOrder = 10;
    return s;
  }

  // ---------- palete com carga ----------
  // Origem na base do palete, 1,8 x 1,8 m, altura ~1,22 m. A cor da curva aparece no filme/capa.
  function criarPalete(corHex) {
    const g = new THREE.Group();
    const madeira = mat(0xb98a55, { roughness: 0.9 });
    const madeira2 = mat(0xa87a48, { roughness: 0.9 });
    [-0.75, 0, 0.75].forEach((x) => bloco(g, 0.18, 0.12, 1.8, madeira2, x, 0.06, 0));
    for (let i = 0; i < 5; i++) bloco(g, 1.8, 0.04, 0.3, madeira, 0, 0.14, -0.75 + i * 0.375);
    const papelao = [mat(0xc9a36b, { roughness: 0.85 }), mat(0xbf9a62, { roughness: 0.85 })];
    for (let c = 0; c < 3; c++) {
      [-0.44, 0.44].forEach((x, j) => bloco(g, 0.86, 0.34, 1.74, papelao[(c + j) % 2], x, 0.34 + c * 0.35, 0));
    }
    const filme = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.08, 1.8),
      new THREE.MeshStandardMaterial({ color: lin(corHex), transparent: true, opacity: 0.42, roughness: 0.2, metalness: 0.1, depthWrite: false })
    );
    filme.position.y = 0.7;
    g.add(filme);
    bloco(g, 1.82, 0.05, 1.82, mat(corHex, { roughness: 0.4 }), 0, 1.22, 0); // capa superior na cor da curva
    bloco(g, 0.5, 0.3, 0.02, mat(0xffffff), 0, 0.7, 0.91, false); // etiqueta
    bloco(g, 0.5, 0.3, 0.02, mat(0xffffff), 0, 0.7, -0.91, false);
    return g;
  }
  // Contorno translúcido do palete na fila (ainda não guardado).
  function criarFantasma(corHex) {
    const g = new THREE.Group();
    const caixa = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 1.8), new THREE.MeshBasicMaterial({ color: lin(corHex), transparent: true, opacity: 0.28, depthWrite: false }));
    caixa.position.y = 0.625;
    const arestas = new THREE.LineSegments(new THREE.EdgesGeometry(caixa.geometry), new THREE.LineBasicMaterial({ color: lin(corHex) }));
    arestas.position.y = 0.625;
    g.add(caixa, arestas);
    return g;
  }

  // ---------- empilhadeira multidirecional ----------
  // Frente = +z. `torre` gira para o lado na hora de guardar; `garfos` sobe/estende; `cargas` = paletes por curva.
  function criarEmpilhadeira(coresCurva) {
    const g = new THREE.Group();
    const acento = new THREE.MeshStandardMaterial({ color: lin(0x2f6fed), roughness: 0.4, metalness: 0.35 });
    const cinza = mat(0x2d323c, { roughness: 0.55, metalness: 0.4 });
    const preto = mat(0x14171c, { roughness: 0.9 });
    const aco = mat(0x9aa3b0, { roughness: 0.3, metalness: 0.85 });
    const amarelo = mat(0xffc400, { roughness: 0.5 });

    bloco(g, 1.32, 0.5, 2.2, acento, 0, 0.5, 0);                // chassi
    bloco(g, 1.36, 0.1, 2.24, cinza, 0, 0.27, 0);               // saia
    bloco(g, 1.34, 0.85, 0.55, cinza, 0, 0.85, -1.0);           // contrapeso
    bloco(g, 1.12, 0.3, 0.9, acento, 0, 0.9, -0.5);             // capô da bateria
    bloco(g, 0.9, 0.04, 0.5, mat(0x1b1e24), 0, 1.06, -0.5);     // tampa
    bloco(g, 0.56, 0.12, 0.5, preto, 0, 0.88, 0.22);            // assento
    bloco(g, 0.56, 0.6, 0.1, preto, 0, 1.2, -0.03);             // encosto
    bloco(g, 0.9, 0.06, 0.6, cinza, 0, 0.78, 0.8);              // piso (pedais)
    // volante
    cilindro(g, 0.02, 0.5, cinza, 0, 1.15, 0.7, false, 8).rotation.x = -0.5;
    const volante = cilindro(g, 0.16, 0.03, preto, 0, 1.4, 0.58, false, 18);
    volante.rotation.x = -0.5;
    // operador (colete refletivo + capacete)
    bloco(g, 0.42, 0.55, 0.28, mat(0xff8a00, { roughness: 0.6 }), 0, 1.45, 0.14);
    bloco(g, 0.42, 0.06, 0.29, mat(0xe8edf2), 0, 1.5, 0.14, false);
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), mat(0xe0a98b));
    cabeca.position.set(0, 1.9, 0.14); cabeca.castShadow = true; g.add(cabeca);
    const capacete = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 8, 0, 2 * PI, 0, PI / 2), mat(0xffd200));
    capacete.position.set(0, 1.93, 0.14); capacete.castShadow = true; g.add(capacete);
    // proteção superior
    [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.75], [0.6, 0.75]].forEach(([x, z]) => bloco(g, 0.06, 1.35, 0.06, cinza, x, 1.45, z));
    bloco(g, 1.32, 0.06, 1.2, cinza, 0, 2.15, 0.2);
    for (let i = 0; i < 5; i++) bloco(g, 1.3, 0.04, 0.05, aco, 0, 2.19, -0.28 + i * 0.25, false);
    // girofle
    const farolMat = new THREE.MeshStandardMaterial({ color: lin(0xff9500), emissive: lin(0xff9500), emissiveIntensity: 0.6, roughness: 0.3 });
    const farol = cilindro(g, 0.08, 0.14, farolMat, 0, 2.28, -0.3, false, 14);
    farol.castShadow = false;
    // rodas
    [[0.72, 0.38, 0.7], [-0.72, 0.38, 0.7], [0.66, 0.3, -0.85], [-0.66, 0.3, -0.85]].forEach(([x, r, z]) => {
      cilindro(g, r, 0.24, preto, x, r, z, true, 22);
      cilindro(g, r * 0.5, 0.26, aco, x, r, z, true, 16).castShadow = false;
    });
    // torre + garfos
    const torre = new THREE.Group();
    g.add(torre);
    const mastro = new THREE.Group();
    mastro.position.z = 1.2;
    torre.add(mastro);
    [-0.45, 0.45].forEach((x) => bloco(mastro, 0.1, 4.5, 0.14, cinza, x, 2.25, 0));
    [0.4, 2.2, 4.45].forEach((y) => bloco(mastro, 1.0, 0.1, 0.12, cinza, 0, y, 0));
    bloco(mastro, 0.1, 4.2, 0.1, aco, 0, 2.2, 0.1, false);
    const garfos = new THREE.Group();
    garfos.position.set(0, 0.2, 1.3);
    torre.add(garfos);
    bloco(garfos, 1.1, 0.8, 0.06, cinza, 0, 0.4, -0.05);
    bloco(garfos, 1.1, 0.06, 0.1, amarelo, 0, 0.82, -0.05, false);
    [-0.375, 0.375].forEach((x) => bloco(garfos, 0.14, 0.07, 1.7, aco, x, 0.035, 0.85));
    const cargas = {};
    Object.keys(coresCurva).forEach((k) => {
      const p = criarPalete(coresCurva[k]);
      p.position.set(0, 0.07, 0.95);
      p.visible = false;
      garfos.add(p);
      cargas[k] = p;
    });
    return { grupo: g, acento, torre, garfos, cargas, farolMat, farol };
  }

  // ---------- racks porta-paletes ----------
  const ALT_NIVEL = 1.6;
  const alturaNivel = (n) => 0.2 + (n - 1) * ALT_NIVEL; // topo da viga do nível n (base do palete)
  function instanciar(pai, geom, material, itens) {
    const im = new THREE.InstancedMesh(geom, material, itens.length);
    const d = new THREE.Object3D();
    itens.forEach((it, i) => {
      d.position.set(it.x, it.y, it.z);
      d.rotation.set(0, 0, it.rz || 0);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    });
    im.castShadow = true; im.receiveShadow = true;
    pai.add(im);
    return im;
  }
  function criarRacks(L, mundo, fixo) {
    const nP = L.posicoesPorRua, passo = L.passoPosicao, z0 = L.ruaInicioZ;
    const postes = [], horiz = [], diag = [], vigas = [], guardas = [];
    const dxIn = 1.4, dxOut = 3.4, larg = dxOut - dxIn;
    const niveis = [0.5, 2.1, 3.7, 5.2];
    for (const rua of L.ruas) {
      for (const lado of [-1, 1]) {
        for (let f = 0; f <= nP; f++) {
          const z = z0 + (f - 0.5) * passo;
          [dxIn + 0.06, dxOut - 0.06].forEach((dx) => postes.push({ x: rua.x + lado * dx, y: 2.65, z }));
          guardas.push({ x: rua.x + lado * (dxIn + 0.06), y: 0.22, z });
          niveis.forEach((y) => horiz.push({ x: rua.x + lado * (dxIn + larg / 2), y, z }));
          for (let k = 0; k < 3; k++) {
            const y0 = niveis[k], y1 = niveis[k + 1];
            diag.push({ x: rua.x + lado * (dxIn + larg / 2), y: (y0 + y1) / 2, z, rz: (k % 2 ? 1 : -1) * Math.atan2(y1 - y0, larg - 0.12), comp: Math.hypot(y1 - y0, larg - 0.12) });
          }
        }
        for (let p = 1; p <= nP; p++) {
          for (let n = 1; n <= 3; n++) {
            [dxIn + 0.16, dxOut - 0.16].forEach((dx) => vigas.push({ x: rua.x + lado * dx, y: alturaNivel(n) - 0.07, z: z0 + (p - 1) * passo }));
          }
        }
        // placas de endereço na viga de cada nível (leitura de dentro da corredor)
        for (let p = 1; p <= nP; p++) {
          for (let n = 1; n <= 3; n++) {
            const m = new THREE.Mesh(plano(1.0, 0.24), new THREE.MeshBasicMaterial({ map: texturaTexto('P' + p + ' · N' + n, 1.0 / 0.24, { bg: '#f4f6f9', fg: '#17325c', borda: '#17325c', peso: 700 }) }));
            m.position.set(fx(rua.x + lado * (dxIn + 0.2)), alturaNivel(n) - 0.07, z0 + (p - 1) * passo);
            m.rotation.y = lado === 1 ? PI / 2 : -PI / 2;
            fixo.add(m);
          }
        }
      }
    }
    instanciar(mundo, new THREE.BoxGeometry(0.1, 5.3, 0.12), mat(0x1d4fa8, { roughness: 0.45, metalness: 0.4 }), postes);
    instanciar(mundo, new THREE.BoxGeometry(larg - 0.1, 0.05, 0.05), mat(0x1d4fa8, { roughness: 0.45, metalness: 0.4 }), horiz);
    // diagonais: comprimento varia, então uma instância por escala
    const geoDiag = new THREE.BoxGeometry(0.04, 1, 0.04);
    const imD = new THREE.InstancedMesh(geoDiag, mat(0x1d4fa8, { roughness: 0.45, metalness: 0.4 }), diag.length);
    const d = new THREE.Object3D();
    diag.forEach((it, i) => { d.position.set(it.x, it.y, it.z); d.rotation.set(0, 0, it.rz + PI / 2); d.scale.set(1, it.comp, 1); d.updateMatrix(); imD.setMatrixAt(i, d.matrix); });
    imD.castShadow = true; mundo.add(imD);
    instanciar(mundo, new THREE.BoxGeometry(0.08, 0.14, passo - 0.12), mat(0xf26b1d, { roughness: 0.4, metalness: 0.3 }), vigas);
    instanciar(mundo, new THREE.BoxGeometry(0.24, 0.44, 0.3), mat(0xf2c200, { roughness: 0.5 }), guardas);
  }

  // ---------- galpão ----------
  function criarGalpao(L, mundo, fixo, luzes) {
    const X0 = -5, X1 = 49, Z0 = -5, Z1 = 44, H = 9;
    const W = X1 - X0, D = Z1 - Z0, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    const recX = L.recebimento.x;

    // terreno e pátio externo
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), mat(0x8e9a8a, { roughness: 1 }));
    chao.rotation.x = -PI / 2; chao.position.set(cx, -0.08, cz); chao.receiveShadow = true; mundo.add(chao);
    const patio = bloco(mundo, 30, 0.1, 22, mat(0x4a4f57, { roughness: 0.95 }), recX, -0.03, Z0 - 11.5);
    patio.castShadow = false;
    [-9, -3, 3, 9].forEach((dx) => faixa(mundo, recX + dx - 0.06, Z0 - 21, recX + dx + 0.06, Z0 - 2, 0xe8e8e8, 0.03));

    // piso de concreto
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: texturaPiso(W, D), roughness: 0.55, metalness: 0.05 }));
    piso.rotation.x = -PI / 2; piso.position.set(cx, 0, cz); piso.receiveShadow = true; mundo.add(piso);

    // paredes (parede das docas com aberturas)
    const parede = mat(0xe3e7ed, { roughness: 0.9 });
    const rodape = mat(0x27467f, { roughness: 0.7 });
    const portas = [recX - 6, recX, recX + 6];
    const LP = 3.8, HP = 4.4;
    let xi = X0;
    const cortes = portas.map((x) => [x - LP / 2, x + LP / 2]);
    // a parede das docas é baixa (corte) para não esconder o recebimento da câmera padrão
    const HD = 5.4;
    cortes.forEach(([a, b]) => { bloco(mundo, a - xi, HD, 0.4, parede, (xi + a) / 2, HD / 2, Z0); bloco(mundo, a - xi, 1.2, 0.46, rodape, (xi + a) / 2, 0.6, Z0, false); xi = b; });
    bloco(mundo, X1 - xi, HD, 0.4, parede, (xi + X1) / 2, HD / 2, Z0);
    bloco(mundo, X1 - xi, 1.2, 0.46, rodape, (xi + X1) / 2, 0.6, Z0, false);
    cortes.forEach(([a, b]) => bloco(mundo, b - a, HD - HP, 0.4, parede, (a + b) / 2, HP + (HD - HP) / 2, Z0));
    [[Z1, 0.46], [X0, 0], [X1, 0]].forEach(([v, esp], i) => {
      if (i === 0) { bloco(mundo, W, H, 0.4, parede, cx, H / 2, Z1); bloco(mundo, W, 1.2, 0.46, rodape, cx, 0.6, Z1, false); }
      else { bloco(mundo, 0.4, H, D, parede, v, H / 2, cz); bloco(mundo, 0.46, 1.2, D, rodape, v, 0.6, cz, false); }
      void esp;
    });
    // faixa de cobertura (viga superior) para dar acabamento
    bloco(mundo, W + 0.6, 0.3, 0.7, mat(0x39414f), cx, HD + 0.1, Z0, false);
    bloco(mundo, W + 0.6, 0.35, 0.7, mat(0x39414f), cx, H + 0.1, Z1, false);
    bloco(mundo, 0.7, 0.35, D, mat(0x39414f), X0, H + 0.1, cz, false);
    bloco(mundo, 0.7, 0.35, D, mat(0x39414f), X1, H + 0.1, cz, false);
    placa(fixo, 'CENTRO DE DISTRIBUIÇÃO', 14, 1.6, cx, 6.2, Z1 - 0.3, PI, { bg: '#27467f', fg: '#ffffff', borda: '#ffffff' });
    placa(fixo, 'SAÍDA DE EMERGÊNCIA', 2.4, 0.6, X1 - 0.3, 3.2, 8, PI / 2, { bg: '#0c8b4a', fg: '#ffffff' });
    placa(fixo, 'SAÍDA DE EMERGÊNCIA', 2.4, 0.6, X0 + 0.3, 3.2, 30, -PI / 2, { bg: '#0c8b4a', fg: '#ffffff' });

    // docas
    const texPorta = texturaPorta();
    portas.forEach((x, i) => {
      bloco(mundo, LP + 0.5, 0.25, 0.7, mat(0xf2c200), x, HP + 0.1, Z0 + 0.0, false);
      [-1, 1].forEach((s) => bloco(mundo, 0.25, HP, 0.6, mat(0xf2c200), x + s * (LP / 2 + 0.05), HP / 2, Z0, false));
      const aberta = i === 1;
      const alt = aberta ? 0.9 : HP - 0.05;
      const folha = new THREE.Mesh(new THREE.BoxGeometry(LP - 0.1, alt, 0.12), new THREE.MeshStandardMaterial({ map: texPorta, roughness: 0.5, metalness: 0.4 }));
      folha.position.set(x, HP - alt / 2, Z0); folha.castShadow = true; mundo.add(folha);
      bloco(mundo, 0.5, 0.5, 0.35, mat(0x111111), x - 1.4, 0.7, Z0 - 0.45, false);
      bloco(mundo, 0.5, 0.5, 0.35, mat(0x111111), x + 1.4, 0.7, Z0 - 0.45, false);
      bloco(mundo, LP, 0.12, 1.2, mat(0x6c7482, { metalness: 0.6 }), x, 0.06, Z0 - 0.7, false); // plataforma niveladora
      placa(fixo, 'D' + (i + 1), 0.9, 0.5, x, HP + 0.5, Z0 - 0.3, PI, { bg: '#27467f', fg: '#ffffff' });
      const sem = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: lin(aberta ? 0x2ee06f : 0xff3b30) }));
      sem.position.set(x + 2.2, 3.2, Z0 + 0.42); mundo.add(sem);
    });
    // carreta na doca 2
    (function () {
      const x = portas[1];
      const branco = mat(0xf3f5f8, { roughness: 0.5 });
      const car = new THREE.Group();
      bloco(car, 2.6, 0.2, 13.5, mat(0x30343b), 0, 1.0, -12.25);
      bloco(car, 0.1, 2.9, 13.5, branco, -1.25, 2.5, -12.25);
      bloco(car, 0.1, 2.9, 13.5, branco, 1.25, 2.5, -12.25);
      bloco(car, 2.6, 0.12, 13.5, branco, 0, 4.0, -12.25);
      bloco(car, 2.6, 2.9, 0.12, branco, 0, 2.5, -19.0);
      bloco(car, 2.0, 0.6, 0.02, mat(0x27467f), 1.31, 3.3, -12.25, false).rotation.y = PI / 2;
      [-17.2, -16.0, -14.8].forEach((z) => [-1.05, 1.05].forEach((s) => { cilindro(car, 0.5, 0.3, mat(0x14171c), s, 0.5, z, true); cilindro(car, 0.25, 0.32, mat(0x9aa3b0, { metalness: 0.8 }), s, 0.5, z, true); }));
      bloco(car, 2.5, 2.8, 2.6, mat(0xd7261e), 0, 2.2, -21.5);
      bloco(car, 2.3, 1.1, 0.1, mat(0x7fb7e6, { metalness: 0.5, roughness: 0.1 }), 0, 3.0, -22.8, false);
      bloco(car, 2.5, 1.0, 1.2, mat(0xd7261e), 0, 1.3, -23.3);
      [-21.6, -23.4].forEach((z) => [-1.05, 1.05].forEach((s) => cilindro(car, 0.5, 0.3, mat(0x14171c), s, 0.5, z, true)));
      car.position.set(x, 0, Z0 - 0.2);
      mundo.add(car);
    })();

    // zona de recebimento pintada
    faixa(mundo, recX - 8, -3.5, recX + 8, 4.5, 0x3d5f9c, 0.015, 0.55);
    [[recX - 8, -3.5, recX + 8, -3.35], [recX - 8, 4.35, recX + 8, 4.5], [recX - 8, -3.5, recX - 7.85, 4.5], [recX + 7.85, -3.5, recX + 8, 4.5]].forEach((r) => faixa(mundo, r[0], r[1], r[2], r[3], 0xf2c200, 0.03));
    decalPiso(fixo, 'RECEBIMENTO', 9, 1.4, recX, 2.4, { fg: '#fff3b0' });

    // travessa T1 e sinalização
    const t1z = L.travessaZ;
    faixa(mundo, 1, t1z - 1.5, 43, t1z - 1.38, 0xf2c200, 0.03);
    faixa(mundo, 1, t1z + 1.38, 43, t1z + 1.5, 0xf2c200, 0.03);
    [8, 16, 28, 36].forEach((x) => decalPiso(fixo, '◄  ►', 2.4, 0.7, x, t1z, { fg: '#fff3b0' }));
    decalPiso(fixo, 'T1', 1.6, 0.8, 3, t1z, { fg: '#fff3b0' });
    // boca de cada rua: faixa de alerta + sinalização suspensa
    const texAlerta = texturaAlerta();
    for (const rua of L.ruas) {
      const m = new THREE.Mesh(plano(2.6, 0.7), new THREE.MeshBasicMaterial({ map: texAlerta }));
      m.rotation.x = -PI / 2; m.position.set(rua.x, 0.03, L.ruaInicioZ - 1.9); mundo.add(m);
      [-1.45, 1.45].forEach((s) => {
        bloco(mundo, 0.22, 1.0, 0.22, mat(0xf2c200), rua.x + s, 0.5, L.ruaInicioZ - 1.9);
        bloco(mundo, 0.23, 0.18, 0.23, mat(0x17191d), rua.x + s, 0.7, L.ruaInicioZ - 1.9, false);
        bloco(mundo, 0.1, 6.2, 0.1, mat(0x39414f), rua.x + s * 1.2, 3.1, L.ruaInicioZ - 3.3, false);
      });
      bloco(mundo, 3.4, 0.1, 0.1, mat(0x39414f), rua.x, 6.2, L.ruaInicioZ - 3.3, false);
      placa(fixo, rua.id + ' · ' + rua.deposito, 3.3, 0.9, rua.x, 5.6, L.ruaInicioZ - 3.4, PI, { bg: '#17325c', fg: '#ffffff', borda: '#ffc400' });
      decalPiso(fixo, rua.id, 1.8, 0.7, rua.x, L.ruaInicioZ - 3.6, { fg: '#fff3b0' });
    }

    // corredor de pedestres (verde) junto à parede esquerda
    faixa(mundo, X0 + 0.5, -3, X0 + 2.5, Z1 - 1, 0x1e8a4c, 0.012, 0.55);
    faixa(mundo, X0 + 0.5, -3, X0 + 0.62, Z1 - 1, 0xffffff, 0.02);
    faixa(mundo, X0 + 2.38, -3, X0 + 2.5, Z1 - 1, 0xffffff, 0.02);
    decalPiso(fixo, 'PEDESTRES', 5, 0.8, X0 + 1.5, 20, {}).rotation.z = PI / 2 + PI;

    // colunas ao longo das paredes laterais, com protetor, extintor e luminária
    const coluna = mat(0xcfd5de, { roughness: 0.6, metalness: 0.2 });
    [X0 + 0.6, X1 - 0.6].forEach((x, ix) => [4, 16, 28, 40].forEach((z) => {
      bloco(mundo, 0.5, H, 0.5, coluna, x, H / 2, z);
      bloco(mundo, 0.62, 1.1, 0.62, mat(0xf2c200), x, 0.55, z, false);
      const ext = cilindro(mundo, 0.1, 0.5, mat(0xd7261e), x + (ix ? -0.35 : 0.35), 1.3, z, false, 12);
      ext.castShadow = false;
      bloco(mundo, 0.45, 0.45, 0.05, mat(0xd7261e), x + (ix ? -0.3 : 0.3), 2.1, z, false);
    }));
    // luminárias penduradas (emissivas) acima dos corredores
    const lum = new THREE.MeshBasicMaterial({ color: lin(0xfff6d8) });
    L.ruas.forEach((rua) => [18, 30].forEach((z) => {
      bloco(mundo, 0.06, 1.2, 0.06, mat(0x39414f), rua.x, 8.4, z, false);
      const l = bloco(mundo, 3.2, 0.12, 0.5, lum, rua.x, 7.75, z, false);
      l.castShadow = false;
    }));
    void luzes;

    // cabine de controle (vidro) no canto esquerdo
    (function () {
      const x = 2.6, z = 4;
      bloco(mundo, 5, 0.25, 5, mat(0x39414f), x, 0.13, z);
      const vidro = new THREE.MeshStandardMaterial({ color: lin(0x9ecbf0), transparent: true, opacity: 0.32, roughness: 0.05, metalness: 0.3, depthWrite: false });
      [[0, -2.4, 5, 0.06], [0, 2.4, 5, 0.06]].forEach(([dx, dz, w, e]) => bloco(mundo, w, 2.8, e, vidro, x + dx, 1.9, z + dz, false));
      [[-2.4, 0], [2.4, 0]].forEach(([dx]) => bloco(mundo, 0.06, 2.8, 5, vidro, x + dx, 1.9, z, false));
      [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]].forEach(([dx, dz]) => bloco(mundo, 0.14, 3.0, 0.14, mat(0x39414f), x + dx, 1.8, z + dz));
      bloco(mundo, 5.2, 0.2, 5.2, mat(0xe3e7ed), x, 3.4, z);
      bloco(mundo, 1.6, 0.08, 0.8, mat(0x6d4c2f), x, 1.05, z + 1.4);        // mesa
      bloco(mundo, 0.7, 0.45, 0.04, mat(0x111111), x, 1.45, z + 1.5, false); // monitor
      placa(fixo, 'CONTROLE', 3, 0.6, x, 3.9, z - 2.7, PI, { bg: '#17325c', fg: '#ffffff' });
    })();

    // área de carga de baterias (canto direito)
    (function () {
      const x = 42, z = 2;
      faixa(mundo, x - 4, z - 4, x + 4, z + 4, 0x1e8a4c, 0.012, 0.35);
      const alerta = [[x - 4, z - 4, x + 4, z - 3.9], [x - 4, z + 3.9, x + 4, z + 4], [x - 4, z - 4, x - 3.9, z + 4], [x + 3.9, z - 4, x + 4, z + 4]];
      alerta.forEach((r) => faixa(mundo, r[0], r[1], r[2], r[3], 0xf2c200, 0.03));
      [-2, 2].forEach((dx) => {
        bloco(mundo, 1.0, 1.9, 0.6, mat(0x3b4350), x + dx, 0.95, z + 3.3);
        bloco(mundo, 0.6, 0.35, 0.04, mat(0x2ee06f, { emissive: lin(0x2ee06f), emissiveIntensity: 0.6 }), x + dx, 1.5, z + 2.98, false);
        bloco(mundo, 0.06, 0.06, 2.0, mat(0x111111), x + dx + 0.3, 0.3, z + 2.1, false);
      });
      decalPiso(fixo, 'CARGA DE BATERIAS', 6, 0.8, x, z - 2.9, { fg: '#e9ffe9' });
    })();

    // pilhas de paletes vazios e fardos perto do recebimento
    [[recX - 12.5, 6.5], [recX - 12.5, 9], [recX + 12.5, 6.5]].forEach(([x, z], i) => {
      for (let k = 0; k < 5 - (i % 2); k++) {
        bloco(mundo, 1.8, 0.16, 1.8, mat(0xb98a55, { roughness: 0.9 }), x, 0.08 + k * 0.16, z);
      }
    });
  }

  root.Rotas3D = { fx, lin, setCor, mat, bloco, criarPalete, criarFantasma, criarEmpilhadeira, criarRacks, criarGalpao, etiqueta, alturaNivel };
})(typeof globalThis !== 'undefined' ? globalThis : this);
