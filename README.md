# Laboratorio de Autómatas Celulares 10×10 (SIR y Dinámica Tumoral)

Aplicación interactiva para explorar y comparar modelos de simulación basados en **autómatas celulares en una cuadrícula de 10×10** con **vecindad de Moore** (8 vecinos) y **bordes absorbentes**, aplicada a dos casos de estudio:

1. **Caso 1 · Propagación Epidémica (SIR):** modelado de estados Susceptible (`0` / `S`), Infectado (`1` / `I`) y Recuperado (`2` / `R`) bajo umbrales de contagio, duración de infección y distribuciones iniciales (aleatoria o clúster).
2. **Caso 2 · Crecimiento de Tumor y Respuesta Inmunitaria:** microambiente tisular con estados Sano (`0`), Tumor (`1`), Inmune (`2`) y Necrótico (`3`), evaluando proliferación tumoral, ataque inmunitario, vida útil celular y necrosis.

**Demo / Despliegue en línea:** [https://simulacion-propagacion-epidemia.onrender.com/](https://simulacion-propagacion-epidemia.onrender.com/)

---

## Estructura del proyecto

```text
simulacion_sir_ac/
├── app.py
├── README.md
├── backend/
│   ├── experimentos.py
│   ├── modelo_sir.py
│   ├── modelo_tumor.py
│   └── servidor.py
└── frontend/
    ├── index.html
    ├── styles.css
    └── app.js
```

---

## Explicación técnica del proyecto

### Arquitectura y stack tecnológico
* **Backend en Python (librería estándar):** `app.py` configura el host (`0.0.0.0`) y el puerto dinámico (`PORT`, por defecto `8000`) mediante variables de entorno para ejecutarse tanto en local como en servicios en la nube. `backend/servidor.py` levanta un servidor multihilo basado en `ThreadingHTTPServer` y `SimpleHTTPRequestHandler` que sirve los archivos estáticos de `frontend/` y expone puntos de acceso JSON (`/api/estado`, `/api/configurar`, `/api/paso`, `/api/ejecutar_lote`, `/api/reiniciar`, `/api/actualizar_grilla` y `/api/pruebas_comparativas`).
* **Modelos de simulación y experimentos:** `backend/modelo_sir.py` y `backend/modelo_tumor.py` encapsulan el estado de las cuadrículas, la evolución por generaciones y el historial de métricas, mientras que `backend/experimentos.py` automatiza pruebas comparativas entre escenarios sin alterar la simulación activa.
* **Frontend web interactivo:** `frontend/index.html`, `frontend/styles.css` y `frontend/app.js` gestionan la visualización de la cuadrícula `10×10`, los controles de ejecución (paso a paso, lote, tiempo real, pausa y reinicio), el editor manual con pinceles y las gráficas/tablas comparativas.

### Fundamentos de los autómatas celulares
* **Espacio y vecindad:** ambas simulaciones operan sobre una malla discreta de **10×10 celdas** con **actualización síncrona por generación**, **bordes absorbentes** (las coordenadas fuera del rango `0..9` no aportan vecinos) y **vecindad de Moore** (hasta 8 celdas adyacentes en horizontal, vertical y diagonal).
* **Caso 1 (SIR):** evalúa cada celda según el conteo de vecinos infectados (`1`). Un susceptible (`0`) puede infectarse (`1`) si alcanza el umbral configurado y supera la prueba probabilística de contagio; un infectado (`1`) acumula generaciones de infección y pasa a recuperado (`2`) al exceder la duración configurada (si la recuperación automática está activa); un recuperado (`2`) puede reinfestarse solo si la reinfección está habilitada y cumple el umbral con probabilidad reducida.
* **Caso 2 (Tumor e Inmunidad):** se ejecuta en dos fases por generación. Primero evalúa la transición de células sanas (`0`) a tumorales (`1`) según el umbral de vecinos tumorales y el avance hacia estado necrótico (`3`) por edad tumoral; luego procesa las células inmunes (`2`) verificando su vida útil, atacando células tumorales adyacentes para volverlas necróticas (`3`) (con opción de muerte tras combate) o desplazándose hacia tumores / casillas libres según la estrategia configurada.

---

## Requisitos y ejecución

1. Asegúrate de tener **Python 3** instalado en tu equipo (el proyecto utiliza la biblioteca estándar de Python sin dependencias externas obligatorias).
2. Abre una terminal dentro del directorio del proyecto y ejecuta:

```bash
python app.py
```

3. Abre la dirección indicada en consola (o visita directamente [https://simulacion-propagacion-epidemia.onrender.com/](https://simulacion-propagacion-epidemia.onrender.com/) para la versión desplegada).

---

## Funcionalidades principales

* **Cambio de caso de estudio:** alterna entre **Propagación Epidémica (SIR)** y **Crecimiento de Tumor y Respuesta Inmunitaria**, actualizando métricas, leyendas, parámetros y fundamentos teóricos.
* **Escenarios preconfigurados y casos predeterminados:** carga configuraciones listas con un clic. En los experimentos aleatorios (`Exp 1 · Umbral 2 (Aleatoria)` y `Exp 2 · Umbral 3 (Aleatoria)`), cada selección genera una nueva distribución inicial aleatoria manteniendo el umbral configurado.
* **Edición interactiva de la cuadrícula 10×10:** pinta celdas directamente sobre el mapa con pinceles por estado y controla la ejecución paso a paso, por lote, en tiempo real, en pausa o reiniciando.
* **Comparación entre Escenario 1 y Escenario 2:** contrasta métricas clave, tablas de **Pico Máximo por Escenario** y **Composición Final por Escenario**, y gráficas comparativas de curva principal y barras agrupadas.

---