// Gera apresentacao/resultados_dados.js rodando o simulador (leva cerca de 1 minuto).
// Rode de novo sempre que mudar o algoritmo, o layout ou os cenários:
//   node apresentacao/gerar_dados.js
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..');
const R = Object.assign({},
  require(path.join(raiz, 'dados/layout.js')),
  require(path.join(raiz, 'dados/materiais.js')),
  require(path.join(raiz, 'simulacao/simulador.js')));
const { calcularCenarios } = require('./cenarios.js');
const t0 = Date.now();
const dados = calcularCenarios(R);
fs.writeFileSync(path.join(__dirname, 'resultados_dados.js'),
  '// GERADO por gerar_dados.js a partir do simulador. Não edite à mão.\nglobalThis.ResultadosDados = ' + JSON.stringify(dados) + ';\n');
console.log('ok em', ((Date.now() - t0) / 1000).toFixed(1), 's');
