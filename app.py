from __future__ import annotations

import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
if str(RAIZ) not in sys.path:
    sys.path.insert(0, str(RAIZ))

from backend.servidor import iniciar_app  # noqa: E402


if __name__ == "__main__":
    iniciar_app(host="127.0.0.1", port=8000, abrir_navegador=True)
