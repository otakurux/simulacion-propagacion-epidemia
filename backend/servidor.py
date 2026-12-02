from __future__ import annotations

import json
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import urlparse

from backend.experimentos import (
    ejecutar_pruebas_comparativas_sir,
    ejecutar_pruebas_comparativas_tumor,
)
from backend.modelo_sir import SimulacionSIRAC
from backend.modelo_tumor import SimulacionTumorAC

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"


def _parsear_semilla(valor: Any) -> Optional[int]:
    if valor is None or valor == "":
        return None
    try:
        return int(valor)
    except (TypeError, ValueError):
        return None


def _parsear_bool(valor: Any, defecto: bool = False) -> bool:
    if isinstance(valor, bool):
        return valor
    if isinstance(valor, str):
        return valor.lower() in ("1", "true", "si", "sí", "yes", "on")
    if isinstance(valor, (int, float)):
        return bool(valor)
    return defecto


class ManejadorSimulacion(SimpleHTTPRequestHandler):
    sim_sir = SimulacionSIRAC(
        umbral=2,
        distribucion="aleatoria",
        posicion_cluster="centro",
        infectados_iniciales=10,
        semilla=42,
    )
    sim_tumor = SimulacionTumorAC(
        umbral_proliferacion=2,
        distribucion_tumor="cluster",
        posicion_tumor="centro",
        tumor_inicial=10,
        inmunes_iniciales=15,
        vida_inmune=5,
        estrategia_movimiento_inmune="perseguir_tumor",
        generaciones_tumor_a_necrotico=0,
        semilla=42,
    )

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(FRONTEND_DIR), **kwargs)

    def _motor_actual(self, data: Optional[Dict[str, Any]] = None) -> Any:
        caso = (data or {}).get("caso")
        if caso == "tumor":
            return self.sim_tumor
        return self.sim_sir

    def _enviar_json(self, payload: Dict[str, Any], status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _leer_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return {}
        body = self.rfile.read(length).decode("utf-8")
        if not body.strip():
            return {}
        return json.loads(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/estado":
            query = parsed.query or ""
            if "caso=tumor" in query:
                self._enviar_json(self.sim_tumor.a_dict())
            else:
                self._enviar_json(self.sim_sir.a_dict())
            return
        if parsed.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        try:
            data = self._leer_json()
        except json.JSONDecodeError:
            self._enviar_json({"error": "JSON inválido"}, status=400)
            return

        caso = data.get("caso", "sir")

        if parsed.path == "/api/configurar":
            if caso == "tumor":
                semilla_raw = data.get("semilla", "")
                semilla = _parsear_semilla(semilla_raw)
                mantener = str(semilla_raw).strip() == ""
                self.sim_tumor.configurar(
                    umbral_proliferacion=data.get("umbral_proliferacion", data.get("umbral", 2)),
                    distribucion_tumor=data.get("distribucion_tumor", data.get("distribucion", "cluster")),
                    posicion_tumor=data.get("posicion_tumor", data.get("posicion_cluster", "centro")),
                    tumor_inicial=data.get("tumor_inicial", data.get("infectados_iniciales", 10)),
                    inmunes_iniciales=data.get("inmunes_iniciales", 15),
                    vida_inmune=data.get("vida_inmune", 5),
                    muerte_tras_combate=_parsear_bool(data.get("muerte_tras_combate"), False),
                    destino_muerte_inmune=data.get("destino_muerte_inmune", "sano"),
                    estrategia_movimiento_inmune=data.get("estrategia_movimiento_inmune", "perseguir_tumor"),
                    generaciones_tumor_a_necrotico=data.get("generaciones_tumor_a_necrotico", 0),
                    semilla=semilla,
                    mantener_semilla_si_vacia=mantener,
                )
                self._enviar_json(self.sim_tumor.a_dict())
            else:
                semilla_raw = data.get("semilla", "")
                semilla = _parsear_semilla(semilla_raw)
                mantener = str(semilla_raw).strip() == ""
                self.sim_sir.configurar(
                    umbral=data.get("umbral", 2),
                    distribucion=data.get("distribucion", "aleatoria"),
                    posicion_cluster=data.get("posicion_cluster", "centro"),
                    infectados_iniciales=data.get("infectados_iniciales", 10),
                    duracion_infeccion=data.get("duracion_infeccion", 2),
                    probabilidad_contagio=data.get("probabilidad_contagio", 1.0),
                    recuperacion_automatica=_parsear_bool(data.get("recuperacion_automatica"), True),
                    reinfeccion_habilitada=_parsear_bool(data.get("reinfeccion_habilitada"), False),
                    semilla=semilla,
                    mantener_semilla_si_vacia=mantener,
                )
                self._enviar_json(self.sim_sir.a_dict())
            return

        if parsed.path == "/api/paso":
            motor = self._motor_actual(data)
            motor.paso()
            self._enviar_json(motor.a_dict())
            return

        if parsed.path == "/api/ejecutar_lote":
            motor = self._motor_actual(data)
            gens = int(data.get("generaciones", 15))
            motor.ejecutar_lote(gens)
            self._enviar_json(motor.a_dict())
            return

        if parsed.path == "/api/reiniciar":
            motor = self._motor_actual(data)
            motor.reiniciar()
            self._enviar_json(motor.a_dict())
            return

        if parsed.path == "/api/actualizar_grilla":
            grilla = data.get("grilla")
            if not isinstance(grilla, list) or len(grilla) != 10:
                self._enviar_json({"error": "Grilla 10x10 inválida"}, status=400)
                return
            reiniciar_reloj = _parsear_bool(data.get("reiniciar_reloj"), True)
            if caso == "tumor":
                self.sim_tumor.actualizar_grilla_manual(
                    grilla,
                    reiniciar_reloj=reiniciar_reloj,
                    umbral_proliferacion=data.get("umbral_proliferacion", data.get("umbral")),
                    vida_inmune=data.get("vida_inmune"),
                    muerte_tras_combate=data.get("muerte_tras_combate"),
                    destino_muerte_inmune=data.get("destino_muerte_inmune"),
                    estrategia_movimiento_inmune=data.get("estrategia_movimiento_inmune"),
                    generaciones_tumor_a_necrotico=data.get("generaciones_tumor_a_necrotico"),
                )
                self._enviar_json(self.sim_tumor.a_dict())
            else:
                self.sim_sir.actualizar_grilla_manual(
                    grilla,
                    reiniciar_reloj=reiniciar_reloj,
                    umbral=data.get("umbral"),
                    duracion_infeccion=data.get("duracion_infeccion"),
                    probabilidad_contagio=data.get("probabilidad_contagio"),
                    recuperacion_automatica=data.get("recuperacion_automatica"),
                    reinfeccion_habilitada=data.get("reinfeccion_habilitada"),
                )
                self._enviar_json(self.sim_sir.a_dict())
            return

        if parsed.path == "/api/pruebas_comparativas":
            gens = int(data.get("generaciones", 15))
            semilla = _parsear_semilla(data.get("semilla", 42))
            if caso == "tumor":
                reporte = ejecutar_pruebas_comparativas_tumor(
                    generaciones=gens,
                    semilla=semilla if semilla is not None else 42,
                    umbral_proliferacion=int(data.get("umbral_proliferacion", 2)),
                    vida_inmune=int(data.get("vida_inmune", 5)),
                    muerte_tras_combate=_parsear_bool(data.get("muerte_tras_combate"), False),
                    destino_muerte_inmune=data.get("destino_muerte_inmune", "sano"),
                )
            else:
                pos = data.get("posicion_cluster", "centro")
                if pos not in ("centro", "esquina"):
                    pos = "centro"
                reporte = ejecutar_pruebas_comparativas_sir(
                    generaciones=gens,
                    semilla=semilla if semilla is not None else 42,
                    posicion_cluster=pos,
                    duracion_infeccion=int(data.get("duracion_infeccion", 2)),
                    probabilidad_contagio=float(data.get("probabilidad_contagio", 1.0)),
                    recuperacion_automatica=_parsear_bool(data.get("recuperacion_automatica"), True),
                    reinfeccion_habilitada=_parsear_bool(data.get("reinfeccion_habilitada"), False),
                )
            self._enviar_json(reporte)
            return

        self._enviar_json({"error": "Ruta no encontrada"}, status=404)

    def log_message(self, format: str, *args: Any) -> None:
        return


def iniciar_servidor(host: str = "127.0.0.1", port: int = 8000) -> ThreadingHTTPServer:
    servidor = ThreadingHTTPServer((host, port), ManejadorSimulacion)
    return servidor


def iniciar_app(host: str = "0.0.0.0", port: int = 8000, abrir_navegador: bool = False) -> None:
    servidor = iniciar_servidor(host=host, port=port)
    url = f"http://{host}:{port}"
    print(f"Servidor iniciado en {url}")
    if abrir_navegador:
        def _abrir() -> None:
            try:
                webbrowser.open(url)
            except Exception:
                pass
        threading.Timer(0.6, _abrir).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        servidor.server_close()
