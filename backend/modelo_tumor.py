from __future__ import annotations

import random
from typing import Dict, List, Optional, Tuple


class SimulacionTumorAC:
    """Autómata Celular 10x10 para crecimiento tumoral y respuesta inmunitaria.

    Estados:
      0: Tejido Sano (verde claro)
      1: Célula Cancerígena / Tumor (rojo)
      2: Célula Inmunitaria (azul)
      3: Tejido Necrótico (negro/gris oscuro)
    """

    SANO = 0
    TUMOR = 1
    INMUNE = 2
    NECROTICO = 3

    def __init__(
        self,
        filas: int = 10,
        columnas: int = 10,
        umbral_proliferacion: int = 2,
        distribucion_tumor: str = "cluster",
        posicion_tumor: str = "centro",
        tumor_inicial: int = 10,
        inmunes_iniciales: int = 15,
        vida_inmune: int = 5,
        muerte_tras_combate: bool = False,
        destino_muerte_inmune: str = "sano",
        estrategia_movimiento_inmune: str = "perseguir_tumor",
        generaciones_tumor_a_necrotico: int = 0,
        semilla: Optional[int] = 42,
    ) -> None:
        self.filas = filas
        self.columnas = columnas
        self.umbral_proliferacion = max(1, min(8, int(umbral_proliferacion)))
        self.distribucion_tumor = distribucion_tumor if distribucion_tumor in ("aleatoria", "cluster") else "cluster"
        self.posicion_tumor = posicion_tumor if posicion_tumor in ("centro", "esquina") else "centro"
        self.tumor_inicial = max(0, min(95, int(tumor_inicial)))
        self.inmunes_iniciales = max(0, min(95, int(inmunes_iniciales)))
        self.vida_inmune = max(1, min(25, int(vida_inmune)))
        self.muerte_tras_combate = bool(muerte_tras_combate)
        self.destino_muerte_inmune = "necrotico" if destino_muerte_inmune == "necrotico" else "sano"
        self.estrategia_movimiento_inmune = (
            estrategia_movimiento_inmune
            if estrategia_movimiento_inmune in ("perseguir_tumor", "aleatorio", "patrulla_sano")
            else "perseguir_tumor"
        )
        # 0 = no pasa a necrótico por edad; 1..20 = pasa a estado 3 tras N generaciones como célula tumoral
        self.generaciones_tumor_a_necrotico = max(0, min(20, int(generaciones_tumor_a_necrotico)))
        self.semilla = semilla
        self._rng = random.Random(semilla)
        self.reiniciar()

    def reiniciar(self) -> None:
        self._rng = random.Random(self.semilla)
        self.generacion = 0
        self.grilla: List[List[int]] = [
            [self.SANO for _ in range(self.columnas)] for _ in range(self.filas)
        ]
        self.edad_inmune: List[List[int]] = [
            [0 for _ in range(self.columnas)] for _ in range(self.filas)
        ]
        self.edad_tumor: List[List[int]] = [
            [0 for _ in range(self.columnas)] for _ in range(self.filas)
        ]

        coords = [(r, c) for r in range(self.filas) for c in range(self.columnas)]
        if self.distribucion_tumor == "cluster":
            objetivo = (0.0, 0.0) if self.posicion_tumor == "esquina" else ((self.filas - 1) / 2.0, (self.columnas - 1) / 2.0)
            coords_orden = sorted(
                coords,
                key=lambda rc: ((rc[0] - objetivo[0]) ** 2 + (rc[1] - objetivo[1]) ** 2, rc[0], rc[1]),
            )
            elegidos_tumor = coords_orden[: self.tumor_inicial]
        else:
            copia = list(coords)
            self._rng.shuffle(copia)
            elegidos_tumor = copia[: self.tumor_inicial]

        set_tumor = set(elegidos_tumor)
        for r, c in elegidos_tumor:
            self.grilla[r][c] = self.TUMOR
            self.edad_tumor[r][c] = 0

        candidatos_inmunes = [rc for rc in coords if rc not in set_tumor]
        if self.distribucion_tumor == "cluster" and elegidos_tumor:
            centro_r = sum(rc[0] for rc in elegidos_tumor) / len(elegidos_tumor)
            centro_c = sum(rc[1] for rc in elegidos_tumor) / len(elegidos_tumor)
            candidatos_inmunes.sort(
                key=lambda rc: (abs(((rc[0] - centro_r) ** 2 + (rc[1] - centro_c) ** 2) - 6.0), rc[0], rc[1])
            )
            elegidos_inmunes = candidatos_inmunes[: self.inmunes_iniciales]
        else:
            self._rng.shuffle(candidatos_inmunes)
            elegidos_inmunes = candidatos_inmunes[: self.inmunes_iniciales]

        for r, c in elegidos_inmunes:
            self.grilla[r][c] = self.INMUNE
            self.edad_inmune[r][c] = 0

        self.historial: List[Dict[str, int]] = [{"generacion": 0, **self.conteos()}]
        self.snapshots: List[Dict[str, object]] = [self._snapshot_ligero()]

    def configurar(
        self,
        umbral_proliferacion: Optional[int] = None,
        distribucion_tumor: Optional[str] = None,
        posicion_tumor: Optional[str] = None,
        tumor_inicial: Optional[int] = None,
        inmunes_iniciales: Optional[int] = None,
        vida_inmune: Optional[int] = None,
        muerte_tras_combate: Optional[bool] = None,
        destino_muerte_inmune: Optional[str] = None,
        estrategia_movimiento_inmune: Optional[str] = None,
        generaciones_tumor_a_necrotico: Optional[int] = None,
        semilla: Optional[int] = None,
        mantener_semilla_si_vacia: bool = False,
    ) -> None:
        if umbral_proliferacion is not None:
            self.umbral_proliferacion = max(1, min(8, int(umbral_proliferacion)))
        if distribucion_tumor in ("aleatoria", "cluster"):
            self.distribucion_tumor = distribucion_tumor
        if posicion_tumor in ("centro", "esquina"):
            self.posicion_tumor = posicion_tumor
        if tumor_inicial is not None:
            self.tumor_inicial = max(0, min(95, int(tumor_inicial)))
        if inmunes_iniciales is not None:
            self.inmunes_iniciales = max(0, min(95, int(inmunes_iniciales)))
        if vida_inmune is not None:
            self.vida_inmune = max(1, min(25, int(vida_inmune)))
        if muerte_tras_combate is not None:
            self.muerte_tras_combate = bool(muerte_tras_combate)
        if destino_muerte_inmune in ("sano", "necrotico"):
            self.destino_muerte_inmune = destino_muerte_inmune
        if estrategia_movimiento_inmune in ("perseguir_tumor", "aleatorio", "patrulla_sano"):
            self.estrategia_movimiento_inmune = estrategia_movimiento_inmune
        if generaciones_tumor_a_necrotico is not None:
            self.generaciones_tumor_a_necrotico = max(0, min(20, int(generaciones_tumor_a_necrotico)))
        if not mantener_semilla_si_vacia or semilla is not None:
            self.semilla = semilla
        self.reiniciar()

    def actualizar_grilla_manual(
        self,
        nueva_grilla: List[List[int]],
        reiniciar_reloj: bool = True,
        umbral_proliferacion: Optional[int] = None,
        vida_inmune: Optional[int] = None,
        muerte_tras_combate: Optional[bool] = None,
        destino_muerte_inmune: Optional[str] = None,
        estrategia_movimiento_inmune: Optional[str] = None,
        generaciones_tumor_a_necrotico: Optional[int] = None,
    ) -> None:
        if umbral_proliferacion is not None:
            self.umbral_proliferacion = max(1, min(8, int(umbral_proliferacion)))
        if vida_inmune is not None:
            self.vida_inmune = max(1, min(25, int(vida_inmune)))
        if muerte_tras_combate is not None:
            self.muerte_tras_combate = bool(muerte_tras_combate)
        if destino_muerte_inmune in ("sano", "necrotico"):
            self.destino_muerte_inmune = destino_muerte_inmune
        if estrategia_movimiento_inmune in ("perseguir_tumor", "aleatorio", "patrulla_sano"):
            self.estrategia_movimiento_inmune = estrategia_movimiento_inmune
        if generaciones_tumor_a_necrotico is not None:
            self.generaciones_tumor_a_necrotico = max(0, min(20, int(generaciones_tumor_a_necrotico)))

        for r in range(self.filas):
            for c in range(self.columnas):
                val = int(nueva_grilla[r][c])
                prev = self.grilla[r][c]
                estado = val if val in (self.SANO, self.TUMOR, self.INMUNE, self.NECROTICO) else self.SANO
                self.grilla[r][c] = estado
                if estado == self.INMUNE:
                    if reiniciar_reloj or prev != self.INMUNE:
                        self.edad_inmune[r][c] = 0
                    self.edad_tumor[r][c] = 0
                elif estado == self.TUMOR:
                    if reiniciar_reloj or prev != self.TUMOR:
                        self.edad_tumor[r][c] = 0
                    self.edad_inmune[r][c] = 0
                else:
                    self.edad_inmune[r][c] = 0
                    self.edad_tumor[r][c] = 0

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

    def contar_vecinos_estado(self, r: int, c: int, estado_objetivo: int) -> int:
        return sum(1 for nr, nc in self.vecinos_moore(r, c) if self.grilla[nr][nc] == estado_objetivo)

    def _elegir_destino_inmune(self, r: int, c: int, candidatas: List[Tuple[int, int]]) -> Optional[Tuple[int, int]]:
        if not candidatas:
            return None
        if self.estrategia_movimiento_inmune == "aleatorio":
            return self._rng.choice(candidatas)
        if self.estrategia_movimiento_inmune == "patrulla_sano":
            sanas = [rc for rc in candidatas if self.grilla[rc[0]][rc[1]] == self.SANO]
            return self._rng.choice(sanas if sanas else candidatas)

        # Estrategia por defecto: perseguir célula tumoral más cercana en la grilla
        tumores = [
            (tr, tc)
            for tr in range(self.filas)
            for tc in range(self.columnas)
            if self.grilla[tr][tc] == self.TUMOR
        ]
        if not tumores:
            return self._rng.choice(candidatas)

        def dist_min_tumor(rc: Tuple[int, int]) -> float:
            return min((rc[0] - tr) ** 2 + (rc[1] - tc) ** 2 for tr, tc in tumores)

        mejor = min(dist_min_tumor(rc) for rc in candidatas)
        mejores_candidatas = [rc for rc in candidatas if dist_min_tumor(rc) == mejor]
        return self._rng.choice(mejores_candidatas)

    def paso(self) -> None:
        siguiente: List[List[int]] = [
            [self.SANO for _ in range(self.columnas)] for _ in range(self.filas)
        ]
        siguiente_edad_inmune: List[List[int]] = [
            [0 for _ in range(self.columnas)] for _ in range(self.filas)
        ]
        siguiente_edad_tumor: List[List[int]] = [
            [0 for _ in range(self.columnas)] for _ in range(self.filas)
        ]

        # 0. Necrosis permanente previa (Regla 5)
        for r in range(self.filas):
            for c in range(self.columnas):
                if self.grilla[r][c] == self.NECROTICO:
                    siguiente[r][c] = self.NECROTICO

        # 1. Combate y Movimiento Inmune (Reglas 2, 3 y 4)
        celdas_inmunes = [
            (r, c)
            for r in range(self.filas)
            for c in range(self.columnas)
            if self.grilla[r][c] == self.INMUNE
        ]
        self._rng.shuffle(celdas_inmunes)

        tumores_atacados: set[Tuple[int, int]] = set()
        ocupadas_destino: set[Tuple[int, int]] = set()

        for r, c in celdas_inmunes:
            edad_actual = self.edad_inmune[r][c] + 1
            adyacentes = self.vecinos_moore(r, c)
            tumores_ady = [
                (nr, nc)
                for nr, nc in adyacentes
                if self.grilla[nr][nc] == self.TUMOR and (nr, nc) not in tumores_atacados
            ]

            if tumores_ady:
                objetivo = self._rng.choice(tumores_ady)
                tumores_atacados.add(objetivo)
                # Regla 3: la célula cancerígena atacada pasa a estado 3 (Necrótico)
                siguiente[objetivo[0]][objetivo[1]] = self.NECROTICO
                siguiente_edad_tumor[objetivo[0]][objetivo[1]] = 0

                if objetivo not in ocupadas_destino:
                    ocupadas_destino.add(objetivo)
                    if self.muerte_tras_combate or edad_actual >= self.vida_inmune:
                        siguiente[objetivo[0]][objetivo[1]] = (
                            self.NECROTICO if self.destino_muerte_inmune == "necrotico" else self.SANO
                        )
                        siguiente_edad_inmune[objetivo[0]][objetivo[1]] = 0
                    else:
                        siguiente[objetivo[0]][objetivo[1]] = self.INMUNE
                        siguiente_edad_inmune[objetivo[0]][objetivo[1]] = edad_actual
            else:
                candidatas_mov = [
                    (nr, nc)
                    for nr, nc in adyacentes
                    if self.grilla[nr][nc] in (self.SANO, self.INMUNE)
                    and (nr, nc) not in ocupadas_destino
                    and siguiente[nr][nc] != self.NECROTICO
                ]
                destino = self._elegir_destino_inmune(r, c, candidatas_mov)
                if destino is not None and edad_actual < self.vida_inmune:
                    ocupadas_destino.add(destino)
                    siguiente[destino[0]][destino[1]] = self.INMUNE
                    siguiente_edad_inmune[destino[0]][destino[1]] = edad_actual
                elif edad_actual < self.vida_inmune and (r, c) not in ocupadas_destino and siguiente[r][c] != self.NECROTICO:
                    ocupadas_destino.add((r, c))
                    siguiente[r][c] = self.INMUNE
                    siguiente_edad_inmune[r][c] = edad_actual
                else:
                    if siguiente[r][c] != self.NECROTICO:
                        siguiente[r][c] = (
                            self.NECROTICO if self.destino_muerte_inmune == "necrotico" else self.SANO
                        )
                    siguiente_edad_inmune[r][c] = 0

        # 2. Proliferación del Tumor, Necrosis por Antigüedad Tumoral y Reglas 1 / 5
        for r in range(self.filas):
            for c in range(self.columnas):
                if (r, c) in ocupadas_destino or siguiente[r][c] == self.NECROTICO:
                    continue
                actual = self.grilla[r][c]
                if actual == self.TUMOR:
                    if (r, c) in tumores_atacados:
                        siguiente[r][c] = self.NECROTICO
                        siguiente_edad_tumor[r][c] = 0
                    else:
                        nueva_edad_t = self.edad_tumor[r][c] + 1
                        if self.generaciones_tumor_a_necrotico > 0 and nueva_edad_t >= self.generaciones_tumor_a_necrotico:
                            siguiente[r][c] = self.NECROTICO
                            siguiente_edad_tumor[r][c] = 0
                        else:
                            siguiente[r][c] = self.TUMOR
                            siguiente_edad_tumor[r][c] = nueva_edad_t
                elif actual == self.SANO:
                    if self.contar_vecinos_estado(r, c, self.TUMOR) >= self.umbral_proliferacion:
                        siguiente[r][c] = self.TUMOR
                        siguiente_edad_tumor[r][c] = 0
                    else:
                        siguiente[r][c] = self.SANO
                elif actual == self.INMUNE:
                    siguiente[r][c] = (
                        self.NECROTICO if self.destino_muerte_inmune == "necrotico" else self.SANO
                    )

        self.grilla = siguiente
        self.edad_inmune = siguiente_edad_inmune
        self.edad_tumor = siguiente_edad_tumor
        self.generacion += 1
        self.historial.append({"generacion": self.generacion, **self.conteos()})
        self.snapshots.append(self._snapshot_ligero())

    def ejecutar_lote(self, generaciones: int = 15) -> None:
        objetivo = max(0, int(generaciones))
        while self.generacion < objetivo:
            self.paso()

    def conteos(self) -> Dict[str, int]:
        sano = tumor = inmune = necrotico = 0
        for r in range(self.filas):
            for c in range(self.columnas):
                v = self.grilla[r][c]
                if v == self.SANO:
                    sano += 1
                elif v == self.TUMOR:
                    tumor += 1
                elif v == self.INMUNE:
                    inmune += 1
                elif v == self.NECROTICO:
                    necrotico += 1
        return {
            "Sano": sano,
            "Tumor": tumor,
            "Inmune": inmune,
            "Necrotico": necrotico,
        }

    def _snapshot_ligero(self) -> Dict[str, object]:
        return {
            "generacion": self.generacion,
            "conteos": self.conteos(),
            "grilla": [fila[:] for fila in self.grilla],
            "edad_inmune": [fila[:] for fila in self.edad_inmune],
            "edad_tumor": [fila[:] for fila in self.edad_tumor],
        }

    def a_dict(self) -> Dict[str, object]:
        return {
            "caso": "tumor",
            "generacion": self.generacion,
            "filas": self.filas,
            "columnas": self.columnas,
            "umbral_proliferacion": self.umbral_proliferacion,
            "distribucion_tumor": self.distribucion_tumor,
            "posicion_tumor": self.posicion_tumor,
            "tumor_inicial": self.tumor_inicial,
            "inmunes_iniciales": self.inmunes_iniciales,
            "vida_inmune": self.vida_inmune,
            "muerte_tras_combate": self.muerte_tras_combate,
            "destino_muerte_inmune": self.destino_muerte_inmune,
            "estrategia_movimiento_inmune": self.estrategia_movimiento_inmune,
            "generaciones_tumor_a_necrotico": self.generaciones_tumor_a_necrotico,
            "semilla": self.semilla,
            "conteos": self.conteos(),
            "grilla": [fila[:] for fila in self.grilla],
            "edad_inmune": [fila[:] for fila in self.edad_inmune],
            "edad_tumor": [fila[:] for fila in self.edad_tumor],
            "historial": self.historial,
            "snapshots": self.snapshots,
        }
