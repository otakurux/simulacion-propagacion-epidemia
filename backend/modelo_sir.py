from __future__ import annotations

import random
from typing import Dict, List, Optional, Tuple


class SimulacionSIRAC:
    """Autómata Celular 10x10 para propagación epidémica (Modelo SIR).

    Estados:
      0: Susceptible (S)
      1: Infectado (I)
      2: Recuperado / Inmune (R)
    """

    S = 0
    I = 1
    R = 2

    def __init__(
        self,
        filas: int = 10,
        columnas: int = 10,
        umbral: int = 2,
        distribucion: str = "aleatoria",
        posicion_cluster: str = "centro",
        infectados_iniciales: int = 10,
        duracion_infeccion: int = 2,
        probabilidad_contagio: float = 1.0,
        recuperacion_automatica: bool = True,
        reinfeccion_habilitada: bool = False,
        semilla: Optional[int] = 42,
    ) -> None:
        self.filas = filas
        self.columnas = columnas
        self.umbral = max(1, min(8, int(umbral)))
        self.distribucion = distribucion if distribucion in ("aleatoria", "cluster") else "aleatoria"
        self.posicion_cluster = posicion_cluster if posicion_cluster in ("centro", "esquina") else "centro"
        self.infectados_iniciales = max(0, min(100, int(infectados_iniciales)))
        self.duracion_infeccion = max(1, min(20, int(duracion_infeccion)))
        self.probabilidad_contagio = max(0.0, min(1.0, float(probabilidad_contagio)))
        self.recuperacion_automatica = bool(recuperacion_automatica)
        self.reinfeccion_habilitada = bool(reinfeccion_habilitada)
        self.semilla = semilla
        self._rng = random.Random(semilla)
        self.reiniciar()

    def reiniciar(self) -> None:
        self._rng = random.Random(self.semilla)
        self.generacion = 0
        self.grilla: List[List[int]] = [
            [self.S for _ in range(self.columnas)] for _ in range(self.filas)
        ]
        self.tiempos: List[List[int]] = [
            [0 for _ in range(self.columnas)] for _ in range(self.filas)
        ]

        coords = [(r, c) for r in range(self.filas) for c in range(self.columnas)]
        if self.distribucion == "cluster":
            objetivo = (0.0, 0.0) if self.posicion_cluster == "esquina" else ((self.filas - 1) / 2.0, (self.columnas - 1) / 2.0)
            coords.sort(key=lambda rc: ((rc[0] - objetivo[0]) ** 2 + (rc[1] - objetivo[1]) ** 2, rc[0], rc[1]))
            elegidos = coords[: self.infectados_iniciales]
        else:
            copia = list(coords)
            self._rng.shuffle(copia)
            elegidos = copia[: self.infectados_iniciales]

        for r, c in elegidos:
            self.grilla[r][c] = self.I
            self.tiempos[r][c] = 0

        self.historial: List[Dict[str, int]] = [{"generacion": 0, **self.conteos()}]
        self.snapshots: List[Dict[str, object]] = [self._snapshot_ligero()]

    def configurar(
        self,
        umbral: Optional[int] = None,
        distribucion: Optional[str] = None,
        posicion_cluster: Optional[str] = None,
        infectados_iniciales: Optional[int] = None,
        duracion_infeccion: Optional[int] = None,
        probabilidad_contagio: Optional[float] = None,
        recuperacion_automatica: Optional[bool] = None,
        reinfeccion_habilitada: Optional[bool] = None,
        semilla: Optional[int] = None,
        mantener_semilla_si_vacia: bool = False,
    ) -> None:
        if umbral is not None:
            self.umbral = max(1, min(8, int(umbral)))
        if distribucion in ("aleatoria", "cluster"):
            self.distribucion = distribucion
        if posicion_cluster in ("centro", "esquina"):
            self.posicion_cluster = posicion_cluster
        if infectados_iniciales is not None:
            self.infectados_iniciales = max(0, min(100, int(infectados_iniciales)))
        if duracion_infeccion is not None:
            self.duracion_infeccion = max(1, min(20, int(duracion_infeccion)))
        if probabilidad_contagio is not None:
            self.probabilidad_contagio = max(0.0, min(1.0, float(probabilidad_contagio)))
        if recuperacion_automatica is not None:
            self.recuperacion_automatica = bool(recuperacion_automatica)
        if reinfeccion_habilitada is not None:
            self.reinfeccion_habilitada = bool(reinfeccion_habilitada)
        if not mantener_semilla_si_vacia or semilla is not None:
            self.semilla = semilla
        self.reiniciar()

    def actualizar_grilla_manual(
        self,
        nueva_grilla: List[List[int]],
        reiniciar_reloj: bool = True,
        umbral: Optional[int] = None,
        duracion_infeccion: Optional[int] = None,
        probabilidad_contagio: Optional[float] = None,
        recuperacion_automatica: Optional[bool] = None,
        reinfeccion_habilitada: Optional[bool] = None,
    ) -> None:
        if umbral is not None:
            self.umbral = max(1, min(8, int(umbral)))
        if duracion_infeccion is not None:
            self.duracion_infeccion = max(1, min(20, int(duracion_infeccion)))
        if probabilidad_contagio is not None:
            self.probabilidad_contagio = max(0.0, min(1.0, float(probabilidad_contagio)))
        if recuperacion_automatica is not None:
            self.recuperacion_automatica = bool(recuperacion_automatica)
        if reinfeccion_habilitada is not None:
            self.reinfeccion_habilitada = bool(reinfeccion_habilitada)

        for r in range(self.filas):
            for c in range(self.columnas):
                val = int(nueva_grilla[r][c])
                self.grilla[r][c] = val if val in (self.S, self.I, self.R) else self.S
                self.tiempos[r][c] = 0

        cnt = self.conteos()
        if reiniciar_reloj:
            self.generacion = 0
            self.historial = [{"generacion": 0, **cnt}]
            self.snapshots = [self._snapshot_ligero()]
        else:
            if self.historial:
                self.historial[-1] = {"generacion": self.generacion, **cnt}
            if self.snapshots:
                self.snapshots[-1] = self._snapshot_ligero()

    def vecinos_moore(self, r: int, c: int) -> List[Tuple[int, int]]:
        out: List[Tuple[int, int]] = []
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if dr == 0 and dc == 0:
                    continue
                nr, nc = r + dr, c + dc
                if 0 <= nr < self.filas and 0 <= nc < self.columnas:
                    out.append((nr, nc))
        return out

    def contar_vecinos_infectados(self, r: int, c: int) -> int:
        return sum(1 for nr, nc in self.vecinos_moore(r, c) if self.grilla[nr][nc] == self.I)

    def paso(self) -> None:
        siguiente: List[List[int]] = [[self.S for _ in range(self.columnas)] for _ in range(self.filas)]
        siguiente_tiempos: List[List[int]] = [[0 for _ in range(self.columnas)] for _ in range(self.filas)]

        for r in range(self.filas):
            for c in range(self.columnas):
                estado = self.grilla[r][c]
                t = self.tiempos[r][c]
                vecinos_i = self.contar_vecinos_infectados(r, c)

                if estado == self.S:
                    if vecinos_i >= self.umbral and self._rng.random() <= self.probabilidad_contagio:
                        siguiente[r][c] = self.I
                        siguiente_tiempos[r][c] = 0
                    else:
                        siguiente[r][c] = self.S
                elif estado == self.I:
                    if not self.recuperacion_automatica or (t + 1) < self.duracion_infeccion:
                        siguiente[r][c] = self.I
                        siguiente_tiempos[r][c] = t + 1
                    else:
                        siguiente[r][c] = self.R
                else:
                    if self.reinfeccion_habilitada and vecinos_i >= self.umbral and self._rng.random() <= (self.probabilidad_contagio * 0.5):
                        siguiente[r][c] = self.I
                        siguiente_tiempos[r][c] = 0
                    else:
                        siguiente[r][c] = self.R

        self.grilla = siguiente
        self.tiempos = siguiente_tiempos
        self.generacion += 1
        self.historial.append({"generacion": self.generacion, **self.conteos()})
        self.snapshots.append(self._snapshot_ligero())

    def ejecutar_lote(self, generaciones: int = 15) -> None:
        objetivo = max(0, int(generaciones))
        while self.generacion < objetivo:
            self.paso()

    def conteos(self) -> Dict[str, int]:
        s = i = r_cnt = 0
        for r in range(self.filas):
            for c in range(self.columnas):
                v = self.grilla[r][c]
                if v == self.S:
                    s += 1
                elif v == self.I:
                    i += 1
                elif v == self.R:
                    r_cnt += 1
        return {"S": s, "I": i, "R": r_cnt}

    def _snapshot_ligero(self) -> Dict[str, object]:
        return {
            "generacion": self.generacion,
            "conteos": self.conteos(),
            "grilla": [fila[:] for fila in self.grilla],
            "tiempos": [fila[:] for fila in self.tiempos],
        }

    def a_dict(self) -> Dict[str, object]:
        return {
            "caso": "sir",
            "generacion": self.generacion,
            "filas": self.filas,
            "columnas": self.columnas,
            "umbral": self.umbral,
            "distribucion": self.distribucion,
            "posicion_cluster": self.posicion_cluster,
            "infectados_iniciales": self.infectados_iniciales,
            "duracion_infeccion": self.duracion_infeccion,
            "probabilidad_contagio": self.probabilidad_contagio,
            "recuperacion_automatica": self.recuperacion_automatica,
            "reinfeccion_habilitada": self.reinfeccion_habilitada,
            "semilla": self.semilla,
            "conteos": self.conteos(),
            "grilla": [fila[:] for fila in self.grilla],
            "tiempos": [fila[:] for fila in self.tiempos],
            "historial": self.historial,
            "snapshots": self.snapshots,
        }
