"""Catálogo de materiais e geração de tarefas (espelha dados/materiais.js)."""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Callable

from .layout import Layout

_M = 0xFFFFFFFF


def criar_aleatorio(semente: int) -> Callable[[], float]:
    """Gerador pseudoaleatório com semente (mulberry32), idêntico ao do protótipo JS."""
    a = semente & _M

    def proximo() -> float:
        nonlocal a
        a = (a + 0x6D2B79F5) & _M
        t = a
        t = ((t ^ (t >> 15)) * (t | 1)) & _M
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & _M)) & _M
        return ((t ^ (t >> 14)) & _M) / 4294967296

    return proximo


@dataclass(frozen=True)
class Endereco:
    deposito: str
    rua: str
    posicao: int
    lado: str
    nivel: int


@dataclass(frozen=True)
class Material:
    codigo: str
    categoria: str
    curva: str
    endereco: Endereco


@dataclass
class Tarefa:
    id: int
    criacao: float
    material: Material
    inicio: float | None = None
    fim: float | None = None
    guardada: bool = False

    @property
    def endereco(self) -> Endereco:
        return self.material.endereco


def criar_catalogo(layout: Layout) -> list[Material]:
    rnd = criar_aleatorio(7)  # semente fixa: o endereço de um material nunca muda
    curvas = ["A", "A", "B", "B", "C", "C"]
    catalogo: list[Material] = []
    for rua in layout.ruas:
        for k, curva in enumerate(curvas):
            posicao = 1 + math.floor(rnd() * layout.posicoes_por_rua)
            lado = "E" if rnd() < 0.5 else "D"
            catalogo.append(
                Material(
                    codigo=f"{rua.prefixo}-{k + 1:02d}",
                    categoria=rua.deposito,
                    curva=curva,
                    endereco=Endereco(rua.deposito, rua.id, posicao, lado, layout.nivel_por_curva[curva]),
                )
            )
    return catalogo


def gerar_tarefas(
    catalogo: list[Material],
    layout: Layout,
    semente: int = 1,
    quantidade: int = 24,
    janela: int = 60,
    pesos_rua: tuple[float, ...] = (0.5, 0.2, 0.2, 0.1),
) -> list[Tarefa]:
    rnd = criar_aleatorio(semente)
    tarefas: list[Tarefa] = []
    for _ in range(quantidade):
        sorteio = rnd()
        idx = 0
        while idx < len(pesos_rua) - 1:
            if sorteio < pesos_rua[idx]:
                break
            sorteio -= pesos_rua[idx]
            idx += 1
        rua_id = layout.ruas[idx].id
        da_rua = [m for m in catalogo if m.endereco.rua == rua_id]
        material = da_rua[math.floor(rnd() * len(da_rua))]
        criacao = math.floor(rnd() * janela + 0.5)  # Math.round do JS (meio sobe)
        tarefas.append(Tarefa(id=0, criacao=criacao, material=material))
    tarefas.sort(key=lambda t: t.criacao)  # estável, como no JS
    for i, t in enumerate(tarefas):
        t.id = i + 1
    return tarefas
