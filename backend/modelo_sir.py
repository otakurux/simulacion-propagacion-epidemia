"""
Módulo central del Autómata Celular (AC) para el Modelo SIR (Caso de Estudio 1).
Cuadrícula 2D de 10x10 con condiciones de borde absorbentes (muertas) y vecindad de Moore.
"""

from typing import Dict, List, Tuple
import random


class SimulacionSIR:
    """
    Estados:
        0 -> S (Susceptible)
        1 -> I (Infectado)
        2 -> R (Recuperado)
    """

    S = 0
    I = 1
    R = 2

    def __init__(
        self,
        filas: int = 10,
        columnas: int = 10,
        umbral: int = 2,
        duracion_infeccion: int = 2,
        distribucion: str = "aleatoria",
        posicion_cluster: str = "centro",
        infectados_iniciales: int = 10,
        semilla: int | None = None,
    ) -> None:
        if semilla is not None:
            random.seed(semilla)

        self.filas = filas
        self.columnas = columnas
        self.total_celdas = filas * columnas
        self.umbral = umbral
        self.duracion_infeccion = duracion_infeccion
        self.distribucion = distribucion
        self.posicion_cluster = posicion_cluster
        self.infectados_iniciales = min(max(0, infectados_iniciales), self.total_celdas)

        self.generacion = 0
        self.estados: List[List[int]] = []
        self.tiempo_infeccion: List[List[int]] = []
        self.historial: List[Dict[str, int]] = []
        self.snapshots: List[Dict] = []

        self.reiniciar()

    def reiniciar(self) -> Dict:
        """Inicializa la cuadrícula 10x10 con estados S (0), I (1) y R (2)."""
        self.generacion = 0
        self.estados = [[self.S for _ in range(self.columnas)] for _ in range(self.filas)]
        self.tiempo_infeccion = [[0 for _ in range(self.columnas)] for _ in range(self.filas)]
        self.historial = []
        self.snapshots = []

        coords_infectados = self._seleccionar_coords_iniciales()
        for r, c in coords_infectados:
            self.estados[r][c] = self.I
            self.tiempo_infeccion[r][c] = 0

        self._registrar_generacion()
        return self.obtener_estado()

    def establecer_grilla_manual(self, nueva_grilla: List[List[int]], reiniciar_reloj: bool = False) -> Dict:
        """
        Actualiza el mapa de cuadros manualmente desde el sistema y sincroniza el historial
        de la generación actual para mantener coherencia en gráficos y tablas.
        """
        if len(nueva_grilla) != self.filas or any(len(row) != self.columnas for row in nueva_grilla):
            raise ValueError("La cuadrícula debe tener dimensiones 10x10.")

        for r in range(self.filas):
            for c in range(self.columnas):
                val = int(nueva_grilla[r][c])
                if val not in (self.S, self.I, self.R):
                    val = self.S
                estado_previo = self.estados[r][c] if self.estados else self.S
                self.estados[r][c] = val
                if val == self.I:
                    if reiniciar_reloj or estado_previo != self.I:
                        self.tiempo_infeccion[r][c] = 0
                else:
                    self.tiempo_infeccion[r][c] = 0

        if reiniciar_reloj:
            self.generacion = 0
            self.historial = []
            self.snapshots = []
            self._registrar_generacion()
        else:
            conteos = self._conteos_actuales()
            if self.historial:
                self.historial[-1] = {
                    "generacion": self.generacion,
                    "S": conteos["S"],
                    "I": conteos["I"],
                    "R": conteos["R"],
                }
            if self.snapshots:
                self.snapshots[-1] = {
                    "generacion": self.generacion,
                    "conteos": conteos,
                    "grilla": [row[:] for row in self.estados],
                    "tiempos": [row[:] for row in self.tiempo_infeccion],
                }

        return self.obtener_estado()

    def _seleccionar_coords_iniciales(self) -> List[Tuple[int, int]]:
        """Selecciona las coordenadas iniciales de infectados según distribución aleatoria o clúster."""
        todas_coords = [(r, c) for r in range(self.filas) for c in range(self.columnas)]

        if self.distribucion == "cluster":
            if self.posicion_cluster == "esquina":
                objetivo = (0, 0)
            else:
                objetivo = ((self.filas - 1) / 2.0, (self.columnas - 1) / 2.0)

            ordenadas = sorted(
                todas_coords,
                key=lambda rc: ((rc[0] - objetivo[0]) ** 2 + (rc[1] - objetivo[1]) ** 2, rc[0], rc[1]),
            )
            return ordenadas[: self.infectados_iniciales]

        return random.sample(todas_coords, self.infectados_iniciales)

    def contar_vecinos_infectados(self, fila: int, col: int) -> int:
        """
        Cuenta vecinos en estado I (1) usando vecindad de Moore (8 direcciones).
        Condiciones de borde absorbentes/muertas: fuera de [0, filas) y [0, columnas) no se evalúa.
        """
        infectados = 0
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if dr == 0 and dc == 0:
                    continue
                nr, nc = fila + dr, col + dc
                if 0 <= nr < self.filas and 0 <= nc < self.columnas:
                    if self.estados[nr][nc] == self.I:
                        infectados += 1
        return infectados

    def paso(self) -> Dict:
        """
        Avanza una generación (tick) de forma síncrona aplicando Reglas 1, 2 y 3.
        """
        nuevos_estados = [[self.S for _ in range(self.columnas)] for _ in range(self.filas)]
        nuevos_tiempos = [[0 for _ in range(self.columnas)] for _ in range(self.filas)]

        for r in range(self.filas):
            for c in range(self.columnas):
                estado_actual = self.estados[r][c]
                tiempo_actual = self.tiempo_infeccion[r][c]

                if estado_actual == self.S:
                    vecinos_i = self.contar_vecinos_infectados(r, c)
                    if vecinos_i >= self.umbral:
                        nuevos_estados[r][c] = self.I
                        nuevos_tiempos[r][c] = 0
                    else:
                        nuevos_estados[r][c] = self.S
                        nuevos_tiempos[r][c] = 0

                elif estado_actual == self.I:
                    if tiempo_actual < self.duracion_infeccion - 1:
                        nuevos_estados[r][c] = self.I
                        nuevos_tiempos[r][c] = tiempo_actual + 1
                    else:
                        nuevos_estados[r][c] = self.R
                        nuevos_tiempos[r][c] = 0

                elif estado_actual == self.R:
                    nuevos_estados[r][c] = self.R
                    nuevos_tiempos[r][c] = 0

        self.estados = nuevos_estados
        self.tiempo_infeccion = nuevos_tiempos
        self.generacion += 1
        self._registrar_generacion()
        return self.obtener_estado()

    def simular_hasta(self, generaciones: int = 15) -> List[Dict]:
        """Ejecuta la simulación desde la generación actual hasta alcanzar `generaciones`."""
        while self.generacion < generaciones:
            self.paso()
        return self.historial

    def _conteos_actuales(self) -> Dict[str, int]:
        s_count = sum(1 for row in self.estados for val in row if val == self.S)
        i_count = sum(1 for row in self.estados for val in row if val == self.I)
        r_count = sum(1 for row in self.estados for val in row if val == self.R)
        return {"S": s_count, "I": i_count, "R": r_count}

    def _registrar_generacion(self) -> None:
        conteos = self._conteos_actuales()
        self.historial.append(
            {
                "generacion": self.generacion,
                "S": conteos["S"],
                "I": conteos["I"],
                "R": conteos["R"],
            }
        )
        self.snapshots.append(
            {
                "generacion": self.generacion,
                "conteos": conteos,
                "grilla": [row[:] for row in self.estados],
                "tiempos": [row[:] for row in self.tiempo_infeccion],
            }
        )

    def obtener_estado(self) -> Dict:
        """Devuelve el snapshot completo de la generación actual."""
        conteos = self._conteos_actuales()
        return {
            "generacion": self.generacion,
            "filas": self.filas,
            "columnas": self.columnas,
            "umbral": self.umbral,
            "duracion_infeccion": self.duracion_infeccion,
            "distribucion": self.distribucion,
            "posicion_cluster": self.posicion_cluster,
            "infectados_iniciales": self.infectados_iniciales,
            "conteos": conteos,
            "grilla": self.estados,
            "tiempos": self.tiempo_infeccion,
            "historial": self.historial,
            "snapshots": self.snapshots,
        }
