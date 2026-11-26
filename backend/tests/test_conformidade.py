"""Conformidade: o domínio Python deve reproduzir o protótipo JS (golden.json, gerado por gerar_golden.js)."""
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.dominio.grafo import construir_grafo, menor_caminho
from app.dominio.layout import LAYOUT_PADRAO as LAYOUT
from app.dominio.materiais import criar_aleatorio, criar_catalogo, gerar_tarefas
from app.dominio.simulador import Simulador
from app.main import app

GOLDEN = json.loads((Path(__file__).parent / "golden.json").read_text(encoding="utf-8"))


def test_health():
    r = TestClient(app).get("/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


@pytest.mark.parametrize("caso", GOLDEN["prng"], ids=lambda c: f"semente{c['semente']}")
def test_prng_identico_ao_js(caso):
    rnd = criar_aleatorio(caso["semente"])
    assert [rnd() for _ in caso["valores"]] == caso["valores"]


def test_catalogo_identico_ao_js():
    cat = criar_catalogo(LAYOUT)
    esperado = GOLDEN["catalogo"]
    assert len(cat) == len(esperado)
    for m, e in zip(cat, esperado):
        assert (m.codigo, m.categoria, m.curva) == (e["codigo"], e["categoria"], e["curva"])
        end = e["endereco"]
        assert (m.endereco.deposito, m.endereco.rua, m.endereco.posicao, m.endereco.lado, m.endereco.nivel) == (
            end["deposito"], end["rua"], end["posicao"], end["lado"], end["nivel"])


@pytest.mark.parametrize("caso", GOLDEN["tarefas"], ids=lambda c: f"s{c['semente']}n{c['quantidade']}")
def test_tarefas_identicas_ao_js(caso):
    tarefas = gerar_tarefas(criar_catalogo(LAYOUT), LAYOUT, caso["semente"], caso["quantidade"], caso["janela"])
    assert [(t.id, t.criacao, t.material.codigo) for t in tarefas] == [
        (t["id"], t["criacao"], t["codigo"]) for t in caso["tarefas"]]


@pytest.mark.parametrize("caso", GOLDEN["rotas"], ids=lambda c: c["destino"])
def test_rota_identica_ao_js(caso):
    rota = menor_caminho(construir_grafo(LAYOUT), "REC", caso["destino"])
    assert rota.caminho == caso["caminho"]
    assert rota.tempo == pytest.approx(caso["tempo"], rel=1e-12)
    assert rota.distancia == pytest.approx(caso["distancia"], rel=1e-12)


def _id_sim(c):
    return f"s{c['semente']}n{c['quantidade']}op{c['nOperadores']}-{c['politica']}-{'-'.join(map(str, c['params'].values())) or 'padrao'}"


@pytest.mark.parametrize("caso", GOLDEN["simulacoes"], ids=_id_sim)
def test_simulacao_identica_ao_js(caso):
    cat = criar_catalogo(LAYOUT)
    tarefas = gerar_tarefas(cat, LAYOUT, caso["semente"], caso["quantidade"], caso["janela"])
    sim = Simulador(LAYOUT, tarefas, caso["politica"], caso["params"], caso["nOperadores"])
    metricas = sim.executar()
    assert metricas == caso["metricas"]
    b = caso["brutos"]
    assert sim.t == pytest.approx(b["t"], rel=1e-12)
    assert sum(o.tempo_espera for o in sim.ops) == pytest.approx(b["tempoEspera"], rel=1e-12, abs=1e-9)
    assert sum(o.distancia for o in sim.ops) == pytest.approx(b["distancia"], rel=1e-12)
    assert sim.espera_por_rua == pytest.approx(b["esperaPorRua"])
    assert [[t.id, t.inicio, t.fim] for t in sim.concluidas] == caso["ordemConclusao"]
