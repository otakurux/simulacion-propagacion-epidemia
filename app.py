"""
Punto de entrada directo de la aplicación de simulación SIR.
Ejecuta `python app.py` para iniciar el sistema y abrir la interfaz en tu navegador.
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "backend"))

from servidor import iniciar_app

if __name__ == "__main__":
    iniciar_app()
