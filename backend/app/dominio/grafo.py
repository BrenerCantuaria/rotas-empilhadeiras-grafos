"""Grafo do galpão e menor caminho (espelha algoritmo/grafo.js).

A estrutura vem do layout; o que é dinâmico é o custo de entrar em cada nó (ocupação).
A ordem de inserção dos nós e dos vizinhos é a mesma do JS: ela decide os desempates do Dijkstra.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Callable

from .layout import Layout


@dataclass
class Vizinho:
    para: str
    dist: float
    tempo: float


@dataclass
class No:
    id: str
    x: float
    z: float
    tipo: str
    rua: str | None = None
    posicao: int = 0
    vizinhos: list[Vizinho] = field(default_factory=list)


@dataclass
class Grafo:
    nos: dict[str, No]
    layout: Layout


@dataclass
class Rota:
    caminho: list[str]
    tempo: float
    distancia: float


def construir_grafo(layout: Layout) -> Grafo:
    nos: dict[str, No] = {}

    def add_no(id_: str, x: float, z: float, tipo: str, rua: str | None = None, posicao: int = 0) -> None:
        nos[id_] = No(id_, x, z, tipo, rua, posicao)

    def ligar(a: str, b: str) -> None:
        dist = math.hypot(nos[a].x - nos[b].x, nos[a].z - nos[b].z)
        tempo = dist / layout.velocidade
        nos[a].vizinhos.append(Vizinho(b, dist, tempo))
        nos[b].vizinhos.append(Vizinho(a, dist, tempo))

    rx, rz = layout.recebimento
    add_no("REC", rx, rz, "recebimento")
    add_no("T1_C", rx, layout.travessa_z, "cruzamento")
    ligar("REC", "T1_C")

    cruzamentos = [("T1_C", rx)]
    for rua in layout.ruas:
        add_no("T1_" + rua.id, rua.x, layout.travessa_z, "cruzamento")
        cruzamentos.append(("T1_" + rua.id, rua.x))
    cruzamentos.sort(key=lambda c: c[1])
    for i in range(len(cruzamentos) - 1):
        ligar(cruzamentos[i][0], cruzamentos[i + 1][0])

    # Cada rua é um beco sem saída: entra por T1 e vai até a posição mais funda.
    for rua in layout.ruas:
        for p in range(1, layout.posicoes_por_rua + 1):
            add_no(f"{rua.id}_{p}", rua.x, layout.rua_inicio_z + (p - 1) * layout.passo_posicao, "posicao", rua.id, p)
        ligar("T1_" + rua.id, f"{rua.id}_1")
        for p in range(1, layout.posicoes_por_rua):
            ligar(f"{rua.id}_{p}", f"{rua.id}_{p + 1}")
    return Grafo(nos, layout)


def menor_caminho(
    grafo: Grafo,
    origem: str,
    destino: str,
    custo_no: Callable[[str], float] = lambda _id: 0.0,
) -> Rota | None:
    """Dijkstra. custo_no(id) soma segundos ao entrar no nó: é por aqui que a ocupação entra."""
    inf = math.inf
    dist = {id_: inf for id_ in grafo.nos}
    ant: dict[str, str] = {}
    aberto = dict.fromkeys(grafo.nos)  # conjunto com ordem de inserção (desempate igual ao JS)
    dist[origem] = 0.0
    while aberto:
        u = None
        for id_ in aberto:
            if u is None or dist[id_] < dist[u]:
                u = id_
        if dist[u] == inf or u == destino:
            break
        del aberto[u]
        for v in grafo.nos[u].vizinhos:
            c = dist[u] + v.tempo + custo_no(v.para)
            if c < dist[v.para]:
                dist[v.para] = c
                ant[v.para] = u
    if dist[destino] == inf:
        return None
    caminho = [destino]
    while caminho[0] != origem:
        caminho.insert(0, ant[caminho[0]])
    distancia = 0.0
    for a, b in zip(caminho, caminho[1:]):
        distancia += next(v.dist for v in grafo.nos[a].vizinhos if v.para == b)
    return Rota(caminho, dist[destino], distancia)
