let casoActivo = "sir";
let pincelActivo = 1;
let pintandoArrastre = false;
let timerSimulacion = null;
let historialEjecuciones = [];
let comparativaActual = null;
let pestanaTeoriaActiva = "todo";

const estadoSir = {
  generacion: 0,
  umbral: 2,
  distribucion: "aleatoria",
  posicion_cluster: "centro",
  infectados_iniciales: 10,
  duracion_infeccion: 2,
  probabilidad_contagio: 1.0,
  recuperacion_automatica: true,
  reinfeccion_habilitada: false,
  semilla: 42,
  grilla: [],
  tiempos_infeccion: [],
  conteos: { S: 90, I: 10, R: 0 },
  historial: [],
};

const estadoTumor = {
  generacion: 0,
  umbral_proliferacion: 2,
  distribucion_tumor: "cluster",
  posicion_tumor: "centro",
  tumor_inicial: 10,
  inmunes_iniciales: 15,
  vida_inmune: 5,
  muerte_tras_combate: false,
  destino_muerte_inmune: "sano",
  estrategia_movimiento_inmune: "perseguir_tumor",
  generaciones_tumor_a_necrotico: 0,
  semilla: 42,
  grilla: [],
  edad_tumor: [],
  edad_inmune: [],
  conteos: { Sano: 75, Tumor: 10, Inmune: 15, Necrotico: 0 },
  historial: [],
};

function rngSeeded(seed) {
  let s = (Number(seed) || 42) >>> 0;
  return function () {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function vecinosMoore(r, c) {
  const res = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 10 && nc >= 0 && nc < 10) {
        res.push([nr, nc]);
      }
    }
  }
  return res;
}

function inicializarSir() {
  const rand = rngSeeded(estadoSir.semilla || Date.now());
  const g = Array.from({ length: 10 }, () => Array(10).fill(0));
  const tInf = Array.from({ length: 10 }, () => Array(10).fill(0));
  const totalInf = Math.max(1, Math.min(80, Number(estadoSir.infectados_iniciales) || 10));

  let coords = [];
  if (estadoSir.distribucion === "cluster") {
    const baseR = estadoSir.posicion_cluster === "esquina" ? 0 : 3;
    const baseC = estadoSir.posicion_cluster === "esquina" ? 0 : 3;
    for (let r = baseR; r < baseR + 4 && r < 10; r++) {
      for (let c = baseC; c < baseC + 4 && c < 10; c++) {
        coords.push([r, c]);
      }
    }
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        if (!coords.some(([rr, cc]) => rr === r && cc === c)) coords.push([r, c]);
      }
    }
  } else {
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) coords.push([r, c]);
    }
    for (let i = coords.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [coords[i], coords[j]] = [coords[j], coords[i]];
    }
  }

  for (let i = 0; i < totalInf && i < coords.length; i++) {
    const [r, c] = coords[i];
    g[r][c] = 1;
    tInf[r][c] = 1;
  }

  estadoSir.generacion = 0;
  estadoSir.grilla = g;
  estadoSir.tiempos_infeccion = tInf;
  recalcularConteosSir();
  estadoSir.historial = [{ gen: 0, ...estadoSir.conteos }];
}

function recalcularConteosSir() {
  let S = 0, I = 0, R = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const v = estadoSir.grilla[r][c];
      if (v === 1) I++;
      else if (v === 2) R++;
      else S++;
    }
  }
  estadoSir.conteos = { S, I, R };
}

function pasoSir() {
  const rand = rngSeeded((estadoSir.semilla || 42) + estadoSir.generacion * 97);
  const g = estadoSir.grilla;
  const ng = g.map((row) => [...row]);
  const nt = estadoSir.tiempos_infeccion.map((row) => [...row]);
  const umbral = Number(estadoSir.umbral) || 2;
  const dur = Math.max(1, Number(estadoSir.duracion_infeccion) || 2);
  const prob = Math.max(0, Math.min(1, Number(estadoSir.probabilidad_contagio ?? 1)));

  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const val = g[r][c];
      const vecI = vecinosMoore(r, c).filter(([nr, nc]) => g[nr][nc] === 1).length;

      if (val === 0) {
        if (vecI >= umbral && rand() <= prob) {
          ng[r][c] = 1;
          nt[r][c] = 1;
        }
      } else if (val === 1) {
        const edad = (estadoSir.tiempos_infeccion[r][c] || 1) + 1;
        if (estadoSir.recuperacion_automatica !== false && edad > dur) {
          ng[r][c] = 2;
          nt[r][c] = 0;
        } else {
          ng[r][c] = 1;
          nt[r][c] = edad;
        }
      } else if (val === 2 && estadoSir.reinfeccion_habilitada) {
        if (vecI >= umbral && rand() <= prob * 0.5) {
          ng[r][c] = 1;
          nt[r][c] = 1;
        }
      }
    }
  }

  estadoSir.generacion += 1;
  estadoSir.grilla = ng;
  estadoSir.tiempos_infeccion = nt;
  recalcularConteosSir();
  estadoSir.historial.push({ gen: estadoSir.generacion, ...estadoSir.conteos });
}

function inicializarTumor() {
  const rand = rngSeeded(estadoTumor.semilla || Date.now());
  const g = Array.from({ length: 10 }, () => Array(10).fill(0));
  const edadT = Array.from({ length: 10 }, () => Array(10).fill(0));
  const edadI = Array.from({ length: 10 }, () => Array(10).fill(0));

  const tInit = Math.max(1, Math.min(50, Number(estadoTumor.tumor_inicial) || 10));
  const iInit = Math.max(0, Math.min(50, Number(estadoTumor.inmunes_iniciales) || 15));

  let coordsT = [];
  if (estadoTumor.distribucion_tumor === "cluster") {
    const baseR = estadoTumor.posicion_tumor === "esquina" ? 0 : 3;
    const baseC = estadoTumor.posicion_tumor === "esquina" ? 0 : 3;
    for (let r = baseR; r < baseR + 4 && r < 10; r++) {
      for (let c = baseC; c < baseC + 4 && c < 10; c++) coordsT.push([r, c]);
    }
  }
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      if (!coordsT.some(([rr, cc]) => rr === r && cc === c)) coordsT.push([r, c]);
    }
  }
  if (estadoTumor.distribucion_tumor !== "cluster") {
    for (let i = coordsT.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [coordsT[i], coordsT[j]] = [coordsT[j], coordsT[i]];
    }
  }

  let colocadosT = 0;
  for (const [r, c] of coordsT) {
    if (colocadosT >= tInit) break;
    g[r][c] = 1;
    edadT[r][c] = 1;
    colocadosT++;
  }

  let colocadosI = 0;
  for (let r = 9; r >= 0 && colocadosI < iInit; r--) {
    for (let c = 9; c >= 0 && colocadosI < iInit; c--) {
      if (g[r][c] === 0) {
        g[r][c] = 2;
        edadI[r][c] = 1;
        colocadosI++;
      }
    }
  }

  estadoTumor.generacion = 0;
  estadoTumor.grilla = g;
  estadoTumor.edad_tumor = edadT;
  estadoTumor.edad_inmune = edadI;
  recalcularConteosTumor();
  estadoTumor.historial = [{ gen: 0, ...estadoTumor.conteos }];
}

function recalcularConteosTumor() {
  let Sano = 0, Tumor = 0, Inmune = 0, Necrotico = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const v = estadoTumor.grilla[r][c];
      if (v === 1) Tumor++;
      else if (v === 2) Inmune++;
      else if (v === 3) Necrotico++;
      else Sano++;
    }
  }
  estadoTumor.conteos = { Sano, Tumor, Inmune, Necrotico };
}

function pasoTumor() {
  const g = estadoTumor.grilla;
  const ng = g.map((row) => [...row]);
  const nEdadT = estadoTumor.edad_tumor.map((row) => [...row]);
  const nEdadI = estadoTumor.edad_inmune.map((row) => [...row]);

  const umb = Number(estadoTumor.umbral_proliferacion) || 2;
  const vidaMax = Math.max(1, Number(estadoTumor.vida_inmune) || 5);
  const gNec = Number(estadoTumor.generaciones_tumor_a_necrotico) || 0;

  // 1. Proliferacion y necrosis tumoral
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const val = g[r][c];
      if (val === 3) {
        ng[r][c] = 3;
      } else if (val === 0) {
        const vecT = vecinosMoore(r, c).filter(([nr, nc]) => g[nr][nc] === 1).length;
        if (vecT >= umb) {
          ng[r][c] = 1;
          nEdadT[r][c] = 1;
        }
      } else if (val === 1) {
        const edad = (estadoTumor.edad_tumor[r][c] || 1) + 1;
        if (gNec > 0 && edad >= gNec) {
          ng[r][c] = 3;
          nEdadT[r][c] = 0;
        } else {
          ng[r][c] = 1;
          nEdadT[r][c] = edad;
        }
      }
    }
  }

  // 2. Ataque y movimiento inmunitario
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      if (g[r][c] !== 2) continue;
      const edadActual = (estadoTumor.edad_inmune[r][c] || 1) + 1;
      const vecs = vecinosMoore(r, c);
      const tumoresVec = vecs.filter(([nr, nc]) => g[nr][nc] === 1 || ng[nr][nc] === 1);

      if (edadActual > vidaMax) {
        ng[r][c] = estadoTumor.destino_muerte_inmune === "necrotico" ? 3 : 0;
        nEdadI[r][c] = 0;
        continue;
      }

      if (tumoresVec.length > 0) {
        const [tr, tc] = tumoresVec[0];
        ng[tr][tc] = 3;
        nEdadT[tr][tc] = 0;
        if (estadoTumor.muerte_tras_combate) {
          ng[r][c] = estadoTumor.destino_muerte_inmune === "necrotico" ? 3 : 0;
          nEdadI[r][c] = 0;
        } else {
          ng[r][c] = 2;
          nEdadI[r][c] = edadActual;
        }
      } else {
        let dest = null;
        if (estadoTumor.estrategia_movimiento_inmune === "perseguir_tumor") {
          let mejorDist = Infinity;
          for (let rr = 0; rr < 10; rr++) {
            for (let cc = 0; cc < 10; cc++) {
              if (g[rr][cc] === 1) {
                const d = Math.abs(rr - r) + Math.abs(cc - c);
                if (d < mejorDist) mejorDist = d;
              }
            }
          }
          let mejorVecDist = mejorDist;
          for (const [nr, nc] of vecs) {
            if (ng[nr][nc] === 0) {
              let minD = Infinity;
              for (let rr = 0; rr < 10; rr++) {
                for (let cc = 0; cc < 10; cc++) {
                  if (g[rr][cc] === 1) {
                    const d = Math.abs(rr - nr) + Math.abs(cc - nc);
                    if (d < minD) minD = d;
                  }
                }
              }
              if (minD <= mejorVecDist) {
                mejorVecDist = minD;
                dest = [nr, nc];
              }
            }
          }
        } else if (estadoTumor.estrategia_movimiento_inmune !== "estatico") {
          const libres = vecs.filter(([nr, nc]) => ng[nr][nc] === 0);
          if (libres.length > 0) dest = libres[(r + c + estadoTumor.generacion) % libres.length];
        }

        if (dest) {
          ng[r][c] = 0;
          nEdadI[r][c] = 0;
          ng[dest[0]][dest[1]] = 2;
          nEdadI[dest[0]][dest[1]] = edadActual;
        } else {
          ng[r][c] = 2;
          nEdadI[r][c] = edadActual;
        }
      }
    }
  }

  estadoTumor.generacion += 1;
  estadoTumor.grilla = ng;
  estadoTumor.edad_tumor = nEdadT;
  estadoTumor.edad_inmune = nEdadI;
  recalcularConteosTumor();
  estadoTumor.historial.push({ gen: estadoTumor.generacion, ...estadoTumor.conteos });
}

function obtenerEstadoActual() {
  return casoActivo === "sir" ? estadoSir : estadoTumor;
}

function pasoActual() {
  if (casoActivo === "sir") pasoSir();
  else pasoTumor();
}

function reiniciarActual() {
  if (casoActivo === "sir") inicializarSir();
  else inicializarTumor();
}

function pausarSimulacion() {
  if (timerSimulacion) {
    clearInterval(timerSimulacion);
    timerSimulacion = null;
  }
  actualizarIndicadorAnimacion();
}

function iniciarSimulacion() {
  if (timerSimulacion) return;
  timerSimulacion = setInterval(() => {
    pasoActual();
    renderizarTodo(false);
  }, 500);
  actualizarIndicadorAnimacion();
}

function alternarPausa() {
  if (timerSimulacion) pausarSimulacion();
  else iniciarSimulacion();
}

function actualizarIndicadorAnimacion() {
  const st = obtenerEstadoActual();
  const ind = document.getElementById("anim-indicator");
  const tag = document.getElementById("live-gen-tag");
  const corriendo = Boolean(timerSimulacion);
  if (ind) ind.textContent = `${corriendo ? "Ejecutando" : "Pausado"} · Gen ${st.generacion}`;
  if (tag) tag.textContent = `Gen ${st.generacion} · ${corriendo ? "En tiempo real" : "En pausa"}`;
}

function renderizarControlesCaso() {
  const isSir = casoActivo === "sir";
  document.getElementById("main-title").textContent = isSir
    ? "Laboratorio de Automatas Celulares 10x10 · Caso 1: Propagacion Epidemica (SIR)"
    : "Laboratorio de Automatas Celulares 10x10 · Caso 2: Crecimiento de Tumor y Respuesta Inmunitaria";
  document.getElementById("main-subtitle").textContent = isSir
    ? "Tiempo real por generacion · Transicion 0.5s · Bordes absorbentes · Vecindad de Moore"
    : "Microambiente tisular 10x10 · Estados Sano, Tumor, Inmune, Necrotico · Vecindad de Moore";

  document.getElementById("tab-caso-sir").classList.toggle("active", isSir);
  document.getElementById("tab-caso-tumor").classList.toggle("active", !isSir);

  document.getElementById("case-explanation-box").innerHTML = isSir
    ? "<strong>Escenario A (Epidemia SIR):</strong> Cuadricula 10x10 con estados S (0), I (1) y R (2), vecindad de Moore y condicion inicial base de 90 susceptibles y 10 infectados."
    : "<strong>Escenario Propuesto (Tumor e Inmunidad):</strong> Cuadricula 10x10 con estados Sano (0), Tumor (1), Inmune (2) y Necrotico (3), modelando proliferacion tumoral, ataque inmunitario y necrosis.";

  const studyList = document.getElementById("study-list");
  const dynParams = document.getElementById("dynamic-params-container");
  const ruleCombos = document.getElementById("rule-combos-container");
  const brushGroup = document.getElementById("brush-group");
  const legendBox = document.getElementById("legend-box");

  if (isSir) {
    document.getElementById("m1-label").textContent = "Susceptibles (S)";
    document.getElementById("m2-label").textContent = "Infectados (I)";
    document.getElementById("m3-label").textContent = "Recuperados (R)";
    document.getElementById("m1-sub").textContent = "Estado 0 · Vecindad Moore";
    document.getElementById("m2-sub").textContent = "Estado 1 · Contagio activo";
    document.getElementById("m3-sub").textContent = "Estado 2 · Recuperado";

    studyList.innerHTML = `
      <button type="button" class="study-chip" data-preset="sir_exp1">Exp 1 · Umbral 2 (Aleatoria)</button>
      <button type="button" class="study-chip" data-preset="sir_exp2">Exp 2 · Umbral 3 (Aleatoria)</button>
      <button type="button" class="study-chip" data-preset="sir_exp3">Exp 3 · Cluster Centro</button>
    `;

    dynParams.innerHTML = `
      <label class="field">
        <span>Umbral de contagio (vecinos I)</span>
        <select id="param-umbral">
          <option value="2" ${estadoSir.umbral === 2 ? "selected" : ""}>2 vecinos</option>
          <option value="3" ${estadoSir.umbral === 3 ? "selected" : ""}>3 vecinos</option>
          <option value="1" ${estadoSir.umbral === 1 ? "selected" : ""}>1 vecino</option>
        </select>
      </label>
      <label class="field">
        <span>Infectados iniciales</span>
        <input type="number" id="param-inf-init" min="1" max="80" value="${estadoSir.infectados_iniciales}" />
      </label>
      <label class="field">
        <span>Distribucion inicial</span>
        <select id="param-dist">
          <option value="aleatoria" ${estadoSir.distribucion === "aleatoria" ? "selected" : ""}>Aleatoria</option>
          <option value="cluster" ${estadoTumor.distribucion_tumor === "cluster" || estadoSir.distribucion === "cluster" ? "selected" : ""}>Cluster</option>
        </select>
      </label>
      <label class="field">
        <span>Duracion infeccion (gens)</span>
        <input type="number" id="param-dur-inf" min="1" max="10" value="${estadoSir.duracion_infeccion}" />
      </label>
    `;

    ruleCombos.innerHTML = `
      <label class="rule-check"><input type="checkbox" id="rule-rec-auto" ${estadoSir.recuperacion_automatica ? "checked" : ""} /> Recuperacion I -> R</label>
      <label class="rule-check"><input type="checkbox" id="rule-reinfeccion" ${estadoSir.reinfeccion_habilitada ? "checked" : ""} /> Permitir reinfeccion en R</label>
    `;

    brushGroup.innerHTML = `
      <button type="button" class="brush-btn ${pincelActivo === 0 ? "active" : ""}" data-brush="0">0 · S</button>
      <button type="button" class="brush-btn ${pincelActivo === 1 ? "active" : ""}" data-brush="1">1 · I</button>
      <button type="button" class="brush-btn ${pincelActivo === 2 ? "active" : ""}" data-brush="2">2 · R</button>
    `;

    legendBox.innerHTML = `
      <div class="legend-item"><span class="legend-swatch state-0"></span>0: Susceptible (S)</div>
      <div class="legend-item"><span class="legend-swatch state-1"></span>1: Infectado (I)</div>
      <div class="legend-item"><span class="legend-swatch state-2"></span>2: Recuperado (R)</div>
    `;
  } else {
    document.getElementById("m1-label").textContent = "Tejido Sano (0)";
    document.getElementById("m2-label").textContent = "Celulas Tumor (1)";
    document.getElementById("m3-label").textContent = "Inmunes (2) / Necrotico (3)";
    document.getElementById("m1-sub").textContent = "Estado 0 · Proliferable";
    document.getElementById("m2-sub").textContent = "Estado 1 · Crecimiento local";
    document.getElementById("m3-sub").textContent = "Defensa activa y necrosis";

    studyList.innerHTML = `
      <button type="button" class="study-chip" data-preset="tumor_normal">Respuesta Inmune Base</button>
      <button type="button" class="study-chip" data-preset="tumor_supresion">Inmunosupresion</button>
      <button type="button" class="study-chip" data-preset="tumor_terapia">Inmunoterapia / Necrosis</button>
    `;

    dynParams.innerHTML = `
      <label class="field">
        <span>Umbral proliferacion (vecinos Tumor)</span>
        <select id="param-umb-tumor">
          <option value="1" ${estadoTumor.umbral_proliferacion === 1 ? "selected" : ""}>1 vecino</option>
          <option value="2" ${estadoTumor.umbral_proliferacion === 2 ? "selected" : ""}>2 vecinos</option>
          <option value="3" ${estadoTumor.umbral_proliferacion === 3 ? "selected" : ""}>3 vecinos</option>
        </select>
      </label>
      <label class="field">
        <span>Tumor inicial</span>
        <input type="number" id="param-tumor-init" min="1" max="50" value="${estadoTumor.tumor_inicial}" />
      </label>
      <label class="field">
        <span>Celulas inmunes iniciales</span>
        <input type="number" id="param-inm-init" min="0" max="50" value="${estadoTumor.inmunes_iniciales}" />
      </label>
      <label class="field">
        <span>Vida max. inmune (gens)</span>
        <input type="number" id="param-vida-inm" min="1" max="20" value="${estadoTumor.vida_inmune}" />
      </label>
    `;

    ruleCombos.innerHTML = `
      <label class="rule-check"><input type="checkbox" id="rule-muerte-combate" ${estadoTumor.muerte_tras_combate ? "checked" : ""} /> Muerte inmune tras combate</label>
      <label class="rule-check"><input type="checkbox" id="rule-necrotico-muerte" ${estadoTumor.destino_muerte_inmune === "necrotico" ? "checked" : ""} /> Morir a Necrotico (3)</label>
    `;

    brushGroup.innerHTML = `
      <button type="button" class="brush-btn ${pincelActivo === 0 ? "active" : ""}" data-brush="0">0 · Sano</button>
      <button type="button" class="brush-btn ${pincelActivo === 1 ? "active" : ""}" data-brush="1">1 · Tumor</button>
      <button type="button" class="brush-btn ${pincelActivo === 2 ? "active" : ""}" data-brush="2">2 · Inmune</button>
      <button type="button" class="brush-btn ${pincelActivo === 3 ? "active" : ""}" data-brush="3">3 · Necrotico</button>
    `;

    legendBox.innerHTML = `
      <div class="legend-item"><span class="legend-swatch tumor-state-0"></span>0: Tejido Sano</div>
      <div class="legend-item"><span class="legend-swatch tumor-state-1"></span>1: Celula Tumoral</div>
      <div class="legend-item"><span class="legend-swatch tumor-state-2"></span>2: Celula Inmune</div>
      <div class="legend-item"><span class="legend-swatch tumor-state-3"></span>3: Tejido Necrotico</div>
    `;
  }

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => aplicarPreset(btn.dataset.preset));
  });
  document.querySelectorAll("[data-brush]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pincelActivo = Number(btn.dataset.brush);
      renderizarControlesCaso();
    });
  });
}

function aplicarPreset(preset) {
  pausarSimulacion();
  if (preset === "sir_exp1") {
    estadoSir.umbral = 2;
    estadoSir.distribucion = "aleatoria";
    estadoSir.infectados_iniciales = 10;
    estadoSir.semilla = Math.floor(Math.random() * 1000000) + 1;
    inicializarSir();
  } else if (preset === "sir_exp2") {
    estadoSir.umbral = 3;
    estadoSir.distribucion = "aleatoria";
    estadoSir.infectados_iniciales = 10;
    estadoSir.semilla = Math.floor(Math.random() * 1000000) + 1;
    inicializarSir();
  } else if (preset === "sir_exp3") {
    estadoSir.umbral = 2;
    estadoSir.distribucion = "cluster";
    estadoSir.posicion_cluster = "centro";
    estadoSir.infectados_iniciales = 10;
    estadoSir.semilla = Math.floor(Math.random() * 1000000) + 1;
    inicializarSir();
  } else if (preset === "tumor_normal") {
    estadoTumor.umbral_proliferacion = 2;
    estadoTumor.tumor_inicial = 10;
    estadoTumor.inmunes_iniciales = 15;
    estadoTumor.vida_inmune = 5;
    estadoTumor.muerte_tras_combate = false;
    estadoTumor.destino_muerte_inmune = "sano";
    inicializarTumor();
  } else if (preset === "tumor_supresion") {
    estadoTumor.umbral_proliferacion = 2;
    estadoTumor.tumor_inicial = 14;
    estadoTumor.inmunes_iniciales = 4;
    estadoTumor.vida_inmune = 3;
    estadoTumor.muerte_tras_combate = true;
    estadoTumor.destino_muerte_inmune = "sano";
    inicializarTumor();
  } else if (preset === "tumor_terapia") {
    estadoTumor.umbral_proliferacion = 3;
    estadoTumor.tumor_inicial = 8;
    estadoTumor.inmunes_iniciales = 24;
    estadoTumor.vida_inmune = 8;
    estadoTumor.muerte_tras_combate = false;
    estadoTumor.destino_muerte_inmune = "sano";
    inicializarTumor();
  }
  renderizarControlesCaso();
  renderizarTodo(true);
}

function aplicarFormularioConfiguracion(e) {
  e.preventDefault();
  pausarSimulacion();
  const semRaw = document.getElementById("semilla-input")?.value;
  if (casoActivo === "sir") {
    estadoSir.umbral = Number(document.getElementById("param-umbral")?.value || 2);
    estadoSir.infectados_iniciales = Number(document.getElementById("param-inf-init")?.value || 10);
    estadoSir.distribucion = document.getElementById("param-dist")?.value || "aleatoria";
    estadoSir.duracion_infeccion = Number(document.getElementById("param-dur-inf")?.value || 2);
    estadoSir.recuperacion_automatica = Boolean(document.getElementById("rule-rec-auto")?.checked);
    estadoSir.reinfeccion_habilitada = Boolean(document.getElementById("rule-reinfeccion")?.checked);
    if (semRaw !== "" && semRaw !== undefined) estadoSir.semilla = Number(semRaw);
    inicializarSir();
  } else {
    estadoTumor.umbral_proliferacion = Number(document.getElementById("param-umb-tumor")?.value || 2);
    estadoTumor.tumor_inicial = Number(document.getElementById("param-tumor-init")?.value || 10);
    estadoTumor.inmunes_iniciales = Number(document.getElementById("param-inm-init")?.value || 15);
    estadoTumor.vida_inmune = Number(document.getElementById("param-vida-inm")?.value || 5);
    estadoTumor.muerte_tras_combate = Boolean(document.getElementById("rule-muerte-combate")?.checked);
    estadoTumor.destino_muerte_inmune = document.getElementById("rule-necrotico-muerte")?.checked ? "necrotico" : "sano";
    if (semRaw !== "" && semRaw !== undefined) estadoTumor.semilla = Number(semRaw);
    inicializarTumor();
  }
  renderizarTodo(true);
}

function pintarCelda(r, c) {
  const st = obtenerEstadoActual();
  st.grilla[r][c] = pincelActivo;
  const resetReloj = Boolean(document.getElementById("reset-clock-check")?.checked);
  if (resetReloj) {
    st.generacion = 0;
  }
  if (casoActivo === "sir") {
    recalcularConteosSir();
    st.historial = [{ gen: st.generacion, ...st.conteos }];
  } else {
    recalcularConteosTumor();
    st.historial = [{ gen: st.generacion, ...st.conteos }];
  }
  renderizarTodo(false);
}

function renderizarCuadricula() {
  const gridEl = document.getElementById("grid-10x10");
  if (!gridEl) return;
  const st = obtenerEstadoActual();
  gridEl.innerHTML = "";
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const val = st.grilla[r][c];
      const div = document.createElement("div");
      div.className = `cell-tile ${casoActivo === "tumor" ? `tumor-state-${val}` : `state-${val}`}`;
      div.textContent = String(val);
      div.addEventListener("mousedown", () => {
        pintandoArrastre = true;
        pintarCelda(r, c);
      });
      div.addEventListener("mouseenter", () => {
        if (pintandoArrastre) pintarCelda(r, c);
      });
      gridEl.appendChild(div);
    }
  }
}

function renderizarMetricas() {
  const st = obtenerEstadoActual();
  document.getElementById("gen-display").textContent = String(st.generacion);
  if (casoActivo === "sir") {
    document.getElementById("m1-display").textContent = String(st.conteos.S);
    document.getElementById("m2-display").textContent = String(st.conteos.I);
    document.getElementById("m3-display").textContent = String(st.conteos.R);
  } else {
    document.getElementById("m1-display").textContent = String(st.conteos.Sano);
    document.getElementById("m2-display").textContent = String(st.conteos.Tumor);
    document.getElementById("m3-display").textContent = `${st.conteos.Inmune} / ${st.conteos.Necrotico}`;
  }
}

function dibujarGraficoPrincipal() {
  const canvas = document.getElementById("sir-chart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const st = obtenerEstadoActual();
  const hist = st.historial || [];
  if (hist.length < 1) return;

  const padL = 42, padR = 20, padT = 18, padB = 28;
  const plotW = Math.max(10, w - padL - padR);
  const plotH = Math.max(10, h - padT - padB);

  ctx.strokeStyle = "rgba(148,163,184,0.22)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  const series = casoActivo === "sir"
    ? [
        { key: "S", color: "#3b82f6" },
        { key: "I", color: "#f43f5e" },
        { key: "R", color: "#10b981" },
      ]
    : [
        { key: "Sano", color: "#22c55e" },
        { key: "Tumor", color: "#ef4444" },
        { key: "Inmune", color: "#38bdf8" },
        { key: "Necrotico", color: "#94a3b8" },
      ];

  const denom = Math.max(1, hist.length - 1);
  for (const s of series) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    hist.forEach((pt, idx) => {
      const x = padL + (idx / denom) * plotW;
      const val = Number(pt[s.key] || 0);
      const y = padT + plotH - (Math.min(100, val) / 100) * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

function ejecutarComparativaLocal() {
  pausarSimulacion();
  const gens = Math.max(1, Math.min(50, Number(document.getElementById("gens-prueba-input")?.value || 15)));
  const resultados = [];

  if (casoActivo === "sir") {
    const configs = [
      { nombre: "Exp 1 · U=2 Aleatoria", umbral: 2, dist: "aleatoria", inf: 10 },
      { nombre: "Exp 2 · U=3 Aleatoria", umbral: 3, dist: "aleatoria", inf: 10 },
      { nombre: "Exp 3 · U=2 Cluster", umbral: 2, dist: "cluster", inf: 10 },
    ];
    for (const cfg of configs) {
      const bak = { ...estadoSir, grilla: estadoSir.grilla.map((r) => [...r]), tiempos_infeccion: estadoSir.tiempos_infeccion.map((r) => [...r]), historial: [...estadoSir.historial] };
      estadoSir.umbral = cfg.umbral;
      estadoSir.distribucion = cfg.dist;
      estadoSir.infectados_iniciales = cfg.inf;
      inicializarSir();
      let picoI = estadoSir.conteos.I;
      for (let g = 0; g < gens; g++) {
        pasoSir();
        if (estadoSir.conteos.I > picoI) picoI = estadoSir.conteos.I;
      }
      resultados.push({
        nombre: cfg.nombre,
        pico: picoI,
        m1: estadoSir.conteos.S,
        m2: estadoSir.conteos.I,
        m3: estadoSir.conteos.R,
      });
      Object.assign(estadoSir, bak);
    }
    renderizarTablaComparativa(resultados, ["Escenario", "Pico I", "S Final", "I Final", "R Final"]);
  } else {
    const configs = [
      { nombre: "Exp 1 · Base", umb: 2, tInit: 10, iInit: 15, vida: 5 },
      { nombre: "Exp 2 · Supresion", umb: 2, tInit: 14, iInit: 4, vida: 3 },
      { nombre: "Exp 3 · Terapia", umb: 3, tInit: 8, iInit: 24, vida: 8 },
    ];
    for (const cfg of configs) {
      const bak = { ...estadoTumor, grilla: estadoTumor.grilla.map((r) => [...r]), edad_tumor: estadoTumor.edad_tumor.map((r) => [...r]), edad_inmune: estadoTumor.edad_inmune.map((r) => [...r]), historial: [...estadoTumor.historial] };
      estadoTumor.umbral_proliferacion = cfg.umb;
      estadoTumor.tumor_inicial = cfg.tInit;
      estadoTumor.inmunes_iniciales = cfg.iInit;
      estadoTumor.vida_inmune = cfg.vida;
      inicializarTumor();
      let picoT = estadoTumor.conteos.Tumor;
      for (let g = 0; g < gens; g++) {
        pasoTumor();
        if (estadoTumor.conteos.Tumor > picoT) picoT = estadoTumor.conteos.Tumor;
      }
      resultados.push({
        nombre: cfg.nombre,
        pico: picoT,
        m1: estadoTumor.conteos.Sano,
        m2: estadoTumor.conteos.Tumor,
        m3: `${estadoTumor.conteos.Inmune} / ${estadoTumor.conteos.Necrotico}`,
      });
      Object.assign(estadoTumor, bak);
    }
    renderizarTablaComparativa(resultados, ["Escenario", "Pico Tumor", "Sano Final", "Tumor Final", "Inmune / Necrotico"]);
  }

  comparativaActual = resultados;
  historialEjecuciones.unshift({
    caso: casoActivo.toUpperCase(),
    gens,
    resumen: resultados.map((r) => `${r.nombre}: pico ${r.pico}`).join(" | "),
  });
  renderizarHistorialEjecuciones();
  document.getElementById("comparison-meta").textContent = `Comparativa de ${gens} generaciones completada`;
  renderizarTodo(false);
}

function renderizarTablaComparativa(rows, headers) {
  const thead = document.getElementById("comparison-thead");
  const tbody = document.querySelector("#comparison-table tbody");
  if (thead) {
    thead.innerHTML = `<tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr>`;
  }
  if (tbody) {
    tbody.innerHTML = rows
      .map((r) => `<tr><td><strong>${r.nombre}</strong></td><td>${r.pico}</td><td>${r.m1}</td><td>${r.m2}</td><td>${r.m3}</td></tr>`)
      .join("");
  }
}

function renderizarHistorialEjecuciones() {
  const thead = document.getElementById("history-thead");
  const tbody = document.querySelector("#history-table tbody");
  if (thead) thead.innerHTML = "<tr><th>Caso</th><th>Gens</th><th>Resumen de Corrida</th></tr>";
  if (tbody) {
    tbody.innerHTML = historialEjecuciones
      .slice(0, 8)
      .map((h) => `<tr><td>${h.caso}</td><td>${h.gens}</td><td>${h.resumen}</td></tr>`)
      .join("");
  }
}

// --- Apartado de Teoria, Aplicacion y Reglas Activas en la Pagina ---
function asegurarSeccionTeoriaYAplicacion() {
  const switcherCard = document.querySelector(".case-switcher-card");
  if (!switcherCard) return null;
  let sec = document.getElementById("theory-application-section");
  if (!sec) {
    sec = document.createElement("div");
    sec.id = "theory-application-section";
    sec.className = "theory-app-card";
    switcherCard.appendChild(sec);
  }
  return sec;
}

function obtenerContenidoTeoriaYAplicacion() {
  const st = obtenerEstadoActual();
  if (casoActivo === "sir") {
    const reglasActivas = [
      "Vecindad: Moore (8 vecinos)",
      "Bordes: Absorbentes (10x10)",
      `Umbral contagio: >= ${st.umbral ?? 2} vecinos I`,
      `Duracion I: ${st.duracion_infeccion ?? 2} gen(es)`,
      `Recuperacion I->R: ${st.recuperacion_automatica !== false ? "Activa" : "Inactiva"}`,
      `Reinfeccion en R: ${st.reinfeccion_habilitada ? "Habilitada" : "Deshabilitada"}`,
    ];
    return {
      titulo: "Teoria, Aplicacion y Reglas Activas · Caso 1 (SIR / Epidemia)",
      teoria: `<h4>Fundamento Teorico (AC + SIR)</h4><p>Modelo de automata celular en grilla 10x10 con estados S (0), I (1) y R (2) y actualizacion sincrona.</p>`,
      aplicacion: `<h4>Aplicacion Practica</h4><p>Analiza el impacto del umbral de contagio, cantidad inicial y distribucion espacial (aleatoria vs. cluster) en la dinamica epidemica.</p>`,
      reglas: `<h4>Reglas en Uso</h4><ul><li>S -> I si vecinos I >= umbral.</li><li>I -> R tras duracion configurada.</li><li>R permanece recuperado salvo reinfeccion activa.</li></ul><div class="active-rules-pills">${reglasActivas.map((r) => `<span class="active-rule-chip">${r}</span>`).join("")}</div>`,
    };
  }

  const reglasActivas = [
    "Vecindad: Moore (8 vecinos)",
    "Bordes: Absorbentes (10x10)",
    `Umbral proliferacion: >= ${st.umbral_proliferacion ?? 2} vecinos Tumor`,
    `Vida max. inmune: ${st.vida_inmune ?? 5} gen(es)`,
    `Muerte tras combate: ${st.muerte_tras_combate ? "Si" : "No"}`,
    `Destino al morir: ${st.destino_muerte_inmune === "necrotico" ? "Necrotico (3)" : "Sano (0)"}`,
  ];
  return {
    titulo: "Teoria, Aplicacion y Reglas Activas · Caso 2 (Tumor e Inmunidad)",
    teoria: `<h4>Fundamento Teorico (Dinamica Tumoral en AC)</h4><p>Grilla tisular 10x10 con estados Sano (0), Tumor (1), Inmune (2) y Necrotico (3).</p>`,
    aplicacion: `<h4>Aplicacion Practica</h4><p>Compara respuesta inmune base, inmunosupresion e inmunoterapia sobre el crecimiento tumoral y necrosis.</p>`,
    reglas: `<h4>Reglas en Uso</h4><ul><li>0 -> 1 si vecinos Tumor >= umbral.</li><li>Inmunes atacan tumores adyacentes pasando a Necrotico (3).</li><li>Se aplica vida util y destino al morir configurado.</li></ul><div class="active-rules-pills">${reglasActivas.map((r) => `<span class="active-rule-chip">${r}</span>`).join("")}</div>`,
  };
}

function renderizarSeccionTeoriaYAplicacion() {
  const sec = asegurarSeccionTeoriaYAplicacion();
  if (!sec) return;
  const data = obtenerContenidoTeoriaYAplicacion();
  const mostrarTeoria = pestanaTeoriaActiva === "todo" || pestanaTeoriaActiva === "teoria";
  const mostrarAplicacion = pestanaTeoriaActiva === "todo" || pestanaTeoriaActiva === "aplicacion";
  const mostrarReglas = pestanaTeoriaActiva === "todo" || pestanaTeoriaActiva === "reglas";

  sec.innerHTML = `
    <div class="theory-app-header">
      <div>
        <h3>${data.titulo}</h3>
        <span class="muted-note">Sincronizado con el caso y reglas activas.</span>
      </div>
      <div class="theory-tabs">
        <button type="button" class="theory-subtab ${pestanaTeoriaActiva === "todo" ? "active" : ""}" data-ttab="todo">Todo</button>
        <button type="button" class="theory-subtab ${pestanaTeoriaActiva === "teoria" ? "active" : ""}" data-ttab="teoria">Teoria</button>
        <button type="button" class="theory-subtab ${pestanaTeoriaActiva === "aplicacion" ? "active" : ""}" data-ttab="aplicacion">Aplicacion</button>
        <button type="button" class="theory-subtab ${pestanaTeoriaActiva === "reglas" ? "active" : ""}" data-ttab="reglas">Reglas en Uso</button>
      </div>
    </div>
    <div class="theory-columns" style="${pestanaTeoriaActiva !== "todo" ? "grid-template-columns: 1fr;" : ""}">
      ${mostrarTeoria ? `<div class="theory-box">${data.teoria}</div>` : ""}
      ${mostrarAplicacion ? `<div class="theory-box">${data.aplicacion}</div>` : ""}
      ${mostrarReglas ? `<div class="theory-box">${data.reglas}</div>` : ""}
    </div>
  `;

  sec.querySelectorAll("[data-ttab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pestanaTeoriaActiva = btn.dataset.ttab;
      renderizarSeccionTeoriaYAplicacion();
    });
  });
}

function renderizarTodo() {
  renderizarMetricas();
  renderizarCuadricula();
  actualizarIndicadorAnimacion();
  dibujarGraficoPrincipal();
  renderizarSeccionTeoriaYAplicacion();
}

function enlazarEventos() {
  document.getElementById("tab-caso-sir")?.addEventListener("click", () => {
    pausarSimulacion();
    casoActivo = "sir";
    pincelActivo = 1;
    renderizarControlesCaso();
    renderizarTodo();
  });

  document.getElementById("tab-caso-tumor")?.addEventListener("click", () => {
    pausarSimulacion();
    casoActivo = "tumor";
    pincelActivo = 1;
    renderizarControlesCaso();
    renderizarTodo();
  });

  document.getElementById("config-form")?.addEventListener("submit", aplicarFormularioConfiguracion);

  document.getElementById("btn-paso")?.addEventListener("click", () => {
    pausarSimulacion();
    pasoActual();
    renderizarTodo();
  });

  document.getElementById("btn-lote15")?.addEventListener("click", () => {
    pausarSimulacion();
    for (let i = 0; i < 15; i++) pasoActual();
    renderizarTodo();
  });

  document.getElementById("btn-iniciar-sim")?.addEventListener("click", iniciarSimulacion);
  document.getElementById("btn-pausar-continuar")?.addEventListener("click", alternarPausa);
  document.getElementById("btn-reiniciar-sim")?.addEventListener("click", () => {
    pausarSimulacion();
    reiniciarActual();
    renderizarTodo();
  });

  document.getElementById("btn-limpiar-base")?.addEventListener("click", () => {
    pausarSimulacion();
    const st = obtenerEstadoActual();
    st.grilla = Array.from({ length: 10 }, () => Array(10).fill(0));
    st.generacion = 0;
    if (casoActivo === "sir") {
      recalcularConteosSir();
      st.historial = [{ gen: 0, ...st.conteos }];
    } else {
      recalcularConteosTumor();
      st.historial = [{ gen: 0, ...st.conteos }];
    }
    renderizarTodo();
  });

  document.getElementById("btn-correr-pruebas")?.addEventListener("click", ejecutarComparativaLocal);

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pausarSimulacion();
      const target = Number(btn.dataset.jump || 0);
      const st = obtenerEstadoActual();
      if (target < st.generacion) reiniciarActual();
      while (st.generacion < target) pasoActual();
      renderizarTodo();
    });
  });

  window.addEventListener("mouseup", () => {
    pintandoArrastre = false;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  inicializarSir();
  inicializarTumor();
  enlazarEventos();
  renderizarControlesCaso();
  renderizarTodo();
  const statusEl = document.getElementById("backend-status");
  if (statusEl) {
    statusEl.textContent = "Simulador listo";
    statusEl.classList.remove("pill-offline");
    statusEl.classList.add("pill-online");
  }
});


// --- Casos Predeterminados, Guardado de Datos y Comparador Escenario 1 vs Escenario 2 ---
const CASOS_PREDETERMINADOS = {
  sir: [
    {
      id: "sir_pred_1",
      nombre: "SIR Predeterminado 1 · Base Umbral 2 (Aleatoria)",
      desc: "90 S, 10 I, 0 R · Vecindad Moore · Umbral >= 2 · Duracion 2 gens",
      params: { umbral: 2, distribucion: "aleatoria", posicion_cluster: "centro", infectados_iniciales: 10, duracion_infeccion: 2, probabilidad_contagio: 1.0, recuperacion_automatica: true, reinfeccion_habilitada: false, semilla: 42 },
    },
    {
      id: "sir_pred_2",
      nombre: "SIR Predeterminado 2 · Umbral 3 (Aleatoria)",
      desc: "90 S, 10 I, 0 R · Vecindad Moore · Umbral >= 3 · Mayor exigencia de contagio",
      params: { umbral: 3, distribucion: "aleatoria", posicion_cluster: "centro", infectados_iniciales: 10, duracion_infeccion: 2, probabilidad_contagio: 1.0, recuperacion_automatica: true, reinfeccion_habilitada: false, semilla: 42 },
    },
    {
      id: "sir_pred_3",
      nombre: "SIR Predeterminado 3 · Cluster Centro (Umbral 2)",
      desc: "10 I concentrados en el centro · Umbral >= 2 · Expansion radial",
      params: { umbral: 2, distribucion: "cluster", posicion_cluster: "centro", infectados_iniciales: 10, duracion_infeccion: 2, probabilidad_contagio: 1.0, recuperacion_automatica: true, reinfeccion_habilitada: false, semilla: 42 },
    },
    {
      id: "sir_pred_4",
      nombre: "SIR Predeterminado 4 · Foco Alto (20 I · Cluster Esquina)",
      desc: "20 I en esquina · Umbral >= 2 · Duracion 3 gens",
      params: { umbral: 2, distribucion: "cluster", posicion_cluster: "esquina", infectados_iniciales: 20, duracion_infeccion: 3, probabilidad_contagio: 1.0, recuperacion_automatica: true, reinfeccion_habilitada: false, semilla: 101 },
    },
  ],
  tumor: [
    {
      id: "tumor_pred_1",
      nombre: "Tumor Predeterminado 1 · Respuesta Inmune Base",
      desc: "10 Tumor (cluster centro) · 15 Inmunes · Vida 5 · Umbral >= 2",
      params: { umbral_proliferacion: 2, distribucion_tumor: "cluster", posicion_tumor: "centro", tumor_inicial: 10, inmunes_iniciales: 15, vida_inmune: 5, muerte_tras_combate: false, destino_muerte_inmune: "sano", estrategia_movimiento_inmune: "perseguir_tumor", generaciones_tumor_a_necrotico: 0, semilla: 42 },
    },
    {
      id: "tumor_pred_2",
      nombre: "Tumor Predeterminado 2 · Inmunosupresion",
      desc: "14 Tumor · 4 Inmunes · Vida 3 · Muerte inmune tras combate",
      params: { umbral_proliferacion: 2, distribucion_tumor: "cluster", posicion_tumor: "centro", tumor_inicial: 14, inmunes_iniciales: 4, vida_inmune: 3, muerte_tras_combate: true, destino_muerte_inmune: "sano", estrategia_movimiento_inmune: "perseguir_tumor", generaciones_tumor_a_necrotico: 0, semilla: 42 },
    },
    {
      id: "tumor_pred_3",
      nombre: "Tumor Predeterminado 3 · Inmunoterapia Reforzada",
      desc: "8 Tumor · 24 Inmunes · Vida 8 · Umbral proliferacion >= 3",
      params: { umbral_proliferacion: 3, distribucion_tumor: "cluster", posicion_tumor: "centro", tumor_inicial: 8, inmunes_iniciales: 24, vida_inmune: 8, muerte_tras_combate: false, destino_muerte_inmune: "sano", estrategia_movimiento_inmune: "perseguir_tumor", generaciones_tumor_a_necrotico: 0, semilla: 42 },
    },
    {
      id: "tumor_pred_4",
      nombre: "Tumor Predeterminado 4 · Necrosis Progresiva",
      desc: "12 Tumor · 12 Inmunes · Necrosis tumoral a las 4 gens",
      params: { umbral_proliferacion: 2, distribucion_tumor: "aleatoria", posicion_tumor: "centro", tumor_inicial: 12, inmunes_iniciales: 12, vida_inmune: 6, muerte_tras_combate: false, destino_muerte_inmune: "necrotico", estrategia_movimiento_inmune: "perseguir_tumor", generaciones_tumor_a_necrotico: 4, semilla: 77 },
    },
  ],
};

// Almacen de corridas/datos guardados por caso para comparar Escenario 1 vs Escenario 2
const datosGuardadosPorCaso = {
  sir: [],
  tumor: [],
};

function simularEscenarioGuardado(caso, nombre, params, gens = 15) {
  if (caso === "sir") {
    const bak = {
      ...estadoSir,
      grilla: estadoSir.grilla.map((r) => [...r]),
      tiempos_infeccion: estadoSir.tiempos_infeccion.map((r) => [...r]),
      historial: [...estadoSir.historial],
    };
    Object.assign(estadoSir, params);
    inicializarSir();
    let pico = estadoSir.conteos.I;
    for (let g = 0; g < gens; g++) {
      pasoSir();
      if (estadoSir.conteos.I > pico) pico = estadoSir.conteos.I;
    }
    const registro = {
      id: `${nombre}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nombre,
      caso: "sir",
      generaciones: gens,
      pico,
      finales: { ...estadoSir.conteos },
      historial: estadoSir.historial.map((h) => ({ ...h })),
      params: { ...params },
    };
    Object.assign(estadoSir, bak);
    return registro;
  } else {
    const bak = {
      ...estadoTumor,
      grilla: estadoTumor.grilla.map((r) => [...r]),
      edad_tumor: estadoTumor.edad_tumor.map((r) => [...r]),
      edad_inmune: estadoTumor.edad_inmune.map((r) => [...r]),
      historial: [...estadoTumor.historial],
    };
    Object.assign(estadoTumor, params);
    inicializarTumor();
    let pico = estadoTumor.conteos.Tumor;
    for (let g = 0; g < gens; g++) {
      pasoTumor();
      if (estadoTumor.conteos.Tumor > pico) pico = estadoTumor.conteos.Tumor;
    }
    const registro = {
      id: `${nombre}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nombre,
      caso: "tumor",
      generaciones: gens,
      pico,
      finales: { ...estadoTumor.conteos },
      historial: estadoTumor.historial.map((h) => ({ ...h })),
      params: { ...params },
    };
    Object.assign(estadoTumor, bak);
    return registro;
  }
}

function cargarPredeterminadosIniciales() {
  const gens = Math.max(1, Math.min(50, Number(document.getElementById("gens-prueba-input")?.value || 15)));
  for (const caso of ["sir", "tumor"]) {
    if (datosGuardadosPorCaso[caso].length === 0) {
      datosGuardadosPorCaso[caso] = CASOS_PREDETERMINADOS[caso].map((item) =>
        simularEscenarioGuardado(caso, item.nombre, item.params, gens)
      );
    }
  }
}

function guardarEstadoActualEnAlmacen(etiquetaPersonalizada = "") {
  const gens = Math.max(1, Math.min(50, Number(document.getElementById("gens-prueba-input")?.value || 15)));
  if (casoActivo === "sir") {
    const nombre = etiquetaPersonalizada || `Guardado SIR (U=${estadoSir.umbral}, ${estadoSir.distribucion}, I0=${estadoSir.infectados_iniciales})`;
    const params = {
      umbral: estadoSir.umbral,
      distribucion: estadoSir.distribucion,
      posicion_cluster: estadoSir.posicion_cluster,
      infectados_iniciales: estadoSir.infectados_iniciales,
      duracion_infeccion: estadoSir.duracion_infeccion,
      probabilidad_contagio: estadoSir.probabilidad_contagio,
      recuperacion_automatica: estadoSir.recuperacion_automatica,
      reinfeccion_habilitada: estadoSir.reinfeccion_habilitada,
      semilla: estadoSir.semilla,
    };
    const reg = simularEscenarioGuardado("sir", nombre, params, gens);
    datosGuardadosPorCaso.sir.unshift(reg);
  } else {
    const nombre = etiquetaPersonalizada || `Guardado Tumor (U=${estadoTumor.umbral_proliferacion}, T0=${estadoTumor.tumor_inicial}, I0=${estadoTumor.inmunes_iniciales})`;
    const params = {
      umbral_proliferacion: estadoTumor.umbral_proliferacion,
      distribucion_tumor: estadoTumor.distribucion_tumor,
      posicion_tumor: estadoTumor.posicion_tumor,
      tumor_inicial: estadoTumor.tumor_inicial,
      inmunes_iniciales: estadoTumor.inmunes_iniciales,
      vida_inmune: estadoTumor.vida_inmune,
      muerte_tras_combate: estadoTumor.muerte_tras_combate,
      destino_muerte_inmune: estadoTumor.destino_muerte_inmune,
      estrategia_movimiento_inmune: estadoTumor.estrategia_movimiento_inmune,
      generaciones_tumor_a_necrotico: estadoTumor.generaciones_tumor_a_necrotico,
      semilla: estadoTumor.semilla,
    };
    const reg = simularEscenarioGuardado("tumor", nombre, params, gens);
    datosGuardadosPorCaso.tumor.unshift(reg);
  }
  renderizarModuloPredeterminadosYComparador();
}

function aplicarCasoPredeterminado(idCaso) {
  const lista = CASOS_PREDETERMINADOS[casoActivo] || [];
  const item = lista.find((x) => x.id === idCaso);
  if (!item) return;
  pausarSimulacion();
  if (casoActivo === "sir") {
    Object.assign(estadoSir, item.params);
    inicializarSir();
  } else {
    Object.assign(estadoTumor, item.params);
    inicializarTumor();
  }
  guardarEstadoActualEnAlmacen(item.nombre);
  renderizarControlesCaso();
  renderizarTodo();
}

function asegurarBloquesPredeterminadosYComparador() {
  const configCard = document.querySelector(".panel-card.col-5");
  if (configCard && !document.getElementById("preset-catalog-box")) {
    const box = document.createElement("div");
    box.id = "preset-catalog-box";
    box.className = "preset-catalog-box";
    const formEl = document.getElementById("config-form");
    if (formEl) configCard.insertBefore(box, formEl);
    else configCard.appendChild(box);
  }

  const compCard = document.querySelector(".panel-card.col-12");
  if (compCard && !document.getElementById("vs-comparator-box")) {
    const vsBox = document.createElement("div");
    vsBox.id = "vs-comparator-box";
    vsBox.className = "vs-comparator-box";
    const tableWrapper = compCard.querySelector(".table-wrapper");
    if (tableWrapper) compCard.insertBefore(vsBox, tableWrapper);
    else compCard.appendChild(vsBox);
  }
}

function renderizarModuloPredeterminadosYComparador() {
  asegurarBloquesPredeterminadosYComparador();
  cargarPredeterminadosIniciales();

  const presetBox = document.getElementById("preset-catalog-box");
  const listaPred = CASOS_PREDETERMINADOS[casoActivo] || [];
  const guardados = datosGuardadosPorCaso[casoActivo] || [];

  if (presetBox) {
    presetBox.innerHTML = `
      <div class="preset-catalog-header">
        <h3>Casos Predeterminados Listos (${guardados.length} guardados)</h3>
        <button type="button" class="btn-mini" id="btn-guardar-actual">Guardar Caso Actual</button>
      </div>
      <div class="preset-cards-list">
        ${listaPred
          .map(
            (p) => `
          <div class="preset-item-card">
            <div class="preset-item-info">
              <span class="preset-item-title">${p.nombre}</span>
              <span class="preset-item-desc">${p.desc}</span>
            </div>
            <div class="preset-item-actions">
              <button type="button" class="btn-mini" data-load-preset="${p.id}">Cargar y Guardar</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    presetBox.querySelector("#btn-guardar-actual")?.addEventListener("click", () => {
      guardarEstadoActualEnAlmacen();
    });
    presetBox.querySelectorAll("[data-load-preset]").forEach((btn) => {
      btn.addEventListener("click", () => aplicarCasoPredeterminado(btn.dataset.load-preset));
    });
  }

  const vsBox = document.getElementById("vs-comparator-box");
  if (vsBox && guardados.length > 0) {
    const idx1Prev = Number(document.getElementById("sel-esc-1")?.value ?? 0);
    const idx2Prev = Number(document.getElementById("sel-esc-2")?.value ?? (guardados.length > 1 ? 1 : 0));
    const idx1 = Math.min(Math.max(0, idx1Prev), guardados.length - 1);
    const idx2 = Math.min(Math.max(0, idx2Prev), guardados.length - 1);
    const esc1 = guardados[idx1];
    const esc2 = guardados[idx2];

    const diffPico = Number(esc2.pico) - Number(esc1.pico);
    const m1Key = casoActivo === "sir" ? "S" : "Sano";
    const m2Key = casoActivo === "sir" ? "I" : "Tumor";
    const diffM1 = Number(esc2.finales[m1Key] || 0) - Number(esc1.finales[m1Key] || 0);
    const diffM2 = Number(esc2.finales[m2Key] || 0) - Number(esc1.finales[m2Key] || 0);

    vsBox.innerHTML = `
      <div class="panel-header-row">
        <h3>Comparador Directo: Escenario 1 vs. Escenario 2</h3>
        <span class="muted-note">Selecciona dos casos guardados para contrastar sus metricas</span>
      </div>
      <div class="vs-selectors-row">
        <label class="field">
          <span>Escenario 1</span>
          <select id="sel-esc-1">
            ${guardados.map((g, i) => `<option value="${i}" ${i === idx1 ? "selected" : ""}>${g.nombre} (Pico ${g.pico})</option>`).join("")}
          </select>
        </label>
        <div class="vs-badge">VS</div>
        <label class="field">
          <span>Escenario 2</span>
          <select id="sel-esc-2">
            ${guardados.map((g, i) => `<option value="${i}" ${i === idx2 ? "selected" : ""}>${g.nombre} (Pico ${g.pico})</option>`).join("")}
          </select>
        </label>
        <button type="button" class="btn-pill btn-apply" id="btn-comparar-1-vs-2">Comparar 1 vs 2</button>
      </div>
      <div class="vs-summary-grid" id="vs-summary-grid">
        <div class="vs-metric-card">
          <strong>Pico (${m2Key})</strong>
          <span>Esc. 1: <b>${esc1.pico}</b> · Esc. 2: <b>${esc2.pico}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffPico >= 0 ? "+" : ""}${diffPico}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Estado Final (${m1Key})</strong>
          <span>Esc. 1: <b>${esc1.finales[m1Key]}</b> · Esc. 2: <b>${esc2.finales[m1Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffM1 >= 0 ? "+" : ""}${diffM1}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Estado Final (${m2Key})</strong>
          <span>Esc. 1: <b>${esc1.finales[m2Key]}</b> · Esc. 2: <b>${esc2.finales[m2Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffM2 >= 0 ? "+" : ""}${diffM2}</span>
        </div>
      </div>
    `;

    const actualizarComparacion1vs2 = () => {
      const n1 = Number(document.getElementById("sel-esc-1")?.value || 0);
      const n2 = Number(document.getElementById("sel-esc-2")?.value || 0);
      const a = guardados[n1] || guardados[0];
      const b = guardados[n2] || guardados[0];
      const dPico = Number(b.pico) - Number(a.pico);
      const dM1 = Number(b.finales[m1Key] || 0) - Number(a.finales[m1Key] || 0);
      const dM2 = Number(b.finales[m2Key] || 0) - Number(a.finales[m2Key] || 0);

      document.getElementById("vs-summary-grid").innerHTML = `
        <div class="vs-metric-card">
          <strong>Pico (${m2Key})</strong>
          <span>Esc. 1: <b>${a.pico}</b> · Esc. 2: <b>${b.pico}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dPico >= 0 ? "+" : ""}${dPico}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Estado Final (${m1Key})</strong>
          <span>Esc. 1: <b>${a.finales[m1Key]}</b> · Esc. 2: <b>${b.finales[m1Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dM1 >= 0 ? "+" : ""}${dM1}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Estado Final (${m2Key})</strong>
          <span>Esc. 1: <b>${a.finales[m2Key]}</b> · Esc. 2: <b>${b.finales[m2Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dM2 >= 0 ? "+" : ""}${dM2}</span>
        </div>
      `;

      if (casoActivo === "sir") {
        renderizarTablaComparativa(
          [
            { nombre: `Escenario 1 · ${a.nombre}`, pico: a.pico, m1: a.finales.S, m2: a.finales.I, m3: a.finales.R },
            { nombre: `Escenario 2 · ${b.nombre}`, pico: b.pico, m1: b.finales.S, m2: b.finales.I, m3: b.finales.R },
          ],
          ["Seleccion", "Pico I", "S Final", "I Final", "R Final"]
        );
      } else {
        renderizarTablaComparativa(
          [
            { nombre: `Escenario 1 · ${a.nombre}`, pico: a.pico, m1: a.finales.Sano, m2: a.finales.Tumor, m3: `${a.finales.Inmune} / ${a.finales.Necrotico}` },
            { nombre: `Escenario 2 · ${b.nombre}`, pico: b.pico, m1: b.finales.Sano, m2: b.finales.Tumor, m3: `${b.finales.Inmune} / ${b.finales.Necrotico}` },
          ],
          ["Seleccion", "Pico Tumor", "Sano Final", "Tumor Final", "Inmune / Necrotico"]
        );
      }
      document.getElementById("comparison-meta").textContent = `Comparando Escenario 1 vs Escenario 2 (${a.generaciones} gens)`;
    };

    vsBox.querySelector("#btn-comparar-1-vs-2")?.addEventListener("click", actualizarComparacion1vs2);
    vsBox.querySelector("#sel-esc-1")?.addEventListener("change", actualizarComparacion1vs2);
    vsBox.querySelector("#sel-esc-2")?.addEventListener("change", actualizarComparacion1vs2);
  }
}

const _origRenderTodoPred = typeof renderizarTodo === "function" ? renderizarTodo : null;
if (_origRenderTodoPred) {
  renderizarTodo = function (...args) {
    _origRenderTodoPred(...args);
    renderizarModuloPredeterminadosYComparador();
  };
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => renderizarModuloPredeterminadosYComparador(), 80);
});


// --- v18: Cargar configuracion sin guardar, Tablas Pico Maximo y Composicion Final, y Graficas Escenario 1 vs 2 ---

function simularTrayectoriaEscenario(caso, nombre, params, gens = 15) {
  if (caso === "sir") {
    const bak = {
      ...estadoSir,
      grilla: estadoSir.grilla.map((r) => [...r]),
      tiempos_infeccion: estadoSir.tiempos_infeccion.map((r) => [...r]),
      historial: [...estadoSir.historial],
    };
    Object.assign(estadoSir, params);
    inicializarSir();
    let picoVal = estadoSir.conteos.I;
    let picoGen = 0;
    for (let g = 1; g <= gens; g++) {
      pasoSir();
      if (estadoSir.conteos.I > picoVal) {
        picoVal = estadoSir.conteos.I;
        picoGen = estadoSir.generacion;
      }
    }
    const out = {
      nombre,
      caso: "sir",
      generaciones: gens,
      pico: picoVal,
      picoGen,
      finales: { ...estadoSir.conteos },
      historial: estadoSir.historial.map((h) => ({ ...h })),
      params: { ...params },
    };
    Object.assign(estadoSir, bak);
    return out;
  } else {
    const bak = {
      ...estadoTumor,
      grilla: estadoTumor.grilla.map((r) => [...r]),
      edad_tumor: estadoTumor.edad_tumor.map((r) => [...r]),
      edad_inmune: estadoTumor.edad_inmune.map((r) => [...r]),
      historial: [...estadoTumor.historial],
    };
    Object.assign(estadoTumor, params);
    inicializarTumor();
    let picoVal = estadoTumor.conteos.Tumor;
    let picoGen = 0;
    for (let g = 1; g <= gens; g++) {
      pasoTumor();
      if (estadoTumor.conteos.Tumor > picoVal) {
        picoVal = estadoTumor.conteos.Tumor;
        picoGen = estadoTumor.generacion;
      }
    }
    const out = {
      nombre,
      caso: "tumor",
      generaciones: gens,
      pico: picoVal,
      picoGen,
      finales: { ...estadoTumor.conteos },
      historial: estadoTumor.historial.map((h) => ({ ...h })),
      params: { ...params },
    };
    Object.assign(estadoTumor, bak);
    return out;
  }
}

function obtenerEscenariosDisponiblesV18() {
  const gens = Math.max(1, Math.min(50, Number(document.getElementById("gens-prueba-input")?.value || 15)));
  const lista = CASOS_PREDETERMINADOS[casoActivo] || [];
  return lista.map((item) => simularTrayectoriaEscenario(casoActivo, item.nombre, item.params, gens));
}

// Carga unicamente la configuracion en el simulador actual sin agregar registros extra a la lista guardada
function cargarConfiguracionPredeterminada(idCaso) {
  const lista = CASOS_PREDETERMINADOS[casoActivo] || [];
  const item = lista.find((x) => x.id === idCaso);
  if (!item) return;
  pausarSimulacion();
  if (casoActivo === "sir") {
    Object.assign(estadoSir, item.params);
    inicializarSir();
  } else {
    Object.assign(estadoTumor, item.params);
    inicializarTumor();
  }
  renderizarControlesCaso();
  renderizarTodo();
}

function asegurarEstructurasTablasYGraficasV18() {
  const compCard = document.querySelector(".panel-card.col-12");
  if (!compCard) return;

  if (!document.getElementById("dual-scenario-tables")) {
    const dualDiv = document.createElement("div");
    dualDiv.id = "dual-scenario-tables";
    dualDiv.className = "dual-scenario-tables";
    dualDiv.innerHTML = `
      <div class="scenario-subtable-card">
        <h4>Pico Maximo por Escenario</h4>
        <div class="table-wrapper">
          <table id="tabla-pico-maximo">
            <thead>
              <tr><th>Escenario</th><th>Pico Maximo</th><th>Gen Pico</th><th>Diferencia vs Esc. 1</th></tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
      <div class="scenario-subtable-card">
        <h4>Composicion Final por Escenario</h4>
        <div class="table-wrapper">
          <table id="tabla-composicion-final">
            <thead id="thead-composicion-final"></thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
    `;
    const vsBox = document.getElementById("vs-comparator-box");
    if (vsBox && vsBox.nextSibling) compCard.insertBefore(dualDiv, vsBox.nextSibling);
    else compCard.appendChild(dualDiv);
  }

  if (!document.getElementById("vs-charts-grid")) {
    const chartsDiv = document.createElement("div");
    chartsDiv.id = "vs-charts-grid";
    chartsDiv.className = "vs-charts-grid";
    chartsDiv.innerHTML = `
      <div class="vs-chart-card">
        <h4>Comparativa Grafica: Curva Principal (Escenario 1 vs. Escenario 2)</h4>
        <div class="vs-legend-inline">
          <span><i class="vs-dot" style="background:#38bdf8;"></i>Escenario 1 (linea continua)</span>
          <span><i class="vs-dot" style="background:#f59e0b;"></i>Escenario 2 (linea segmentada)</span>
        </div>
        <canvas id="canvas-vs-curvas" width="560" height="210"></canvas>
      </div>
      <div class="vs-chart-card">
        <h4>Comparativa Grafica: Pico Maximo y Composicion Final</h4>
        <div class="vs-legend-inline">
          <span><i class="vs-dot" style="background:#38bdf8;"></i>Escenario 1</span>
          <span><i class="vs-dot" style="background:#f59e0b;"></i>Escenario 2</span>
        </div>
        <canvas id="canvas-vs-barras" width="560" height="210"></canvas>
      </div>
    `;
    const dualTables = document.getElementById("dual-scenario-tables");
    if (dualTables && dualTables.nextSibling) compCard.insertBefore(chartsDiv, dualTables.nextSibling);
    else compCard.appendChild(chartsDiv);
  }
}

function dibujarGraficasComparacion1vs2(esc1, esc2) {
  const cCurvas = document.getElementById("canvas-vs-curvas");
  if (cCurvas) {
    const ctx = cCurvas.getContext("2d");
    const w = cCurvas.width;
    const h = cCurvas.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 40, padR = 16, padT = 16, padB = 26;
    const pw = Math.max(10, w - padL - padR);
    const ph = Math.max(10, h - padT - padB);

    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + ph);
    ctx.lineTo(padL + pw, padT + ph);
    ctx.stroke();

    const keyMain = casoActivo === "sir" ? "I" : "Tumor";
    const h1 = esc1.historial || [];
    const h2 = esc2.historial || [];

    const drawSeries = (hist, color, dashed) => {
      if (!hist.length) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      if (dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      const denom = Math.max(1, hist.length - 1);
      hist.forEach((pt, i) => {
        const x = padL + (i / denom) * pw;
        const val = Math.max(0, Math.min(100, Number(pt[keyMain] || 0)));
        const y = padT + ph - (val / 100) * ph;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };

    drawSeries(h1, "#38bdf8", false);
    drawSeries(h2, "#f59e0b", true);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px sans-serif";
    ctx.fillText(`Metrica: ${keyMain} (0-100)`, padL + 4, padT + 11);
  }

  const cBarras = document.getElementById("canvas-vs-barras");
  if (cBarras) {
    const ctx = cBarras.getContext("2d");
    const w = cBarras.width;
    const h = cBarras.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 40, padR = 16, padT = 18, padB = 28;
    const pw = Math.max(10, w - padL - padR);
    const ph = Math.max(10, h - padT - padB);

    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + ph);
    ctx.lineTo(padL + pw, padT + ph);
    ctx.stroke();

    const groups = casoActivo === "sir"
      ? [
          { label: "Pico I", v1: esc1.pico, v2: esc2.pico },
          { label: "S Final", v1: esc1.finales.S, v2: esc2.finales.S },
          { label: "I Final", v1: esc1.finales.I, v2: esc2.finales.I },
          { label: "R Final", v1: esc1.finales.R, v2: esc2.finales.R },
        ]
      : [
          { label: "Pico T", v1: esc1.pico, v2: esc2.pico },
          { label: "Sano", v1: esc1.finales.Sano, v2: esc2.finales.Sano },
          { label: "Tumor", v1: esc1.finales.Tumor, v2: esc2.finales.Tumor },
          { label: "Inmune", v1: esc1.finales.Inmune, v2: esc2.finales.Inmune },
        ];

    const slotW = pw / groups.length;
    const barW = Math.min(22, slotW * 0.28);

    groups.forEach((g, idx) => {
      const cx = padL + idx * slotW + slotW * 0.5;
      const h1Bar = (Math.max(0, Math.min(100, Number(g.v1 || 0))) / 100) * ph;
      const h2Bar = (Math.max(0, Math.min(100, Number(g.v2 || 0))) / 100) * ph;

      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(cx - barW - 2, padT + ph - h1Bar, barW, h1Bar);

      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(cx + 2, padT + ph - h2Bar, barW, h2Bar);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(g.label, cx, padT + ph + 15);
    });
    ctx.textAlign = "left";
  }
}

function actualizarTablasYComparacionV18(esc1, esc2, todosEscenarios) {
  asegurarEstructurasTablasYGraficasV18();

  const picoBody = document.querySelector("#tabla-pico-maximo tbody");
  if (picoBody) {
    const basePico = Number(esc1.pico || 0);
    const paresPico = [
      { etiqueta: `Escenario 1 · ${esc1.nombre}`, rec: esc1 },
      { etiqueta: `Escenario 2 · ${esc2.nombre}`, rec: esc2 },
    ];
    picoBody.innerHTML = paresPico
      .map((item) => {
        const diff = Number(item.rec.pico || 0) - basePico;
        const diffTxt = diff === 0 ? "Base (0)" : `${diff > 0 ? "+" : ""}${diff}`;
        return `<tr><td><strong>${item.etiqueta}</strong></td><td>${item.rec.pico}</td><td>Gen ${item.rec.picoGen ?? 0}</td><td>${diffTxt}</td></tr>`;
      })
      .join("");
  }

  const compHead = document.getElementById("thead-composicion-final");
  const compBody = document.querySelector("#tabla-composicion-final tbody");
  if (casoActivo === "sir") {
    if (compHead) {
      compHead.innerHTML = "<tr><th>Escenario</th><th>S Final</th><th>I Final</th><th>R Final</th></tr>";
    }
    if (compBody) {
      compBody.innerHTML = [
        `<tr><td><strong>Escenario 1 · ${esc1.nombre}</strong></td><td>${esc1.finales.S}</td><td>${esc1.finales.I}</td><td>${esc1.finales.R}</td></tr>`,
        `<tr><td><strong>Escenario 2 · ${esc2.nombre}</strong></td><td>${esc2.finales.S}</td><td>${esc2.finales.I}</td><td>${esc2.finales.R}</td></tr>`,
      ].join("");
    }
    renderizarTablaComparativa(
      [
        { nombre: `Escenario 1 · ${esc1.nombre}`, pico: esc1.pico, m1: esc1.finales.S, m2: esc1.finales.I, m3: esc1.finales.R },
        { nombre: `Escenario 2 · ${esc2.nombre}`, pico: esc2.pico, m1: esc2.finales.S, m2: esc2.finales.I, m3: esc2.finales.R },
      ],
      ["Escenario Seleccionado", "Pico Maximo (I)", "S Final", "I Final", "R Final"]
    );
  } else {
    if (compHead) {
      compHead.innerHTML = "<tr><th>Escenario</th><th>Sano Final</th><th>Tumor Final</th><th>Inmune Final</th><th>Necrotico Final</th></tr>";
    }
    if (compBody) {
      compBody.innerHTML = [
        `<tr><td><strong>Escenario 1 · ${esc1.nombre}</strong></td><td>${esc1.finales.Sano}</td><td>${esc1.finales.Tumor}</td><td>${esc1.finales.Inmune}</td><td>${esc1.finales.Necrotico}</td></tr>`,
        `<tr><td><strong>Escenario 2 · ${esc2.nombre}</strong></td><td>${esc2.finales.Sano}</td><td>${esc2.finales.Tumor}</td><td>${esc2.finales.Inmune}</td><td>${esc2.finales.Necrotico}</td></tr>`,
      ].join("");
    }
    renderizarTablaComparativa(
      [
        { nombre: `Escenario 1 · ${esc1.nombre}`, pico: esc1.pico, m1: esc1.finales.Sano, m2: esc1.finales.Tumor, m3: `${esc1.finales.Inmune} / ${esc1.finales.Necrotico}` },
        { nombre: `Escenario 2 · ${esc2.nombre}`, pico: esc2.pico, m1: esc2.finales.Sano, m2: esc2.finales.Tumor, m3: `${esc2.finales.Inmune} / ${esc2.finales.Necrotico}` },
      ],
      ["Escenario Seleccionado", "Pico Maximo (Tumor)", "Sano Final", "Tumor Final", "Inmune / Necrotico Final"]
    );
  }

  dibujarGraficasComparacion1vs2(esc1, esc2, todosEscenarios);
}

function mejorarModuloPredeterminadosYComparadorV18() {
  asegurarBloquesPredeterminadosYComparador();
  asegurarEstructurasTablasYGraficasV18();

  const escenarios = obtenerEscenariosDisponiblesV18();
  const listaPred = CASOS_PREDETERMINADOS[casoActivo] || [];
  const presetBox = document.getElementById("preset-catalog-box");

  if (presetBox) {
    presetBox.innerHTML = `
      <div class="preset-catalog-header">
        <h3>Casos Predeterminados (${listaPred.length} configuraciones)</h3>
        <span class="muted-note">Selecciona un caso para cargar su configuracion</span>
      </div>
      <div class="preset-cards-list">
        ${listaPred
          .map(
            (p) => `
          <div class="preset-item-card">
            <div class="preset-item-info">
              <span class="preset-item-title">${p.nombre}</span>
              <span class="preset-item-desc">${p.desc}</span>
            </div>
            <div class="preset-item-actions">
              <button type="button" class="btn-mini" data-cargar-cfg="${p.id}">Cargar Configuracion</button>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    `;

    presetBox.querySelectorAll("[data-cargar-cfg]").forEach((btn) => {
      btn.addEventListener("click", () => cargarConfiguracionPredeterminada(btn.dataset.cargar-cfg));
    });
  }

  const vsBox = document.getElementById("vs-comparator-box");
  if (vsBox && escenarios.length > 0) {
    const idx1Prev = Number(document.getElementById("sel-esc-1")?.value ?? 0);
    const idx2Prev = Number(document.getElementById("sel-esc-2")?.value ?? (escenarios.length > 1 ? 1 : 0));
    const idx1 = Math.min(Math.max(0, idx1Prev), escenarios.length - 1);
    const idx2 = Math.min(Math.max(0, idx2Prev), escenarios.length - 1);
    const esc1 = escenarios[idx1];
    const esc2 = escenarios[idx2];

    const m1Key = casoActivo === "sir" ? "S" : "Sano";
    const m2Key = casoActivo === "sir" ? "I" : "Tumor";
    const diffPico = Number(esc2.pico) - Number(esc1.pico);
    const diffM1 = Number(esc2.finales[m1Key] || 0) - Number(esc1.finales[m1Key] || 0);
    const diffM2 = Number(esc2.finales[m2Key] || 0) - Number(esc1.finales[m2Key] || 0);

    vsBox.innerHTML = `
      <div class="panel-header-row">
        <h3>Comparador Claro: Escenario 1 vs. Escenario 2</h3>
        <span class="muted-note">Tablas de Pico Maximo, Composicion Final y Graficas comparativas</span>
      </div>
      <div class="vs-selectors-row">
        <label class="field">
          <span>Escenario 1</span>
          <select id="sel-esc-1">
            ${escenarios.map((g, i) => `<option value="${i}" ${i === idx1 ? "selected" : ""}>${g.nombre} (Pico ${g.pico})</option>`).join("")}
          </select>
        </label>
        <div class="vs-badge">VS</div>
        <label class="field">
          <span>Escenario 2</span>
          <select id="sel-esc-2">
            ${escenarios.map((g, i) => `<option value="${i}" ${i === idx2 ? "selected" : ""}>${g.nombre} (Pico ${g.pico})</option>`).join("")}
          </select>
        </label>
        <button type="button" class="btn-pill btn-apply" id="btn-comparar-1-vs-2">Comparar 1 vs 2</button>
      </div>
      <div class="vs-summary-grid" id="vs-summary-grid">
        <div class="vs-metric-card">
          <strong>Pico Maximo (${m2Key})</strong>
          <span>Esc. 1: <b>${esc1.pico}</b> · Esc. 2: <b>${esc2.pico}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffPico >= 0 ? "+" : ""}${diffPico}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Final ${m1Key}</strong>
          <span>Esc. 1: <b>${esc1.finales[m1Key]}</b> · Esc. 2: <b>${esc2.finales[m1Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffM1 >= 0 ? "+" : ""}${diffM1}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Final ${m2Key}</strong>
          <span>Esc. 1: <b>${esc1.finales[m2Key]}</b> · Esc. 2: <b>${esc2.finales[m2Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${diffM2 >= 0 ? "+" : ""}${diffM2}</span>
        </div>
      </div>
    `;

    const ejecutarActualizacion1vs2 = () => {
      const n1 = Number(document.getElementById("sel-esc-1")?.value || 0);
      const n2 = Number(document.getElementById("sel-esc-2")?.value || 0);
      const a = escenarios[n1] || escenarios[0];
      const b = escenarios[n2] || escenarios[0];

      const dPico = Number(b.pico) - Number(a.pico);
      const dM1 = Number(b.finales[m1Key] || 0) - Number(a.finales[m1Key] || 0);
      const dM2 = Number(b.finales[m2Key] || 0) - Number(a.finales[m2Key] || 0);

      document.getElementById("vs-summary-grid").innerHTML = `
        <div class="vs-metric-card">
          <strong>Pico Maximo (${m2Key})</strong>
          <span>Esc. 1: <b>${a.pico}</b> · Esc. 2: <b>${b.pico}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dPico >= 0 ? "+" : ""}${dPico}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Final ${m1Key}</strong>
          <span>Esc. 1: <b>${a.finales[m1Key]}</b> · Esc. 2: <b>${b.finales[m1Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dM1 >= 0 ? "+" : ""}${dM1}</span>
        </div>
        <div class="vs-metric-card">
          <strong>Final ${m2Key}</strong>
          <span>Esc. 1: <b>${a.finales[m2Key]}</b> · Esc. 2: <b>${b.finales[m2Key]}</b></span>
          <span class="muted-note">Diferencia (Esc. 2 - Esc. 1): ${dM2 >= 0 ? "+" : ""}${dM2}</span>
        </div>
      `;

      actualizarTablasYComparacionV18(a, b, escenarios);
      document.getElementById("comparison-meta").textContent = `Comparando Escenario 1 vs Escenario 2 (${a.generaciones} gens)`;
    };

    vsBox.querySelector("#btn-comparar-1-vs-2")?.addEventListener("click", ejecutarActualizacion1vs2);
    vsBox.querySelector("#sel-esc-1")?.addEventListener("change", ejecutarActualizacion1vs2);
    vsBox.querySelector("#sel-esc-2")?.addEventListener("change", ejecutarActualizacion1vs2);

    actualizarTablasYComparacionV18(esc1, esc2, escenarios);
  }
}

const _prevRenderV18 = typeof renderizarTodo === "function" ? renderizarTodo : null;
if (_prevRenderV18) {
  renderizarTodo = function (...args) {
    _prevRenderV18(...args);
    mejorarModuloPredeterminadosYComparadorV18();
  };
}

document.addEventListener("DOMContentLoaded", () => {
  setTimeout(() => mejorarModuloPredeterminadosYComparadorV18(), 120);
});


// --- v19: Escenarios preconfigurados (Umbral 2 y 3 con distribucion aleatoria fresca cada vez) + carga directa ---
(function activarParcheV19() {
  function aplicarEscenarioPreconfiguradoV19(clave) {
    pausarSimulacion();
    const semillaFresca = (Date.now() ^ Math.floor(Math.random() * 1000000007)) >>> 0 || 42;

    if (clave === "sir_exp1") {
      casoActivo = "sir";
      pincelActivo = 1;
      estadoSir.umbral = 2;
      estadoSir.distribucion = "aleatoria";
      estadoSir.infectados_iniciales = 10;
      estadoSir.duracion_infeccion = estadoSir.duracion_infeccion || 2;
      estadoSir.semilla = semillaFresca;
      inicializarSir();
    } else if (clave === "sir_exp2") {
      casoActivo = "sir";
      pincelActivo = 1;
      estadoSir.umbral = 3;
      estadoSir.distribucion = "aleatoria";
      estadoSir.infectados_iniciales = 10;
      estadoSir.duracion_infeccion = estadoSir.duracion_infeccion || 2;
      estadoSir.semilla = semillaFresca;
      inicializarSir();
    } else if (clave === "sir_exp3") {
      casoActivo = "sir";
      pincelActivo = 1;
      estadoSir.umbral = 2;
      estadoSir.distribucion = "cluster";
      estadoSir.posicion_cluster = "centro";
      estadoSir.infectados_iniciales = 10;
      estadoSir.semilla = semillaFresca;
      inicializarSir();
    } else if (clave === "tumor_normal") {
      casoActivo = "tumor";
      estadoTumor.umbral_proliferacion = 2;
      estadoTumor.tumor_inicial = 10;
      estadoTumor.inmunes_iniciales = 15;
      estadoTumor.vida_inmune = 5;
      estadoTumor.muerte_tras_combate = false;
      estadoTumor.destino_muerte_inmune = "sano";
      estadoTumor.semilla = semillaFresca;
      inicializarTumor();
    } else if (clave === "tumor_supresion") {
      casoActivo = "tumor";
      estadoTumor.umbral_proliferacion = 2;
      estadoTumor.tumor_inicial = 14;
      estadoTumor.inmunes_iniciales = 4;
      estadoTumor.vida_inmune = 3;
      estadoTumor.muerte_tras_combate = true;
      estadoTumor.destino_muerte_inmune = "sano";
      estadoTumor.semilla = semillaFresca;
      inicializarTumor();
    } else if (clave === "tumor_terapia") {
      casoActivo = "tumor";
      estadoTumor.umbral_proliferacion = 3;
      estadoTumor.tumor_inicial = 8;
      estadoTumor.inmunes_iniciales = 24;
      estadoTumor.vida_inmune = 8;
      estadoTumor.muerte_tras_combate = false;
      estadoTumor.destino_muerte_inmune = "sano";
      estadoTumor.semilla = semillaFresca;
      inicializarTumor();
    }

    if (typeof renderizarControlesCaso === "function") renderizarControlesCaso();
    if (typeof renderizarTodo === "function") renderizarTodo();
  }

  function cargarCasoPredeterminadoDirectoV19(idCaso) {
    const lista = CASOS_PREDETERMINADOS[casoActivo] || [];
    const item = lista.find((x) => x.id === idCaso);
    if (!item) return;
    pausarSimulacion();
    const copiaParams = { ...item.params };
    if (copiaParams.distribucion === "aleatoria" || copiaParams.distribucion_tumor === "aleatoria") {
      copiaParams.semilla = (Date.now() ^ Math.floor(Math.random() * 1000000007)) >>> 0 || 42;
    }
    if (casoActivo === "sir") {
      Object.assign(estadoSir, copiaParams);
      inicializarSir();
    } else {
      Object.assign(estadoTumor, copiaParams);
      inicializarTumor();
    }
    if (typeof renderizarControlesCaso === "function") renderizarControlesCaso();
    if (typeof renderizarTodo === "function") renderizarTodo();
  }

  // Delegacion global para asegurar que cualquier clic en Escenarios preconfigurados o Casos Predeterminados dispare de inmediato
  document.addEventListener("click", (ev) => {
    const presetBtn = ev.target.closest("#study-list [data-preset], [data-preset]");
    if (presetBtn && presetBtn.dataset.preset) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      aplicarEscenarioPreconfiguradoV19(presetBtn.dataset.preset);
      return;
    }

    const predBtn = ev.target.closest("[data-cargar-cfg], [data-load-preset]");
    if (predBtn) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const id = predBtn.dataset.cargarCfg || predBtn.dataset.loadPreset;
      cargarCasoPredeterminadoDirectoV19(id);
    }
  }, true);

  // Asegurar que los chips de #study-list tengan etiquetas claras con "(Aleatoria)" para exp1 y exp2
  const _prevRenderControles = typeof renderizarControlesCaso === "function" ? renderizarControlesCaso : null;
  if (_prevRenderControles) {
    renderizarControlesCaso = function (...args) {
      _prevRenderControles(...args);
      if (casoActivo === "sir") {
        const studyList = document.getElementById("study-list");
        if (studyList) {
          studyList.innerHTML = `
            <button type="button" class="study-chip" data-preset="sir_exp1">Exp 1 · Umbral 2 (Aleatoria)</button>
            <button type="button" class="study-chip" data-preset="sir_exp2">Exp 2 · Umbral 3 (Aleatoria)</button>
            <button type="button" class="study-chip" data-preset="sir_exp3">Exp 3 · Cluster Centro</button>
          `;
        }
      }
    };
  }
})();
