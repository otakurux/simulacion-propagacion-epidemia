from __future__ import annotations

from typing import Dict, List, Optional

from backend.modelo_sir import SimulacionSIRAC
from backend.modelo_tumor import SimulacionTumorAC


def ejecutar_pruebas_comparativas_sir(
    generaciones: int = 15,
    semilla: Optional[int] = 42,
    posicion_cluster: str = "centro",
    duracion_infeccion: int = 2,
    probabilidad_contagio: float = 1.0,
    recuperacion_automatica: bool = True,
    reinfeccion_habilitada: bool = False,
) -> Dict[str, object]:
    """Ejecuta escenarios comparativos del Caso 1 (Epidemia SIR)."""
    gens = max(1, min(100, int(generaciones)))
    escenarios_cfg = [
        {
            "id": "exp1",
            "nombre": "Experimento 1 · Umbral 2 (Aleatoria)",
            "umbral": 2,
            "distribucion": "aleatoria",
            "posicion_cluster": posicion_cluster,
            "infectados_iniciales": 10,
        },
        {
            "id": "exp2",
            "nombre": "Experimento 2 · Umbral 3 (Aleatoria)",
            "umbral": 3,
            "distribucion": "aleatoria",
            "posicion_cluster": posicion_cluster,
            "infectados_iniciales": 10,
        },
        {
            "id": "exp3_u2",
            "nombre": f"Experimento 3a · Umbral 2 (Clúster {posicion_cluster.title()})",
            "umbral": 2,
            "distribucion": "cluster",
            "posicion_cluster": posicion_cluster,
            "infectados_iniciales": 10,
        },
        {
            "id": "exp3_u3",
            "nombre": f"Experimento 3b · Umbral 3 (Clúster {posicion_cluster.title()})",
            "umbral": 3,
            "distribucion": "cluster",
            "posicion_cluster": posicion_cluster,
            "infectados_iniciales": 10,
        },
    ]

    resultados: List[Dict[str, object]] = []
    for cfg in escenarios_cfg:
        sim = SimulacionSIRAC(
            umbral=cfg["umbral"],
            distribucion=cfg["distribucion"],
            posicion_cluster=cfg["posicion_cluster"],
            infectados_iniciales=cfg["infectados_iniciales"],
            duracion_infeccion=duracion_infeccion,
            probabilidad_contagio=probabilidad_contagio,
            recuperacion_automatica=recuperacion_automatica,
            reinfeccion_habilitada=reinfeccion_habilitada,
            semilla=semilla,
        )
        sim.ejecutar_lote(gens)
        pico_i = max(item["I"] for item in sim.historial)
        gen_pico = next(item["generacion"] for item in sim.historial if item["I"] == pico_i)
        claves = [g for g in (0, 5, 15, gens) if g < len(sim.snapshots)]
        snapshots_clave = [sim.snapshots[g] for g in claves]

        resultados.append(
            {
                "id": cfg["id"],
                "nombre": cfg["nombre"],
                "umbral": cfg["umbral"],
                "distribucion": cfg["distribucion"],
                "posicion_cluster": cfg["posicion_cluster"],
                "pico_infectados": pico_i,
                "generacion_pico": gen_pico,
                "conteos_finales": sim.conteos(),
                "historial": sim.historial,
                "snapshots_clave": snapshots_clave,
            }
        )

    return {
        "caso": "sir",
        "generaciones": gens,
        "semilla": semilla,
        "escenarios": resultados,
    }


def ejecutar_pruebas_comparativas_tumor(
    generaciones: int = 15,
    semilla: Optional[int] = 42,
    umbral_proliferacion: int = 2,
    vida_inmune: int = 5,
    muerte_tras_combate: bool = False,
    destino_muerte_inmune: str = "sano",
) -> Dict[str, object]:
    """Ejecuta los 3 experimentos del Caso 2 (Crecimiento de Tumor y Respuesta Inmunitaria)."""
    gens = max(1, min(100, int(generaciones)))
    escenarios_cfg = [
        {
            "id": "exp_t1",
            "nombre": "Exp 1 · Respuesta Inmune Normal (15 I / 10 T)",
            "umbral_proliferacion": umbral_proliferacion,
            "distribucion_tumor": "cluster",
            "posicion_tumor": "centro",
            "tumor_inicial": 10,
            "inmunes_iniciales": 15,
        },
        {
            "id": "exp_t2",
            "nombre": "Exp 2 · Inmunosupresión (5 I / 10 T)",
            "umbral_proliferacion": umbral_proliferacion,
            "distribucion_tumor": "cluster",
            "posicion_tumor": "centro",
            "tumor_inicial": 10,
            "inmunes_iniciales": 5,
        },
        {
            "id": "exp_t3",
            "nombre": "Exp 3 · Hiperrespuesta / Inmunoterapia (30 I / 15 T)",
            "umbral_proliferacion": umbral_proliferacion,
            "distribucion_tumor": "cluster",
            "posicion_tumor": "centro",
            "tumor_inicial": 15,
            "inmunes_iniciales": 30,
        },
    ]

    resultados: List[Dict[str, object]] = []
    for cfg in escenarios_cfg:
        sim = SimulacionTumorAC(
            umbral_proliferacion=cfg["umbral_proliferacion"],
            distribucion_tumor=cfg["distribucion_tumor"],
            posicion_tumor=cfg["posicion_tumor"],
            tumor_inicial=cfg["tumor_inicial"],
            inmunes_iniciales=cfg["inmunes_iniciales"],
            vida_inmune=vida_inmune,
            muerte_tras_combate=muerte_tras_combate,
            destino_muerte_inmune=destino_muerte_inmune,
            semilla=semilla,
        )
        sim.ejecutar_lote(gens)
        pico_t = max(item["Tumor"] for item in sim.historial)
        gen_pico = next(item["generacion"] for item in sim.historial if item["Tumor"] == pico_t)
        claves = [g for g in (0, 5, 15, gens) if g < len(sim.snapshots)]
        snapshots_clave = [sim.snapshots[g] for g in claves]

        resultados.append(
            {
                "id": cfg["id"],
                "nombre": cfg["nombre"],
                "umbral_proliferacion": cfg["umbral_proliferacion"],
                "tumor_inicial": cfg["tumor_inicial"],
                "inmunes_iniciales": cfg["inmunes_iniciales"],
                "pico_tumor": pico_t,
                "generacion_pico": gen_pico,
                "conteos_finales": sim.conteos(),
                "historial": sim.historial,
                "snapshots_clave": snapshots_clave,
            }
        )

    return {
        "caso": "tumor",
        "generaciones": gens,
        "semilla": semilla,
        "escenarios": resultados,
    }
