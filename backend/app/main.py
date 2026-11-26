"""Entrada da API (FastAPI). Nesta etapa: só o esqueleto e o health check.

Os endpoints de layout, tarefas, decisão, eventos e simulação entram nas próximas etapas.
"""
from fastapi import FastAPI

app = FastAPI(title="Slotline API", version="0.1.0")


@app.get("/health", tags=["infra"])
def health() -> dict[str, str]:
    return {"status": "ok"}
