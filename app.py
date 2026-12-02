from __future__ import annotations

import os
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
if str(RAIZ) not in sys.path:
    sys.path.insert(0, str(RAIZ))

from backend.servidor import iniciar_app  # noqa: E402


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    abrir = os.environ.get("ABRIR_NAVEGADOR", "0").lower() in ("1", "true", "yes")
    iniciar_app(host=host, port=port, abrir_navegador=abrir)