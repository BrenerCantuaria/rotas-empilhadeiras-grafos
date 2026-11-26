"""Simulação por passos de tempo (espelha simulacao/simulador.js).

Regra de bloqueio: só a empilhadeira PARADA operando bloqueia o nó. Quem está em movimento passa.
Quem precisa entrar num nó ocupado espera.
"""
from __future__ import annotations

import copy
import math
from dataclasses import dataclass, field
from typing import Any

from .grafo import construir_grafo, menor_caminho
from .layout import Layout
from .materiais import Tarefa
from .prioridade import PARAMS_PADRAO, Contexto, escolher_tarefa, no_destino, tempo_operacao


def _arredondar(v: float) -> int:
    return math.floor(v + 0.5)  # Math.round do JS


@dataclass
class Operador:
    id: int
    x: float
    z: float
    estado: str = "ocioso"  # ocioso | pegando | indo | operando | voltando
    caminho: list[str] = field(default_factory=lambda: ["REC"])
    i: int = 0
    prog: float = 0.0
    tarefa: Tarefa | None = None
    carga: Tarefa | None = None
    restante: float = 0.0
    esperando: bool = False
    tempo_espera: float = 0.0
    distancia: float = 0.0


class Simulador:
    def __init__(
        self,
        layout: Layout,
        tarefas: list[Tarefa],
        politica: str = "algoritmo",
        params: dict[str, Any] | None = None,
        n_operadores: int = 5,
    ) -> None:
        self.layout = layout
        self.grafo = construir_grafo(layout)
        self.politica = politica
        self.params = {**PARAMS_PADRAO, **(params or {})}
        self.t = 0.0
        # cópia: o mesmo cenário roda em várias políticas
        self.futuras: list[Tarefa] = [copy.copy(t) for t in tarefas]
        self.total_tarefas = len(tarefas)
        self.espera_por_rua: dict[str, float] = {}
        self.fila: list[Tarefa] = []
        self.concluidas: list[Tarefa] = []
        self.bloqueios = 0
        rec = self.grafo.nos["REC"]
        self.ops = [Operador(id=i, x=rec.x, z=rec.z) for i in range(n_operadores)]

    def contexto(self) -> Contexto:
        return Contexto(self.layout, self.grafo, self.params, self.ops)

    def bloqueado(self, no: str, op: Operador) -> bool:
        return any(o is not op and o.estado == "operando" and no_destino(o.tarefa) == no for o in self.ops)

    def custo_ocupacao(self, no: str, op: Operador) -> float:
        """Peso dinâmico: custo extra de entrar num nó = tempo restante de quem está operando nele."""
        c = 0.0
        for o in self.ops:
            if o is not op and o.estado == "operando" and no_destino(o.tarefa) == no:
                c += max(0.0, o.restante)
        return c

    def step(self, dt: float) -> None:
        while self.futuras and self.futuras[0].criacao <= self.t:
            self.fila.append(self.futuras.pop(0))
        self.despachar()
        for op in self.ops:
            self.atualizar(op, dt)
        self.t += dt

    def despachar(self) -> None:
        for op in self.ops:
            if op.estado != "ocioso" or not self.fila:
                continue
            tarefa = escolher_tarefa(self.politica, self.fila, self.contexto())
            self.fila.remove(tarefa)
            tarefa.inicio = self.t
            op.tarefa = tarefa
            op.estado = "pegando"
            op.restante = self.layout.tempo_pegar

    def atualizar(self, op: Operador, dt: float) -> None:
        if op.estado == "pegando":
            op.restante -= dt
            if op.restante <= 0:
                rota = menor_caminho(
                    self.grafo, "REC", no_destino(op.tarefa), lambda no: self.custo_ocupacao(no, op)
                )
                op.caminho = rota.caminho
                op.i = 0
                op.prog = 0.0
                op.estado = "indo"
        elif op.estado == "operando":
            op.restante -= dt
            if op.restante <= 0:
                op.tarefa.fim = self.t
                self.concluidas.append(op.tarefa)
                op.tarefa.guardada = True
                op.caminho = list(reversed(op.caminho))
                op.i = 0
                op.prog = 0.0
                op.estado = "voltando"
                op.carga = op.tarefa
                op.tarefa = None
        elif op.estado in ("indo", "voltando"):
            self.mover(op, dt)
        self.posicionar(op)

    def mover(self, op: Operador, dt: float) -> None:
        atual = self.grafo.nos[op.caminho[op.i]]
        prox = op.caminho[op.i + 1]
        aresta = next(v for v in atual.vizinhos if v.para == prox)
        passo = dt / aresta.tempo
        # espera se o próximo nó está ocupado e a empilhadeira ainda não entrou, ou está terminando de entrar
        if self.bloqueado(prox, op) and (op.prog == 0 or op.prog + passo >= 1):
            if not op.esperando:
                op.esperando = True
                self.bloqueios += 1
            op.tempo_espera += dt
            rua = (op.tarefa or op.carga).endereco.rua
            self.espera_por_rua[rua] = self.espera_por_rua.get(rua, 0.0) + dt
            return
        op.esperando = False
        andou = min(passo, 1 - op.prog)
        op.distancia += aresta.dist * andou
        op.prog += andou
        if op.prog >= 1:
            op.prog = 0.0
            op.i += 1
            if op.i == len(op.caminho) - 1:
                self.chegou(op)

    def chegou(self, op: Operador) -> None:
        if op.estado == "indo":
            op.estado = "operando"
            op.restante = tempo_operacao(self.layout, op.tarefa)
        else:
            op.estado = "ocioso"
            op.carga = None
            op.caminho = ["REC"]
            op.i = 0

    def posicionar(self, op: Operador) -> None:
        a = self.grafo.nos[op.caminho[op.i]]
        b = self.grafo.nos[op.caminho[op.i + 1]] if op.i + 1 < len(op.caminho) else None
        op.x = a.x + (b.x - a.x) * op.prog if b else a.x
        op.z = a.z + (b.z - a.z) * op.prog if b else a.z

    def terminou(self) -> bool:
        return not self.futuras and not self.fila and all(o.estado == "ocioso" for o in self.ops)

    def executar(self, passo: float = 0.5, limite: float = 20000) -> dict[str, int]:
        while not self.terminou() and self.t < limite:
            self.step(passo)
        return self.metricas()

    def metricas(self) -> dict[str, int]:
        c = self.concluidas

        def media(lista: list[float]) -> float:
            return sum(lista) / len(lista) if lista else 0.0

        def ciclo(t: Tarefa) -> float:
            return t.fim - t.criacao

        return {
            "tempoTotal": _arredondar(max((t.fim for t in c), default=0)),
            "esperaBloqueio": _arredondar(sum(o.tempo_espera for o in self.ops)),
            "distancia": _arredondar(sum(o.distancia for o in self.ops)),
            "bloqueios": self.bloqueios,
            "cicloMedio": _arredondar(media([ciclo(t) for t in c])),
            "cicloMedioCurvaA": _arredondar(media([ciclo(t) for t in c if t.material.curva == "A"])),
            "concluidas": len(c),
        }
