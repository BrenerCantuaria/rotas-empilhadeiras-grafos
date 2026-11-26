"""Layout genérico do centro logístico. Unidades: metros e segundos.

Espelha dados/layout.js (protótipo JS). Mudar um valor aqui muda grafo e simulação.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Rua:
    id: str
    deposito: str
    prefixo: str
    x: float


@dataclass(frozen=True)
class Layout:
    velocidade: float = 2.0          # m/s da empilhadeira
    tempo_pegar: float = 5.0         # s para pegar o palete no recebimento
    tempo_operacao_base: float = 10.0  # s para posicionar e guardar
    tempo_por_nivel: float = 12.0    # s de elevação por nível
    posicoes_por_rua: int = 8        # profundidade da rua (posição 1 = perto da entrada)
    passo_posicao: float = 3.0       # m entre posições
    recebimento: tuple[float, float] = (22.0, 0.0)  # (x, z)
    travessa_z: float = 10.0         # posição da travessa frontal (T1)
    rua_inicio_z: float = 14.0       # onde começa a posição 1 de cada rua
    ruas: tuple[Rua, ...] = (
        Rua("R1", "Medicamentos", "MED", 10),
        Rua("R2", "HPC", "HPC", 18),
        Rua("R3", "Grandes volumes", "GV", 26),
        Rua("R4", "Alimentos", "ALI", 34),
    )
    nivel_por_curva: dict[str, int] = field(default_factory=lambda: {"A": 1, "B": 2, "C": 3})


LAYOUT_PADRAO = Layout()
