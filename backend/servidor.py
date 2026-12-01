"""
Aplicación única de simulación SIR (Caso de Estudio 1).
Al ejecutar `python app.py`:
1. Inicia el servidor local en un puerto disponible (por defecto 8000).
2. Abre automáticamente el navegador en la aplicación web.
3. Permite ejecutar animaciones de 0.5s por generación, elegir configuraciones de estudio,
   editar estados directamente en el mapa de cuadros 10x10 y comparar pruebas.
"""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import socket
import threading
from urllib.parse import urlparse
import webbrowser

from modelo_sir import SimulacionSIR

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
RESULTADOS_DIR = os.path.join(BASE_DIR, "resultados")


def _crear_simulacion_desde_datos(datos: dict) -> SimulacionSIR:
    umbral = int(datos.get("umbral", 2))
    if umbral not in (2, 3):
        umbral = 2

    distribucion = datos.get("distribucion", "aleatoria")
    if distribucion not in ("aleatoria", "cluster"):
        distribucion = "aleatoria"

    posicion_cluster = datos.get("posicion_cluster", "centro")
    if posicion_cluster not in ("centro", "esquina"):
        posicion_cluster = "centro"

    infectados_iniciales = int(datos.get("infectados_iniciales", 10))
    infectados_iniciales = max(1, min(infectados_iniciales, 100))

    semilla_raw = datos.get("semilla", 42)
    semilla = int(semilla_raw) if semilla_raw not in (None, "", "null") else None

    return SimulacionSIR(
        filas=10,
        columnas=10,
        umbral=umbral,
        duracion_infeccion=2,
        distribucion=distribucion,
        posicion_cluster=posicion_cluster,
        infectados_iniciales=infectados_iniciales,
        semilla=semilla,
    )


SIMULACION = _crear_simulacion_desde_datos(
    {
        "umbral": 2,
        "distribucion": "aleatoria",
        "posicion_cluster": "centro",
        "infectados_iniciales": 10,
        "semilla": 42,
    }
)


def _ejecutar_bateria_pruebas(generaciones: int = 15, semilla: int | None = 42, posicion_cluster: str = "centro") -> dict:
    """Ejecuta los escenarios clave del Caso de Estudio 1 y devuelve métricas comparativas."""
    escenarios = [
        {
            "id": "exp1",
            "nombre": "Estudio 1: Umbral = 2 · Aleatoria (10 I)",
            "umbral": 2,
            "distribucion": "aleatoria",
            "posicion_cluster": posicion_cluster,
        },
        {
            "id": "exp2",
            "nombre": "Estudio 2: Umbral = 3 · Aleatoria (10 I)",
            "umbral": 3,
            "distribucion": "aleatoria",
            "posicion_cluster": posicion_cluster,
        },
        {
            "id": "exp3_u2",
            "nombre": f"Estudio 3a: Umbral = 2 · Clúster {posicion_cluster}",
            "umbral": 2,
            "distribucion": "cluster",
            "posicion_cluster": posicion_cluster,
        },
        {
            "id": "exp3_u3",
            "nombre": f"Estudio 3b: Umbral = 3 · Clúster {posicion_cluster}",
            "umbral": 3,
            "distribucion": "cluster",
            "posicion_cluster": posicion_cluster,
        },
    ]

    resultados = []
    for esc in escenarios:
        sim = SimulacionSIR(
            filas=10,
            columnas=10,
            umbral=esc["umbral"],
            duracion_infeccion=2,
            distribucion=esc["distribucion"],
            posicion_cluster=esc["posicion_cluster"],
            infectados_iniciales=10,
            semilla=semilla,
        )
        sim.simular_hasta(generaciones)
        estado = sim.obtener_estado()
        pico_i = max(item["I"] for item in estado["historial"])
        gen_pico = next(item["generacion"] for item in estado["historial"] if item["I"] == pico_i)

        gens_clave = sorted({0, min(5, generaciones), generaciones})
        snapshots_clave = [
            estado["snapshots"][g] for g in gens_clave if g < len(estado["snapshots"])
        ]

        resultados.append(
            {
                "id": esc["id"],
                "nombre": esc["nombre"],
                "umbral": esc["umbral"],
                "distribucion": esc["distribucion"],
                "posicion_cluster": esc["posicion_cluster"],
                "generaciones_simuladas": generaciones,
                "pico_infectados": pico_i,
                "generacion_pico": gen_pico,
                "conteos_finales": estado["conteos"],
                "historial": estado["historial"],
                "snapshots_clave": snapshots_clave,
            }
        )

    return {
        "semilla": semilla,
        "generaciones": generaciones,
        "escenarios": resultados,
    }


class SIRHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def log_message(self, format: str, *args) -> None:
        return

    def _enviar_json(self, payload: dict, status: int = 200) -> None:
        cuerpo = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(cuerpo)

    def _leer_cuerpo_json(self) -> dict:
        longitud = int(self.headers.get("Content-Length", 0))
        if longitud == 0:
            return {}
        raw = self.rfile.read(longitud)
        return json.loads(raw.decode("utf-8"))

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/estado":
            self._enviar_json(SIMULACION.obtener_estado())
            return
        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self) -> None:
        global SIMULACION
        parsed = urlparse(self.path)
        datos = self._leer_cuerpo_json()

        if parsed.path == "/api/configurar":
            SIMULACION = _crear_simulacion_desde_datos(datos)
            self._enviar_json(SIMULACION.obtener_estado())
            return

        if parsed.path == "/api/actualizar_grilla":
            grilla = datos.get("grilla", [])
            reiniciar_reloj = bool(datos.get("reiniciar_reloj", False))
            if "umbral" in datos:
                u = int(datos["umbral"])
                if u in (2, 3):
                    SIMULACION.umbral = u
            try:
                estado = SIMULACION.establecer_grilla_manual(grilla, reiniciar_reloj=reiniciar_reloj)
                self._enviar_json(estado)
            except ValueError as exc:
                self._enviar_json({"error": str(exc)}, status=400)
            return

        if parsed.path == "/api/paso":
            self._enviar_json(SIMULACION.paso())
            return

        if parsed.path == "/api/reiniciar":
            self._enviar_json(SIMULACION.reiniciar())
            return

        if parsed.path == "/api/ejecutar_lote":
            generaciones = int(datos.get("generaciones", 15))
            generaciones = max(1, min(generaciones, 100))
            SIMULACION.reiniciar()
            SIMULACION.simular_hasta(generaciones)
            self._enviar_json(SIMULACION.obtener_estado())
            return

        if parsed.path == "/api/pruebas_comparativas":
            generaciones = int(datos.get("generaciones", 15))
            generaciones = max(1, min(generaciones, 100))
            semilla_raw = datos.get("semilla", 42)
            semilla = int(semilla_raw) if semilla_raw not in (None, "", "null") else None
            posicion_cluster = datos.get("posicion_cluster", "centro")
            if posicion_cluster not in ("centro", "esquina"):
                posicion_cluster = "centro"

            reporte = _ejecutar_bateria_pruebas(
                generaciones=generaciones,
                semilla=semilla,
                posicion_cluster=posicion_cluster,
            )

            os.makedirs(RESULTADOS_DIR, exist_ok=True)
            with open(os.path.join(RESULTADOS_DIR, "ultimo_reporte_pruebas.json"), "w", encoding="utf-8") as f:
                json.dump(reporte, f, indent=2, ensure_ascii=False)

            self._enviar_json(reporte)
            return

        self._enviar_json({"error": "Ruta no encontrada"}, status=404)


def _buscar_puerto_disponible(host: str, puerto_preferido: int = 8000) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, puerto_preferido))
            return puerto_preferido
        except OSError:
            s.bind((host, 0))
            return s.getsockname()[1]


def iniciar_app(host: str = "127.0.0.1", puerto_preferido: int = 8000, abrir_navegador: bool = True) -> None:
    puerto = _buscar_puerto_disponible(host, puerto_preferido)
    url = f"http://{host}:{puerto}"
    servidor = ThreadingHTTPServer((host, puerto), SIRHandler)

    print("=======================================================")
    print(" Aplicación de Simulación SIR (Autómata Celular)")
    print(f" URL activa: {url}")
    print(" Cierra esta ventana o presiona Ctrl+C para salir.")
    print("=======================================================")

    if abrir_navegador:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nAplicación detenida.")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    iniciar_app()
