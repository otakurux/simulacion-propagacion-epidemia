const ESTADOS = { S: 0, I: 1, R: 2 };
const INTERVALO_TIEMPO_REAL_MS = 500; // 0.5 segundos exactos entre generaciones

let estadoSim = {
  generacion: 0,
  filas: 10,
  columnas: 10,
  umbral: 2,
  distribucion: "aleatoria",
  posicion_cluster: "centro",
  infectados_iniciales: 10,
  conteos: { S: 90, I: 10, R: 0 },
  grilla: [],
  tiempos: [],
  historial: [],
  snapshots: [],
};

let grillaPrevia = null;
let pincelActivo = ESTADOS.I;
let pintandoArrastre = false;
let backendDisponible = false;
let timerTiempoReal = null;
let ultimoReporteComparativa = null;

function crearSimLocal(config) {
  const filas = 10;
  const columnas = 10;
  const umbral = Number(config.umbral) || 2;
  const distribucion = config.distribucion || "aleatoria";
  const posicionCluster = config.posicion_cluster || "centro";
  const infectadosIniciales = Math.max(0, Math.min(100, Number(config.infectados_iniciales) ?? 10));

  let grilla = Array.from({ length: filas }, () => Array(columnas).fill(ESTADOS.S));
  let tiempos = Array.from({ length: filas }, () => Array(columnas).fill(0));

  const coords = [];
  for (let r = 0; r < filas; r++) {
    for (let c = 0; c < columnas; c++) {
      coords.push([r, c]);
    }
  }

  let elegidos = [];
  if (distribucion === "cluster") {
    const obj = posicionCluster === "esquina" ? [0, 0] : [(filas - 1) / 2, (columnas - 1) / 2];
    coords.sort((a, b) => {
      const da = (a[0] - obj[0]) ** 2 + (a[1] - obj[1]) ** 2;
      const db = (b[0] - obj[0]) ** 2 + (b[1] - obj[1]) ** 2;
      return da - db || a[0] - b[0] || a[1] - b[1];
    });
    elegidos = coords.slice(0, infectadosIniciales);
  } else {
    const copia = [...coords];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    elegidos = copia.slice(0, infectadosIniciales);
  }

  for (const [r, c] of elegidos) {
    grilla[r][c] = ESTADOS.I;
    tiempos[r][c] = 0;
  }

  function contarVecinosI(r, c) {
    let total = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < filas && nc >= 0 && nc < columnas && grilla[nr][nc] === ESTADOS.I) {
          total++;
        }
      }
    }
    return total;
  }

  function conteos() {
    let S = 0, I = 0, R = 0;
    for (let r = 0; r < filas; r++) {
      for (let c = 0; c < columnas; c++) {
        if (grilla[r][c] === ESTADOS.S) S++;
        else if (grilla[r][c] === ESTADOS.I) I++;
        else if (grilla[r][c] === ESTADOS.R) R++;
      }
    }
    return { S, I, R };
  }

  let generacion = 0;
  const historial = [{ generacion: 0, ...conteos() }];
  const snapshots = [
    {
      generacion: 0,
      conteos: conteos(),
      grilla: grilla.map((row) => [...row]),
      tiempos: tiempos.map((row) => [...row]),
    },
  ];

  function snapshot() {
    return {
      generacion,
      filas,
      columnas,
      umbral,
      distribucion,
      posicion_cluster: posicionCluster,
      infectados_iniciales: infectadosIniciales,
      conteos: conteos(),
      grilla: grilla.map((row) => [...row]),
      tiempos: tiempos.map((row) => [...row]),
      historial: historial.map((item) => ({ ...item })),
      snapshots: snapshots.map((s) => ({
        ...s,
        grilla: s.grilla.map((row) => [...row]),
        tiempos: s.tiempos.map((row) => [...row]),
      })),
    };
  }

  function establecerGrillaManual(nuevaGrilla, reiniciarReloj) {
    for (let r = 0; r < filas; r++) {
      for (let c = 0; c < columnas; c++) {
        const val = Number(nuevaGrilla[r][c]);
        const prev = grilla[r][c];
        grilla[r][c] = [0, 1, 2].includes(val) ? val : ESTADOS.S;
        if (grilla[r][c] === ESTADOS.I) {
          if (reiniciarReloj || prev !== ESTADOS.I) tiempos[r][c] = 0;
        } else {
          tiempos[r][c] = 0;
        }
      }
    }
    if (reiniciarReloj) {
      generacion = 0;
      historial.length = 0;
      snapshots.length = 0;
      const cnt = conteos();
      historial.push({ generacion: 0, ...cnt });
      snapshots.push({
        generacion: 0,
        conteos: cnt,
        grilla: grilla.map((row) => [...row]),
        tiempos: tiempos.map((row) => [...row]),
      });
    } else {
      const cnt = conteos();
      if (historial.length) historial[historial.length - 1] = { generacion, ...cnt };
      if (snapshots.length) {
        snapshots[snapshots.length - 1] = {
          generacion,
          conteos: cnt,
          grilla: grilla.map((row) => [...row]),
          tiempos: tiempos.map((row) => [...row]),
        };
      }
    }
    return snapshot();
  }

  function paso() {
    const nextGrilla = Array.from({ length: filas }, () => Array(columnas).fill(ESTADOS.S));
    const nextTiempos = Array.from({ length: filas }, () => Array(columnas).fill(0));

    for (let r = 0; r < filas; r++) {
      for (let c = 0; c < columnas; c++) {
        const est = grilla[r][c];
        const t = tiempos[r][c];
        if (est === ESTADOS.S) {
          if (contarVecinosI(r, c) >= umbral) {
            nextGrilla[r][c] = ESTADOS.I;
            nextTiempos[r][c] = 0;
          } else {
            nextGrilla[r][c] = ESTADOS.S;
          }
        } else if (est === ESTADOS.I) {
          if (t < 1) {
            nextGrilla[r][c] = ESTADOS.I;
            nextTiempos[r][c] = t + 1;
          } else {
            nextGrilla[r][c] = ESTADOS.R;
          }
        } else {
          nextGrilla[r][c] = ESTADOS.R;
        }
      }
    }

    grilla = nextGrilla;
    tiempos = nextTiempos;
    generacion++;
    const cnt = conteos();
    historial.push({ generacion, ...cnt });
    snapshots.push({
      generacion,
      conteos: cnt,
      grilla: grilla.map((row) => [...row]),
      tiempos: tiempos.map((row) => [...row]),
    });
    return snapshot();
  }

  return { snapshot, paso, establecerGrillaManual };
}

let simLocal = crearSimLocal({ umbral: 2, distribucion: "aleatoria", posicion_cluster: "centro", infectados_iniciales: 10 });

async function apiPost(ruta, body = {}) {
  const res = await fetch(ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Error en respuesta del servidor");
  return res.json();
}

async function verificarBackend() {
  const badge = document.getElementById("backend-status");
  try {
    const res = await fetch("/api/estado");
    if (!res.ok) throw new Error("Sin API");
    const data = await res.json();
    backendDisponible = true;
    estadoSim = data;
    badge.textContent = "Motor Python activo";
    badge.className = "status-pill pill-online";
  } catch {
    backendDisponible = false;
    estadoSim = simLocal.snapshot();
    badge.textContent = "Modo local activo";
    badge.className = "status-pill pill-offline";
  }
  renderizarTodo(false);
  dibujarGraficasComparativaVacias();
}

function leerFormulario() {
  return {
    umbral: Number(document.getElementById("umbral-select").value),
    distribucion: document.getElementById("distribucion-select").value,
    posicion_cluster: document.getElementById("cluster-pos-select").value,
    infectados_iniciales: Number(document.getElementById("infectados-input").value) ?? 10,
    semilla: document.getElementById("semilla-input").value,
  };
}

function actualizarEstadoTiempoReal(activa) {
  const pill = document.getElementById("anim-indicator");
  const btnStart = document.getElementById("btn-iniciar-sim");
  const btnPause = document.getElementById("btn-pausar-continuar");
  const liveTag = document.getElementById("live-gen-tag");
  const tickInfo = document.getElementById("rt-tick-info");

  if (activa) {
    pill.textContent = `En vivo · Gen ${estadoSim.generacion}`;
    pill.className = "status-pill pill-live";
    btnStart.textContent = "Simulación en Curso";
    btnStart.classList.add("is-running");
    btnPause.textContent = "Pausar";
    btnPause.classList.remove("is-paused-active");
    liveTag.textContent = `Gen ${estadoSim.generacion} · Tiempo real (0.5s)`;
    tickInfo.textContent = "Actualizando cada 500 ms...";
  } else {
    pill.textContent = `Pausado · Gen ${estadoSim.generacion}`;
    pill.className = "status-pill pill-idle";
    btnStart.textContent = "Iniciar Simulación";
    btnStart.classList.remove("is-running");
    btnPause.textContent = estadoSim.generacion > 0 ? "Continuar" : "Pausar / Continuar";
    btnPause.classList.toggle("is-paused-active", estadoSim.generacion > 0);
    liveTag.textContent = `Gen ${estadoSim.generacion} · En pausa`;
    tickInfo.textContent = "Tiempo real: 500 ms / gen";
  }
}

function arrancarIntervaloTiempoReal() {
  if (timerTiempoReal) clearInterval(timerTiempoReal);
  actualizarEstadoTiempoReal(true);
  timerTiempoReal = setInterval(async () => {
    await avanzarPaso(true);
    actualizarEstadoTiempoReal(true);
  }, INTERVALO_TIEMPO_REAL_MS);
}

function detenerSimulacion() {
  if (timerTiempoReal) {
    clearInterval(timerTiempoReal);
    timerTiempoReal = null;
  }
  actualizarEstadoTiempoReal(false);
}

function iniciarSimulacionDesdeCero() {
  arrancarIntervaloTiempoReal();
}

function pausarOContinuarSimulacion() {
  if (timerTiempoReal) {
    detenerSimulacion();
  } else {
    arrancarIntervaloTiempoReal();
  }
}

async function reiniciarSimulacion() {
  detenerSimulacion();
  grillaPrevia = null;
  if (backendDisponible) {
    estadoSim = await apiPost("/api/reiniciar");
  } else {
    simLocal = crearSimLocal(leerFormulario());
    estadoSim = simLocal.snapshot();
  }
  renderizarTodo(false);
  actualizarEstadoTiempoReal(false);
}

async function configurarYReiniciar() {
  detenerSimulacion();
  grillaPrevia = null;
  const cfg = leerFormulario();
  if (backendDisponible) {
    estadoSim = await apiPost("/api/configurar", cfg);
  } else {
    simLocal = crearSimLocal(cfg);
    estadoSim = simLocal.snapshot();
  }
  renderizarTodo(false);
  actualizarEstadoTiempoReal(false);
}

async function avanzarPaso(animarCambio = true) {
  grillaPrevia = estadoSim.grilla.map((row) => [...row]);
  if (backendDisponible) {
    estadoSim = await apiPost("/api/paso");
  } else {
    estadoSim = simLocal.paso();
  }
  renderizarTodo(animarCambio);
}

async function simularLote(generaciones = 15) {
  detenerSimulacion();
  grillaPrevia = estadoSim.grilla.map((row) => [...row]);
  if (backendDisponible) {
    estadoSim = await apiPost("/api/ejecutar_lote", { generaciones });
  } else {
    simLocal = crearSimLocal(leerFormulario());
    while (simLocal.snapshot().generacion < generaciones) {
      simLocal.paso();
    }
    estadoSim = simLocal.snapshot();
  }
  renderizarTodo(true);
  actualizarEstadoTiempoReal(false);
}

function saltarAGeneracion(genObjetivo) {
  detenerSimulacion();
  const snaps = estadoSim.snapshots || [];
  if (genObjetivo < snaps.length) {
    grillaPrevia = estadoSim.grilla.map((row) => [...row]);
    const snap = snaps[genObjetivo];
    estadoSim = {
      ...estadoSim,
      generacion: snap.generacion,
      conteos: snap.conteos,
      grilla: snap.grilla,
      tiempos: snap.tiempos,
    };
    renderizarGrilla(true);
    renderizarMetricas();
    actualizarEstadoTiempoReal(false);
  } else {
    simularLote(genObjetivo);
  }
}

async function guardarGrillaManual(nuevaGrilla) {
  const reiniciarReloj = document.getElementById("reset-clock-check").checked;
  const umbralActual = Number(document.getElementById("umbral-select").value);

  if (backendDisponible) {
    estadoSim = await apiPost("/api/actualizar_grilla", {
      grilla: nuevaGrilla,
      reiniciar_reloj: reiniciarReloj,
      umbral: umbralActual,
    });
  } else {
    estadoSim = simLocal.establecerGrillaManual(nuevaGrilla, reiniciarReloj);
  }
  renderizarMetricas();
  renderizarTabla();
  renderizarGrafico();
  actualizarEstadoTiempoReal(false);
}

async function pintarCuadro(r, c) {
  if (!estadoSim.grilla || !estadoSim.grilla[r]) return;
  if (estadoSim.grilla[r][c] === pincelActivo) return;

  detenerSimulacion();
  const copia = estadoSim.grilla.map((row) => [...row]);
  copia[r][c] = pincelActivo;
  estadoSim.grilla = copia;
  renderizarGrilla(false);
  await guardarGrillaManual(copia);
}

async function limpiarTodoSusceptible() {
  detenerSimulacion();
  grillaPrevia = estadoSim.grilla.map((row) => [...row]);
  const vacia = Array.from({ length: 10 }, () => Array(10).fill(ESTADOS.S));
  estadoSim.grilla = vacia;
  renderizarGrilla(true);
  await guardarGrillaManual(vacia);
}

async function seleccionarEstudio(studyId) {
  document.querySelectorAll(".study-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.study === studyId);
  });

  const umbralSel = document.getElementById("umbral-select");
  const distSel = document.getElementById("distribucion-select");
  const posSel = document.getElementById("cluster-pos-select");
  const infInp = document.getElementById("infectados-input");

  if (studyId === "exp1") {
    umbralSel.value = "2";
    distSel.value = "aleatoria";
    infInp.value = "10";
    await configurarYReiniciar();
  } else if (studyId === "exp2") {
    umbralSel.value = "3";
    distSel.value = "aleatoria";
    infInp.value = "10";
    await configurarYReiniciar();
  } else if (studyId === "exp3_centro_u2") {
    umbralSel.value = "2";
    distSel.value = "cluster";
    posSel.value = "centro";
    infInp.value = "10";
    await configurarYReiniciar();
  } else if (studyId === "exp3_centro_u3") {
    umbralSel.value = "3";
    distSel.value = "cluster";
    posSel.value = "centro";
    infInp.value = "10";
    await configurarYReiniciar();
  } else if (studyId === "exp3_esquina_u2") {
    umbralSel.value = "2";
    distSel.value = "cluster";
    posSel.value = "esquina";
    infInp.value = "10";
    await configurarYReiniciar();
  } else if (studyId === "inmunidad_previa") {
    umbralSel.value = "2";
    distSel.value = "aleatoria";
    infInp.value = "10";
    await configurarYReiniciar();
    const copia = estadoSim.grilla.map((row) => [...row]);
    let colocadosR = 0;
    for (let r = 0; r < 10 && colocadosR < 15; r += 2) {
      for (let c = 0; c < 10 && colocadosR < 15; c += 3) {
        if (copia[r][c] === ESTADOS.S) {
          copia[r][c] = ESTADOS.R;
          colocadosR++;
        }
      }
    }
    estadoSim.grilla = copia;
    renderizarGrilla(false);
    await guardarGrillaManual(copia);
  }
}

async function ejecutarComparativa() {
  detenerSimulacion();
  const gens = Math.max(1, Math.min(50, Number(document.getElementById("gens-prueba-input").value) || 15));
  const cfg = leerFormulario();

  let reporte;
  if (backendDisponible) {
    reporte = await apiPost("/api/pruebas_comparativas", {
      generaciones: gens,
      semilla: cfg.semilla,
      posicion_cluster: cfg.posicion_cluster,
    });
  } else {
    const configs = [
      { id: "exp1", nombre: "Estudio 1 · U2 Aleatoria", umbral: 2, distribucion: "aleatoria", posicion_cluster: cfg.posicion_cluster },
      { id: "exp2", nombre: "Estudio 2 · U3 Aleatoria", umbral: 3, distribucion: "aleatoria", posicion_cluster: cfg.posicion_cluster },
      { id: "exp3_u2", nombre: "Estudio 3a · U2 Clúster", umbral: 2, distribucion: "cluster", posicion_cluster: cfg.posicion_cluster },
      { id: "exp3_u3", nombre: "Estudio 3b · U3 Clúster", umbral: 3, distribucion: "cluster", posicion_cluster: cfg.posicion_cluster },
    ];
    const escenarios = configs.map((c) => {
      const s = crearSimLocal({ ...c, infectados_iniciales: 10 });
      let snap = s.snapshot();
      while (snap.generacion < gens) snap = s.paso();
      const picoI = Math.max(...snap.historial.map((h) => h.I));
      const genPico = snap.historial.find((h) => h.I === picoI)?.generacion ?? 0;
      return {
        ...c,
        pico_infectados: picoI,
        generacion_pico: genPico,
        conteos_finales: snap.conteos,
        historial: snap.historial,
        snapshots_clave: snap.snapshots,
      };
    });
    reporte = { generaciones: gens, escenarios };
  }

  ultimoReporteComparativa = reporte;
  renderizarTablaComparativa(reporte);
  dibujarGraficaPicoInfectados(reporte);
  dibujarGraficaDistribucionFinal(reporte);
}

function dibujarGraficasComparativaVacias() {
  for (const id of ["comp-peak-chart", "comp-stacked-chart"]) {
    const canvas = document.getElementById(id);
    if (!canvas) continue;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 12px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Ejecuta 'Ejecutar Comparativa' para visualizar los gráficos", canvas.width / 2, canvas.height / 2);
    ctx.textAlign = "start";
  }
}

function dibujarGraficaPicoInfectados(reporte) {
  const canvas = document.getElementById("comp-peak-chart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const escenarios = reporte.escenarios || [];
  if (!escenarios.length) return;

  const padLeft = 40;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 38;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;
  const maxVal = Math.max(20, ...escenarios.map((e) => e.pico_infectados));

  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.lineTo(padLeft + plotW, padTop + plotH);
  ctx.stroke();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 11px Inter, sans-serif";
  ctx.fillText(String(maxVal), 10, padTop + 8);
  ctx.fillText("0", 18, padTop + plotH + 4);

  const count = escenarios.length;
  const slotW = plotW / count;
  const barW = Math.min(48, slotW * 0.52);

  escenarios.forEach((esc, idx) => {
    const val = esc.pico_infectados;
    const barH = (val / maxVal) * plotH;
    const x = padLeft + idx * slotW + (slotW - barW) / 2;
    const y = padTop + plotH - barH;

    const grad = ctx.createLinearGradient(0, y, 0, padTop + plotH);
    grad.addColorStop(0, "#F97316");
    grad.addColorStop(1, "#8B5CF6");

    ctx.save();
    ctx.shadowColor = "rgba(249, 115, 22, 0.45)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, [8, 8, 2, 2]);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${val} (G${esc.generacion_pico})`, x + barW / 2, y - 6);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 10px Inter, sans-serif";
    const etiqueta = esc.nombre.replace(/^Estudio\s+/i, "").slice(0, 14);
    ctx.fillText(etiqueta, x + barW / 2, padTop + plotH + 16);
    ctx.textAlign = "start";
  });
}

function dibujarGraficaDistribucionFinal(reporte) {
  const canvas = document.getElementById("comp-stacked-chart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const escenarios = reporte.escenarios || [];
  if (!escenarios.length) return;

  const padLeft = 40;
  const padRight = 18;
  const padTop = 26;
  const padBottom = 38;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.lineTo(padLeft + plotW, padTop + plotH);
  ctx.stroke();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 11px Inter, sans-serif";
  ctx.fillText("100", 10, padTop + 8);
  ctx.fillText("0", 18, padTop + plotH + 4);

  const count = escenarios.length;
  const slotW = plotW / count;
  const barW = Math.min(48, slotW * 0.52);

  escenarios.forEach((esc, idx) => {
    const s = esc.conteos_finales.S;
    const i = esc.conteos_finales.I;
    const r = esc.conteos_finales.R;
    const total = Math.max(1, s + i + r);

    const hS = (s / total) * plotH;
    const hI = (i / total) * plotH;
    const hR = (r / total) * plotH;

    const x = padLeft + idx * slotW + (slotW - barW) / 2;
    let curY = padTop + plotH;

    // S (Verde neón)
    ctx.fillStyle = "#10B981";
    ctx.fillRect(x, curY - hS, barW, hS);
    curY -= hS;

    // I (Naranja neón)
    ctx.fillStyle = "#F97316";
    ctx.fillRect(x, curY - hI, barW, hI);
    curY -= hI;

    // R (Púrpura neón)
    ctx.fillStyle = "#8B5CF6";
    ctx.fillRect(x, curY - hR, barW, hR);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 10px Inter, sans-serif";
    ctx.textAlign = "center";
    const etiqueta = esc.nombre.replace(/^Estudio\s+/i, "").slice(0, 14);
    ctx.fillText(etiqueta, x + barW / 2, padTop + plotH + 16);
    ctx.textAlign = "start";
  });

  const ley = [
    { label: "S", color: "#10B981" },
    { label: "I", color: "#F97316" },
    { label: "R", color: "#8B5CF6" },
  ];
  ley.forEach((item, idx) => {
    const lx = w - 125 + idx * 38;
    ctx.fillStyle = item.color;
    ctx.fillRect(lx, 8, 9, 9);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "500 11px Inter, sans-serif";
    ctx.fillText(item.label, lx + 13, 16);
  });
}

function renderizarTablaComparativa(reporte) {
  const tbody = document.querySelector("#comparison-table tbody");
  const meta = document.getElementById("comparison-meta");
  meta.textContent = `Evaluado hasta Generación ${reporte.generaciones}`;
  tbody.innerHTML = "";

  reporte.escenarios.forEach((esc, idx) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${esc.nombre}</strong></td>
      <td>${esc.umbral}</td>
      <td>${esc.distribucion}</td>
      <td>${esc.pico_infectados} (Gen ${esc.generacion_pico})</td>
      <td>${esc.conteos_finales.S}</td>
      <td>${esc.conteos_finales.I}</td>
      <td>${esc.conteos_finales.R}</td>
      <td><button type="button" class="btn-mini" data-cargar-idx="${idx}">Cargar</button></td>
    `;
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll("[data-cargar-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const esc = reporte.escenarios[Number(btn.dataset.cargarIdx)];
      const ultimoSnap = esc.snapshots_clave[esc.snapshots_clave.length - 1];
      document.getElementById("umbral-select").value = String(esc.umbral);
      document.getElementById("distribucion-select").value = esc.distribucion;
      estadoSim = {
        ...estadoSim,
        generacion: ultimoSnap.generacion,
        umbral: esc.umbral,
        distribucion: esc.distribucion,
        conteos: ultimoSnap.conteos,
        grilla: ultimoSnap.grilla,
        tiempos: ultimoSnap.tiempos,
        historial: esc.historial,
        snapshots: esc.snapshots_clave,
      };
      renderizarTodo(true);
      actualizarEstadoTiempoReal(false);
      document.getElementById("sec-mapa").scrollIntoView({ behavior: "smooth" });
    });
  });
}

function renderizarGrilla(resaltarCambios = true) {
  const container = document.getElementById("grid-10x10");
  container.innerHTML = "";
  const etiquetas = { 0: "S", 1: "I", 2: "R" };
  const clases = { 0: "cell-s", 1: "cell-i", 2: "cell-r" };

  for (let r = 0; r < estadoSim.filas; r++) {
    for (let c = 0; c < estadoSim.columnas; c++) {
      const val = estadoSim.grilla[r][c];
      const tiempo = estadoSim.tiempos?.[r]?.[c] ?? 0;
      const cambio = resaltarCambios && grillaPrevia && grillaPrevia[r]?.[c] !== val;

      const cell = document.createElement("div");
      cell.className = `cell ${clases[val]}${cambio ? " changed-anim" : ""}`;
      cell.textContent = etiquetas[val];
      cell.title = `(${r}, ${c}) · ${etiquetas[val]} · Ciclo: ${tiempo} · Clic para cambiar`;

      cell.addEventListener("mousedown", (e) => {
        e.preventDefault();
        pintandoArrastre = true;
        pintarCuadro(r, c);
      });
      cell.addEventListener("mouseenter", () => {
        if (pintandoArrastre) pintarCuadro(r, c);
      });

      container.appendChild(cell);
    }
  }
}

function renderizarMetricas() {
  document.getElementById("gen-display").textContent = estadoSim.generacion;
  document.getElementById("s-display").textContent = estadoSim.conteos.S;
  document.getElementById("i-display").textContent = estadoSim.conteos.I;
  document.getElementById("r-display").textContent = estadoSim.conteos.R;
}

function renderizarTabla() {
  const tbody = document.querySelector("#history-table tbody");
  tbody.innerHTML = "";
  for (const item of estadoSim.historial) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.generacion}</td>
      <td>${item.S}</td>
      <td>${item.I}</td>
      <td>${item.R}</td>
    `;
    tbody.appendChild(tr);
  }
}

function renderizarGrafico() {
  const canvas = document.getElementById("sir-chart");
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const padLeft = 44;
  const padRight = 22;
  const padTop = 24;
  const padBottom = 28;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.lineTo(padLeft + plotW, padTop + plotH);
  ctx.stroke();

  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 11px Inter, sans-serif";
  for (const tick of [0, 50, 100]) {
    const y = padTop + plotH - (tick / 100) * plotH;
    ctx.fillText(String(tick), 12, y + 4);
  }

  const hist = estadoSim.historial || [];
  if (hist.length === 0) return;

  const maxX = Math.max(hist.length - 1, 1);

  function dibujarSerieConDegradado(clave, colorInicio, colorFin) {
    const gradStroke = ctx.createLinearGradient(padLeft, 0, padLeft + plotW, 0);
    gradStroke.addColorStop(0, colorInicio);
    gradStroke.addColorStop(1, colorFin);

    ctx.strokeStyle = gradStroke;
    ctx.lineWidth = 3;
    ctx.beginPath();
    hist.forEach((pt, idx) => {
      const x = padLeft + (idx / maxX) * plotW;
      const y = padTop + plotH - (pt[clave] / 100) * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const gradFill = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    gradFill.addColorStop(0, "rgba(59, 130, 246, 0.16)");
    gradFill.addColorStop(1, "rgba(59, 130, 246, 0)");

    ctx.lineTo(padLeft + ((hist.length - 1) / maxX) * plotW, padTop + plotH);
    ctx.lineTo(padLeft, padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = gradFill;
    ctx.fill();
  }

  dibujarSerieConDegradado("S", "#10B981", "#06B6D4");
  dibujarSerieConDegradado("I", "#F97316", "#8B5CF6");
  dibujarSerieConDegradado("R", "#8B5CF6", "#3B82F6");

  const leyendas = [
    { label: "S", color: "#10B981" },
    { label: "I", color: "#F97316" },
    { label: "R", color: "#8B5CF6" },
  ];
  leyendas.forEach((s, i) => {
    const lx = w - 135 + i * 42;
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, 8, 10, 10);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(s.label, lx + 15, 17);
  });
}

function renderizarTodo(resaltarCambios = true) {
  renderizarGrilla(resaltarCambios);
  renderizarMetricas();
  renderizarTabla();
  renderizarGrafico();
}

document.addEventListener("mouseup", () => {
  pintandoArrastre = false;
});

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-iniciar-sim").addEventListener("click", iniciarSimulacionDesdeCero);
  document.getElementById("btn-pausar-continuar").addEventListener("click", pausarOContinuarSimulacion);
  document.getElementById("btn-reiniciar-sim").addEventListener("click", reiniciarSimulacion);

  document.getElementById("config-form").addEventListener("submit", (e) => {
    e.preventDefault();
    configurarYReiniciar();
  });
  document.getElementById("btn-paso").addEventListener("click", () => avanzarPaso(true));
  document.getElementById("btn-lote15").addEventListener("click", () => simularLote(15));
  document.getElementById("btn-correr-pruebas").addEventListener("click", ejecutarComparativa);
  document.getElementById("btn-limpiar-s").addEventListener("click", limpiarTodoSusceptible);

  document.querySelectorAll(".study-item").forEach((btn) => {
    btn.addEventListener("click", () => seleccionarEstudio(btn.dataset.study));
  });

  document.querySelectorAll(".btn-brush").forEach((btn) => {
    btn.addEventListener("click", () => {
      pincelActivo = Number(btn.dataset.brush);
      document.querySelectorAll(".btn-brush").forEach((b) => {
        b.classList.toggle("active-brush", Number(b.dataset.brush) === pincelActivo);
      });
    });
  });

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => saltarAGeneracion(Number(btn.dataset.jump)));
  });

  verificarBackend();
});
