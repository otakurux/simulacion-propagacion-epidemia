# Laboratorio de Autómatas Celulares 10×10 (SIR y Dinámica Tumoral)

Aplicación interactiva para explorar y comparar modelos de simulación basados en **autómatas celulares en una cuadrícula de 10×10** con **vecindad de Moore** (8 vecinos) y **bordes absorbentes**, aplicada a dos casos de estudio:

1. **Caso 1 · Propagación Epidémica (SIR):** modelado de estados Susceptible (`0` / `S`), Infectado (`1` / `I`) y Recuperado (`2` / `R`) bajo umbrales de contagio, duración de infección y distribuciones iniciales (aleatoria o clúster).
2. **Caso 2 · Crecimiento de Tumor y Respuesta Inmunitaria:** microambiente tisular con estados Sano (`0`), Tumor (`1`), Inmune (`2`) y Necrótico (`3`), evaluando proliferación tumoral, ataque inmunitario, vida útil celular y necrosis.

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

## Requisitos y ejecución

1. Asegúrate de tener **Python 3** instalado en tu equipo.
2. Abre una terminal dentro del directorio del proyecto y ejecuta:

```bash
python app.py
```

3. Abre la dirección indicada en consola (o recarga la vista con `Ctrl + F5` si ya tenías la página abierta).

---

## Funcionalidades principales

* **Cambio de caso de estudio:** alterna entre **Propagación Epidémica (SIR)** y **Crecimiento de Tumor y Respuesta Inmunitaria**, actualizando métricas, leyendas, parámetros y fundamentos teóricos.
* **Escenarios preconfigurados y casos predeterminados:** carga configuraciones listas con un clic. En los experimentos aleatorios (`Exp 1 · Umbral 2 (Aleatoria)` y `Exp 2 · Umbral 3 (Aleatoria)`), cada selección genera una nueva distribución inicial aleatoria manteniendo el umbral configurado.
* **Edición interactiva de la cuadrícula 10×10:** pinta celdas directamente sobre el mapa con pinceles por estado y controla la ejecución paso a paso, por lote, en tiempo real, en pausa o reiniciando.
* **Comparación entre Escenario 1 y Escenario 2:** contrasta métricas clave, tablas de **Pico Máximo por Escenario** y **Composición Final por Escenario**, y gráficas comparativas de curva principal y barras agrupadas.

---

## Flujo de trabajo con Git

Para evitar subir archivos temporales, cachés o entornos locales, incluye un `.gitignore` adecuado antes de confirmar cambios:

```bash
git status
git add .
git commit -m "docs: agregar README del laboratorio de autómatas celulares"
git push
```