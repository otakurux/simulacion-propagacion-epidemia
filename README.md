# Aplicación de Simulación SIR — Autómata Celular (Caso de Estudio 1)

Aplicación unificada en **Python**, **HTML** y **CSS** para ejecutar la simulación del modelo SIR en una cuadrícula de **10 × 10** y realizar pruebas individuales o comparativas directamente desde la interfaz del sistema.

## Cómo arrancar la aplicación

1. Extrae el archivo `.zip`.
2. Abre una terminal en la carpeta `simulacion_sir_ac` y ejecuta:
   ```bash
   python app.py
   ```
   *(En Linux/macOS puede ser `python3 app.py`).*

La aplicación iniciará el servidor local y abrirá automáticamente tu navegador en la interfaz de simulación.

## Cómo hacer pruebas directamente desde el sistema

- **Pruebas rápidas por escenario:** Haz clic en **Prueba 1**, **Prueba 2**, **Prueba 3a** o **Prueba 3b** en el panel izquierdo para cargar y reiniciar ese escenario al instante.
- **Pruebas personalizadas:** Ajusta el **Umbral (2 o 3)**, la **Distribución Inicial (aleatoria o clúster)**, la **Posición del clúster**, los **Infectados iniciales** o la **Semilla**, y haz clic en **Iniciar / Aplicar Configuración**.
- **Avance de generaciones:** Usa **Avanzar 1 Gen**, **Auto-reproducir**, **Correr hasta Gen 15** o los accesos rápidos **Gen 0 / Gen 5 / Gen 15**.
- **Batería comparativa de pruebas:** Indica el número de generaciones y haz clic en **Ejecutar Todas las Pruebas** para comparar en una tabla todos los escenarios y cargar cualquiera en el visor con **Cargar en visor**.
