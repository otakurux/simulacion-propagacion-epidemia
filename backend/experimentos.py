"""
Script para ejecutar los 3 experimentos del Caso de Estudio 1 desde consola
y exportar resúmenes CSV/JSON en la carpeta `resultados/`.
"""

import csv
import json
import os
from typing import Dict, List

from modelo_sir import SimulacionSIR

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RESULTADOS_DIR = os.path.join(BASE_DIR, "resultados")


def ejecutar_experimentos(generaciones: int = 15, semilla: int = 42) -> Dict[str, List[Dict]]:
    os.makedirs(RESULTADOS_DIR, exist_ok=True)

    configuraciones = {
        "experimento_1_umbral2_aleatorio": SimulacionSIR(
            umbral=2, distribucion="aleatoria", infectados_iniciales=10, semilla=semilla
        ),
        "experimento_2_umbral3_aleatorio": SimulacionSIR(
            umbral=3, distribucion="aleatoria", infectados_iniciales=10, semilla=semilla
        ),
        "experimento_3a_umbral2_cluster": SimulacionSIR(
            umbral=2,
            distribucion="cluster",
            posicion_cluster="centro",
            infectados_iniciales=10,
            semilla=semilla,
        ),
        "experimento_3b_umbral3_cluster": SimulacionSIR(
            umbral=3,
            distribucion="cluster",
            posicion_cluster="centro",
            infectados_iniciales=10,
            semilla=semilla,
        ),
    }

    reporte: Dict[str, List[Dict]] = {}

    for nombre, sim in configuraciones.items():
        historial = sim.simular_hasta(generaciones=generaciones)
        reporte[nombre] = historial

        estado_final = historial[-1]
        pico_infectados = max(item["I"] for item in historial)
        print(
            f"[{nombre}] Gen {estado_final['generacion']} -> "
            f"S: {estado_final['S']}, I: {estado_final['I']}, R: {estado_final['R']} "
            f"(Pico I: {pico_infectados})"
        )

    # Guardar JSON consolidado
    ruta_json = os.path.join(RESULTADOS_DIR, "experimentos_sir.json")
    with open(ruta_json, "w", encoding="utf-8") as f:
        json.dump(reporte, f, indent=2, ensure_ascii=False)

    # Guardar CSV consolidado
    ruta_csv = os.path.join(RESULTADOS_DIR, "experimentos_sir.csv")
    with open(ruta_csv, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["experimento", "generacion", "S", "I", "R"])
        for exp_nombre, filas in reporte.items():
            for fila in filas:
                writer.writerow([exp_nombre, fila["generacion"], fila["S"], fila["I"], fila["R"]])

    print(f"\nArchivos guardados en:\n - {ruta_json}\n - {ruta_csv}")
    return reporte


if __name__ == "__main__":
    ejecutar_experimentos(generaciones=15, semilla=42)
