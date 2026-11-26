"""Prioridade das tarefas (espelha algoritmo/prioridade.js).

P(i) = w1*G(i) + w2*Pos(i) - w3*penalidade_de_espera, com precedência por profundidade.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .grafo import Grafo, menor_caminho
from .layout import Layout
from .materiais import Tarefa

PARAMS_PADRAO: dict[str, Any] = {
    "w1": 0.5,  # giro
    "w2": 0.5,  # posição (tarefa que ocupa menos a rua)
    "w3": 0.5,  # penalidade por rua ocupada agora
    "giroPorCurva": {"A": 1.0, "B": 0.5, "C": 0.1},  # G(i) normalizado de 0 a 1
    "esperaRef": 40.0,  # s de espera prevista que zera a pontuação de uma tarefa
}


def no_destino(t: Tarefa) -> str:
    return f"{t.endereco.rua}_{t.endereco.posicao}"


def tempo_operacao(layout: Layout, t: Tarefa) -> float:
    """Tempo que a empilhadeira fica parada ocupando o trecho (posicionar + elevar + guardar)."""
    return layout.tempo_operacao_base + layout.tempo_por_nivel * t.endereco.nivel


def tempo_na_rua(layout: Layout, t: Tarefa) -> float:
    return (2 * t.endereco.posicao * layout.passo_posicao) / layout.velocidade + tempo_operacao(layout, t)


def tempo_na_rua_max(layout: Layout) -> float:
    nivel_max = max(layout.nivel_por_curva.values())
    return (
        (2 * layout.posicoes_por_rua * layout.passo_posicao) / layout.velocidade
        + layout.tempo_operacao_base
        + layout.tempo_por_nivel * nivel_max
    )


def espera_prevista(grafo: Grafo, tarefa: Tarefa, operadores: list) -> float:
    """Soma o tempo restante das empilhadeiras paradas no caminho da tarefa."""
    rota = menor_caminho(grafo, "REC", no_destino(tarefa))
    espera = 0.0
    for op in operadores:
        if op.estado == "operando" and no_destino(op.tarefa) in rota.caminho:
            espera += max(0.0, op.restante)
    return espera


@dataclass
class Contexto:
    layout: Layout
    grafo: Grafo
    params: dict[str, Any]
    operadores: list


@dataclass
class Pontuacao:
    G: float
    Pos: float
    P: float
    espera: float
    final: float


def pontuar(t: Tarefa, ctx: Contexto) -> Pontuacao:
    p = ctx.params
    G = p["giroPorCurva"][t.material.curva]
    Pos = 1 - tempo_na_rua(ctx.layout, t) / tempo_na_rua_max(ctx.layout)
    P = p["w1"] * G + p["w2"] * Pos
    espera = espera_prevista(ctx.grafo, t, ctx.operadores)
    final = P - p["w3"] * min(1.0, espera / p["esperaRef"])
    return Pontuacao(G, Pos, P, espera, final)


def elegiveis(fila: list[Tarefa]) -> list[Tarefa]:
    """Em cada rua, só a tarefa mais funda está liberada (quem guarda perto da entrada
    depois não bloqueia quem ainda vai ao fundo)."""
    max_por_rua: dict[str, int] = {}
    for t in fila:
        max_por_rua[t.endereco.rua] = max(max_por_rua.get(t.endereco.rua, 0), t.endereco.posicao)
    return [t for t in fila if t.endereco.posicao == max_por_rua[t.endereco.rua]]


def escolher_tarefa(politica: str, fila: list[Tarefa], ctx: Contexto) -> Tarefa | None:
    if not fila:
        return None
    if politica == "chegada":
        return fila[0]  # a fila já está em ordem de chegada
    melhor = None
    melhor_pont = float("-inf")
    candidatas = fila if ctx.params.get("precedencia") is False else elegiveis(fila)
    for t in candidatas:
        pont = pontuar(t, ctx).final
        if pont > melhor_pont + 1e-9:
            melhor = t
            melhor_pont = pont
    return melhor


def ordem_sugerida(politica: str, fila: list[Tarefa], ctx: Contexto) -> list[Tarefa]:
    resto = list(fila)
    ordem: list[Tarefa] = []
    while resto:
        t = escolher_tarefa(politica, resto, ctx)
        ordem.append(t)
        resto.remove(t)
    return ordem
