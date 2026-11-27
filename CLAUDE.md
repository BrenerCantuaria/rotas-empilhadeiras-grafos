# CLAUDE.md

Projeto de extensão: **rota operacional e ordem de prioridade de empilhadeiras com base em grafos dinâmicos**. Autor: Márcio Brener Cantuária Santos (Marcio), engenheiro mecânico, inglês básico: **comentários, explicações e respostas em português**. Ao guiar o Marcio por várias telas/ferramentas, passe **uma etapa por vez** e espere a confirmação.

O contexto completo (problema, decisões, suposições, resultados, próximos passos) está em [contexto_projeto.md](contexto_projeto.md). Leia-o antes de mudar o algoritmo; este arquivo só resume a estrutura do código.

## Ideia central

- **O núcleo é o algoritmo, e o produto é o backend** (FastAPI + PostgreSQL, em containers). O **dashboard** é o consumidor da API; o **site 3D é só ilustração** (continua em JS, fora da API).
- **Backend** ([backend/](backend/)): `app/dominio/` é Python puro (layout, materiais, grafo, prioridade, simulador) e **espelha o protótipo JS**; `app/main.py` é o FastAPI (por ora só `/health`). `backend/tests/golden.json` é gerado do JS por `node backend/tests/gerar_golden.js`, e `test_conformidade.py` exige resultado idêntico (PRNG, catálogo, tarefas, rotas, simulações). **Se mudar o algoritmo em um lado, mude no outro e regenere o golden.** Rodar: `docker compose run --rm --no-deps api pytest -q`; subir tudo: `docker compose up --build`. Plano das próximas etapas: interpretador de endereços (`rua.coluna.nivel.bin`) + endpoints de layout → simulação assíncrona + Postgres (Alembic) → eventos/decisão ao vivo → adaptadores SAP/TOTVS/Databricks (propostos).
- Tarefa de armazenagem = palete que sai do recebimento (`REC`) para o **endereço fixo** do material. O algoritmo não escolhe endereço, só a **ordem** e a **rota**.
- Cada rua é um **beco sem saída** (acesso só pela frente) e pertence a uma categoria/depósito. Curva ABC define o nível (A=1, B=2, C=3); nível maior = elevação maior = rua bloqueada por mais tempo.
- Só a empilhadeira **parada operando** bloqueia um nó; quem está em movimento passa.
- Prioridade: `P(i) = w1*G(i) + w2*Pos(i) - w3*penalidade_de_espera`, mais a regra de **precedência por profundidade** (em cada rua só a tarefa mais funda está elegível; desligável com `params.precedencia = false`).
- Duas políticas comparadas: `'chegada'` (FIFO, linha de base) e `'algoritmo'`.

## Estrutura

Sem build, sem dependências, JavaScript puro. Todos os módulos são IIFEs "universais": exportam via `module.exports` no Node ou em `globalThis.Rotas` no navegador. **Mantenha esse padrão** em arquivos novos.

- `dados/layout.js`: `LAYOUT`, todos os parâmetros físicos (velocidade 2 m/s, tempos, ruas R1–R4, posições por rua, `nivelPorCurva`). Mudar aqui muda grafo, simulação e 3D.
- `dados/materiais.js`: `criarAleatorio(semente)` (PRNG com semente), `criarCatalogo` (6 materiais por rua, endereço fixo), `gerarTarefas` (cenário reprodutível; `pesosRua` concentra tarefas em poucas ruas).
- `algoritmo/grafo.js`: `construirGrafo(layout)` (nós `REC`, `T1_*`, `R#_p`) e `menorCaminho` (Dijkstra com `custoNo` = peso dinâmico de ocupação). A travessa de fundo T2 **não** está no grafo.
- `algoritmo/prioridade.js`: `PARAMS_PADRAO`, `pontuar`, `elegiveis`, `escolherTarefa`, `ordemSugerida`, `esperaPrevista`, tempos de operação.
- `simulacao/simulador.js`: classe `Simulador({layout, tarefas, politica, params, nOperadores})` por passos de tempo; `executar()` devolve `metricas()` (tempoTotal, esperaBloqueio, distancia, bloqueios, cicloMedio, cicloMedioCurvaA, concluidas). Copia as tarefas, então o mesmo cenário roda nas duas políticas.
- `site3d/` (`index.html` + `modelos.js` + `app.js`): cena Three.js r128 via CDN, sliders de w1/w2/w3, ordem sugerida numerada, botão "Comparar políticas", câmeras predefinidas. `modelos.js` (`globalThis.Rotas3D`) tem só o visual: galpão (docas, carreta, cabine, sinalização), racks instanciados, palete com carga, empilhadeira multidirecional (a torre gira, sobe e estende ao guardar). Objetos com **texto** vão no grupo `fixo` (sem espelho, x negado por `fx`); o resto no `mundo` (espelhado em x). Depuração por URL: `?avancar=SEGUNDOS`, `?cam=corredor`, `?seguir=N`.
- `dashboard/` (`index.html` + `dashboard.js`): painel para o coordenador de operações, **linguagem sem termos técnicos**; visual inspirado no Material Dashboard (sidebar flutuante com os filtros, cartões com ícone em gradiente, gráficos em cabeçalho escuro) com a identidade grafite/amarelo; tema claro/escuro e modo TV (F11 ou `?tv`); compara operação atual × com priorização, um dia × média de 30 dias; frases de "Leitura rápida" geradas dos números (inclusive quando piora).
- `apresentacao/` (`index.html` + `deck.css` + `deck.js` + `resultados.js` + `tecnico.js`): 10 slides da feira (problema, problema em números, como decide, arquitetura, fluxo de dados, módulos, demo 3D, resultados, próximos passos), identidade Slotline (grafite/amarelo/papel, `identidade/slotline.html`). Palco fixo 1920x1080 que escala; transição com faixa amarela; setas, `P` = modo automático (ou `?auto=1`), `F` = tela cheia. O slide 4 embute `site3d/index.html?tour=1` (sem painéis, câmera em passeio, reinicia a simulação ao fim). Os slides técnicos (arquitetura SAP/Databricks/TOTVS → API → servidor → banco → saída, fluxo de dados, módulos) usam GSAP local (`apresentacao/vendor/gsap.min.js`) em `tecnico.js`; SAP/Databricks/TOTVS, API e banco são **integração proposta, não existem no protótipo** e o slide diz isso (tracejado). Os slides de números e resultados usam o **simulador** (30 dias, 3 formas de decidir, 2 cenários de volume: dia típico 80–110 mil peças e pico da estiagem 200 mil; ~833 peças/palete, 5 operadores, paletes chegam na 1ª janela de 60 s: suposições a confirmar). Os dados são pré-calculados por `node apresentacao/gerar_dados.js` (~1 min, usa `cenarios.js`) em `resultados_dados.js` (gerado, não edite); sem ele, `resultados.js` calcula na hora com poucos dias. **Rode o gerador sempre que mudar algoritmo, layout ou cenários.** Números e frases de "Leitura honesta" saem da simulação, nunca fixos. `site3d/vendor/three.min.js` é cópia local do Three.js (feira sem internet); o CDN fica de reserva.
- `landing/index.html`: página do projeto (autocontida, sem internet). Os números de problema e resultados vêm de `apresentacao/resultados_dados.js` (nunca fixos); linka 3D, painel, apresentação, PDF técnico e GitHub, e separa "existe" de "proposta". Mostra os nomes dos autores e do orientador (do artigo, sem e-mails).
- `docs/` (`explicacao_tecnica.html` + `Slotline_explicacao_tecnica.pdf`): documento técnico de 12 páginas (grafo, algoritmo, simulação, arquitetura, qualidade, resultados, limitações). Os números dos resultados vêm de `apresentacao/resultados_dados.js`; o HTML é gerado por script e impresso em PDF pelo Chrome. Se o algoritmo ou os dados mudarem, o documento precisa ser regenerado.
- `algoritmo/testes.js` / `testes.html`: 7 testes (rota, endereço fixo, precedência, cenário mínimo) com `assert` no Node e shim no navegador.

## Comandos

Node não está instalado direto; use Docker (imagem `node`):

```
docker run --rm -v "C:\Users\Brene\Documents\rotas_empilhadeiras_grafos:/app:ro" -w /app node:latest node algoritmo/testes.js
```

Também dá para abrir `algoritmo/testes.html`, `site3d/index.html` ou `dashboard/index.html` direto no navegador (via `file://`, por isso os scripts são clássicos, não ES modules). O 3D precisa de internet para o CDN do Three.js.

## Cuidados

- Ordem dos `<script>` nos HTMLs importa: layout → materiais → grafo → prioridade → simulador → app.
- Mantenha o determinismo: use sempre `criarAleatorio` com semente, nunca `Math.random`, nas simulações.
- Suposições ainda a confirmar com o Marcio estão em contexto_projeto.md ("Suposições adotadas"); não as trate como definitivas.
- Resultado atual: a precedência "fundo primeiro" sozinha **não** reduz a espera (a empilhadeira do fundo fica presa na saída); o ganho vem do giro. Próximo passo planejado: prever conflito de **saída** no algoritmo. Reporte resultados da simulação com honestidade, mesmo quando o algoritmo piora.
- Não há git neste diretório.
