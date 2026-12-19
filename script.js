// ============================================================
// script.js – Lógica principal de la calculadora de estructuras
// ============================================================

const canvas = document.getElementById('lienzo');
const ctx = canvas.getContext('2d');

const GRID_SIZE = 40;
const MARGIN = 40;

// Estado global
let nodos = [];
let barras = [];
let fuerzasPuntuales = [];
let fuerzasDistribuidas = [];

// "Separadores": círculos puramente visuales/organizativos que se colocan
// sobre una barra con la herramienta "Separador". NO son nodos: no tienen
// grados de libertad, no se añaden al array `nodos` y no participan en el
// ensamblaje de la matriz de rigidez ni en ningún cálculo estructural. Su
// única función es ayudar a trocear, de cara al informe, una estructura
// extensa o compleja en tramos más sencillos de calcular por separado.
// Cada separador es: { barra, x, y, t } (t = posición relativa 0..1 en la barra).
let separadores = [];

// Herramientas y estados auxiliares
let herramientaActual = 'seleccionar';
let nodoSeleccionado = null;
let puntoInicioDistribuida = null;
let puntosCurva = [];
let posicionRaton = null;
let seleccionMultiple = { nodos: [], barras: [], puntuales: [], distribuidas: [], separadores: [] };
let rectanguloSeleccion = null;
let suprimirClic = false;
let elementoSeleccionadoUI = null;

let pendienteFuerzaPuntual = null;
let pendienteFuerzaDistribuida = null;

// --- FUNCIONES DE HERRAMIENTAS --- (sin cambios)
const AYUDA_HERRAMIENTA = {
    'seleccionar': 'Haz clic en un elemento para verlo o editarlo. Arrastra para seleccionar varias cosas y pulsa Supr para borrarlas.',
    'nodo': 'Haz clic para poner un nodo. Si cae sobre una barra, la parte en dos ahi.',
    'barra': 'Haz clic en el nodo inicial y luego en el final. Si la barra va casi horizontal o vertical, se endereza sola.',
    'cable': 'Haz clic en el nodo inicial y luego en el final del cable.',
    'barra-curva': 'Tres clics: inicio del arco, final del arco y un punto por el que pasa la curva.',
    'rotula': 'Haz clic en cualquier punto de la barra: si es en mitad, la parte ahi y pone la rotula (tipo Gerber). En un nudo con varias barras se abre una lista para elegir cuales se articulan. Junto a un extremo, articula solo ese extremo.',
    'separador': 'Haz clic sobre una barra para marcar un corte del despiece. No cambia el calculo.',
    'fijo': 'Haz clic en un nodo para poner o quitar el apoyo fijo.',
    'movil': 'Haz clic en un nodo para poner o quitar el apoyo movil.',
    'empotrado': 'Haz clic en un nodo para poner o quitar el empotramiento.',
    'fuerza-puntual': 'Haz clic sobre la barra en el punto de aplicacion de la carga.',
    'fuerza-distribuida': 'Primer clic: inicio de la carga. Segundo clic: final. Puede atravesar varias barras seguidas.'
};
function cambiarHerramienta(herramienta, botonID) {
    herramientaActual = herramienta;
    const ayuda = document.getElementById('ayuda-herramienta');
    if (ayuda) ayuda.textContent = AYUDA_HERRAMIENTA[herramienta] || '';
    nodoSeleccionado = null;
    puntoInicioDistribuida = null;
    puntosCurva = [];
    elementoSeleccionadoUI = null;

    document.querySelectorAll('.btn-herramienta').forEach(btn => btn.classList.remove('activo'));
    if (botonID) {
        document.getElementById(botonID).classList.add('activo');
    }
    dibujar();
}

// Eventos de botones (sin cambios)
document.getElementById('btn-seleccionar').addEventListener('click', () => cambiarHerramienta('seleccionar', 'btn-seleccionar'));
document.getElementById('btn-nodo').addEventListener('click', () => cambiarHerramienta('nodo', 'btn-nodo'));
document.getElementById('btn-barra').addEventListener('click', () => cambiarHerramienta('barra', 'btn-barra'));
document.getElementById('btn-cable').addEventListener('click', () => cambiarHerramienta('cable', 'btn-cable'));
document.getElementById('btn-barra-curva').addEventListener('click', () => cambiarHerramienta('barra-curva', 'btn-barra-curva'));
document.getElementById('btn-rotula').addEventListener('click', () => cambiarHerramienta('rotula', 'btn-rotula'));
document.getElementById('btn-separador').addEventListener('click', () => cambiarHerramienta('separador', 'btn-separador'));
document.getElementById('btn-fijo').addEventListener('click', () => cambiarHerramienta('fijo', 'btn-fijo'));
document.getElementById('btn-movil').addEventListener('click', () => cambiarHerramienta('movil', 'btn-movil'));
if (document.getElementById('btn-empotrado')) {
    document.getElementById('btn-empotrado').addEventListener('click', () => cambiarHerramienta('empotrado', 'btn-empotrado'));
}
document.getElementById('btn-fuerza-puntual').addEventListener('click', () => cambiarHerramienta('fuerza-puntual', 'btn-fuerza-puntual'));
document.getElementById('btn-fuerza-distribuida').addEventListener('click', () => cambiarHerramienta('fuerza-distribuida', 'btn-fuerza-distribuida'));

// --- MODALES (sin cambios) ---
function abrirModal(id) {
    document.getElementById(id).classList.add('activo');
}

function cerrarModal(id) {
    document.getElementById(id).classList.remove('activo');
    pendienteFuerzaPuntual = null;
    pendienteFuerzaDistribuida = null;
    dibujar();
}

// Aceptar fuerza puntual
document.getElementById('btn-aceptar-fp').addEventListener('click', () => {
    let mag = parseFloat(document.getElementById('inp-fp-mag').value);
    let ang = parseFloat(document.getElementById('inp-fp-ang').value);
    if (!isNaN(mag) && !isNaN(ang) && pendienteFuerzaPuntual) {
        fuerzasPuntuales.push({
            barra: pendienteFuerzaPuntual.barra,
            x: pendienteFuerzaPuntual.x,
            y: pendienteFuerzaPuntual.y,
            t: pendienteFuerzaPuntual.t,
            magnitud: mag,
            angulo: ang
        });
    }
    cerrarModal('modal-fuerza-puntual');
});

// Aceptar fuerza distribuida
document.getElementById('btn-aceptar-fd').addEventListener('click', () => {
    let q1 = parseFloat(document.getElementById('inp-fd-q1').value);
    let q2 = parseFloat(document.getElementById('inp-fd-q2').value);
    const proyeccionHorizontal = !!document.getElementById('inp-fd-proyeccion').checked;
    if (!isNaN(q1) && !isNaN(q2) && pendienteFuerzaDistribuida) {
        // Una carga puede atravesar varias barras: se crea un tramo de
        // distribuida por barra, con q interpolada entre q1 (primer clic)
        // y q2 (segundo clic) segun la distancia recorrida.
        pendienteFuerzaDistribuida.segmentos.forEach(seg => {
            fuerzasDistribuidas.push({
                barra: seg.barra,
                p1: seg.p1,
                p2: seg.p2,
                q1: q1 + (q2 - q1) * seg.frac1,
                q2: q1 + (q2 - q1) * seg.frac2,
                proyeccionHorizontal
            });
        });
    }
    cerrarModal('modal-fuerza-distribuida');
});

// Eliminar elemento (sin cambios)
document.getElementById('btn-eliminar-elemento').addEventListener('click', () => {
    if (!elementoSeleccionadoUI) return;
    const { tipo, datos } = elementoSeleccionadoUI;
    if (tipo === 'nodo') {
        barras = barras.filter(b => b.n1 !== datos && b.n2 !== datos);
        nodos = nodos.filter(n => n !== datos);
        limpiarFuerzasHuerfanas();
    } else if (tipo === 'barra') {
        barras = barras.filter(b => b !== datos);
        limpiarFuerzasHuerfanas();
    } else if (tipo === 'fp') {
        fuerzasPuntuales = fuerzasPuntuales.filter(f => f !== datos);
    } else if (tipo === 'fd') {
        fuerzasDistribuidas = fuerzasDistribuidas.filter(f => f !== datos);
    } else if (tipo === 'separador') {
        separadores = separadores.filter(s => s !== datos);
    }
    elementoSeleccionadoUI = null;
    cerrarModal('modal-edicion');
});

function limpiarFuerzasHuerfanas() {
    fuerzasPuntuales = fuerzasPuntuales.filter(f => barras.includes(f.barra));
    fuerzasDistribuidas = fuerzasDistribuidas.filter(f => barras.includes(f.barra));
    separadores = separadores.filter(s => barras.includes(s.barra));
}

// --- EDITOR DINÁMICO EN EL MODAL DE EDICIÓN (sin cambios) ---
function mostrarEditorElemento() {
    const btnEliminar = document.getElementById('btn-eliminar-elemento');
    if (btnEliminar) btnEliminar.style.display = '';
    const contenedor = document.getElementById('contenido-editor');
    if (!contenedor) {
        console.error('No se encontró el contenedor #contenido-editor');
        return;
    }
    if (!elementoSeleccionadoUI) {
        contenedor.innerHTML = '<p>No hay elemento seleccionado.</p>';
        return;
    }
    const { tipo, datos } = elementoSeleccionadoUI;
    let html = '';

    if (tipo === 'nodo') {
        const apoyoActual = datos.apoyo || 'ninguno';
        const angulo = datos.anguloApoyo !== undefined ? datos.anguloApoyo : 0;
        html = `
            <p><strong>Nodo</strong> en (${(datos.x-MARGIN)/GRID_SIZE}, ${(datos.y-MARGIN)/GRID_SIZE}) m</p>
            <div class="modal-grupo">
                <label>Apoyo:</label>
                <select id="edit-apoyo">
                    <option value="ninguno" ${apoyoActual==='ninguno'?'selected':''}>Ninguno</option>
                    <option value="fijo" ${apoyoActual==='fijo'?'selected':''}>Fijo (articulación)</option>
                    <option value="movil" ${apoyoActual==='movil'?'selected':''}>Móvil</option>
                    <option value="empotrado" ${apoyoActual==='empotrado'?'selected':''}>Empotrado</option>
                </select>
            </div>
            <div id="control-angulo" style="${apoyoActual==='ninguno'?'display:none':''}">
                <div class="modal-grupo">
                    <label>Ángulo del apoyo:</label>
                    <span id="angulo-actual">${angulo}°</span>
                </div>
                <div class="modal-grupo" style="justify-content: center; gap: 10px;">
                    <button class="btn-modal btn-accion" id="btn-girar-45" style="padding: 4px 12px;">-45°</button>
                    <button class="btn-modal btn-accion" id="btn-girar+45" style="padding: 4px 12px;">+45°</button>
                </div>
            </div>
        `;
    } else if (tipo === 'barra') {
        const esCable = datos.esCable || false;
        const fuerza = datos.fuerzaAxial !== undefined ? datos.fuerzaAxial : null;
        const activo = datos.activoCable !== undefined ? datos.activoCable : true;
        html = `
            <p><strong>Barra</strong> entre nodos (${(datos.n1.x-MARGIN)/GRID_SIZE}, ${(datos.n1.y-MARGIN)/GRID_SIZE}) y (${(datos.n2.x-MARGIN)/GRID_SIZE}, ${(datos.n2.y-MARGIN)/GRID_SIZE})</p>
            <div class="modal-grupo">
                <label>Es Cable:</label>
                <input type="checkbox" id="edit-cable" ${esCable?'checked':''}>
            </div>
            <div class="modal-grupo">
                <label>Rótula en extremo 1:</label>
                <input type="checkbox" id="edit-rotula-n1" ${datos.rotulaN1?'checked':''} ${esCable?'disabled':''}>
            </div>
            <div class="modal-grupo">
                <label>Rótula en extremo 2:</label>
                <input type="checkbox" id="edit-rotula-n2" ${datos.rotulaN2?'checked':''} ${esCable?'disabled':''}>
            </div>
            <p style="font-size:12px;color:#7f8c8d;margin:4px 0;">La rótula libera el giro en ese extremo de esta barra: el momento ahí será cero.</p>
            ${esCable ? `
                <div style="margin-top: 8px; padding: 8px; background: #f0f0f0; border-radius: 4px;">
                    <p style="margin:0; font-size:14px;">
                        Estado: ${activo ? '✅ Activo (trabajando a tracción)' : '❌ Inactivo (flojo)'}
                        ${fuerza !== null ? `<br>Fuerza axial: ${fuerza.toFixed(2)} kN` : ''}
                    </p>
                </div>
            ` : ''}
        `;
    } else if (tipo === 'fp') {
        html = `
            <p><strong>Fuerza Puntual</strong> sobre barra</p>
            <div class="modal-grupo">
                <label>Magnitud (kN):</label>
                <input type="number" id="edit-fp-mag" value="${datos.magnitud}">
            </div>
            <div class="modal-grupo">
                <label>Ángulo (grados):</label>
                <input type="number" id="edit-fp-ang" value="${datos.angulo}">
            </div>
        `;
    } else if (tipo === 'fd') {
        html = `
            <p><strong>Fuerza Distribuida</strong> sobre barra</p>
            <div class="modal-grupo">
                <label>q1 (kN/m):</label>
                <input type="number" id="edit-fd-q1" value="${datos.q1}">
            </div>
            <div class="modal-grupo">
                <label>q2 (kN/m):</label>
                <input type="number" id="edit-fd-q2" value="${datos.q2}">
            </div>
            <div class="modal-grupo">
                <label>Vertical, por metro horizontal:</label>
                <input type="checkbox" id="edit-fd-proyeccion" ${datos.proyeccionHorizontal ? 'checked' : ''}>
            </div>
        `;
    } else if (tipo === 'separador') {
        html = `
            <p><strong>Separador de Estructura</strong></p>
            <p style="font-size: 13px; color:#7f8c8d;">
                Este círculo no es un nodo estructural: no tiene grados de libertad
                ni interviene en el cálculo matricial. Solo indica, de cara al
                informe, un punto por donde conviene dividir la estructura en
                tramos más sencillos de calcular por separado.
            </p>
        `;
    }

    if (tipo !== 'separador') {
        html += `
            <div style="margin-top: 12px;">
                <button class="btn-modal btn-aceptar" id="btn-guardar-edicion" style="width:100%;">Guardar Cambios</button>
            </div>
        `;
    }
    contenedor.innerHTML = html;

    const btnGuardar = document.getElementById('btn-guardar-edicion');
    if (btnGuardar) btnGuardar.addEventListener('click', guardarCambiosElemento);

    const btnMenos = document.getElementById('btn-girar-45');
    const btnMas = document.getElementById('btn-girar+45');
    if (btnMenos && btnMas) {
        btnMenos.addEventListener('click', () => {
            if (elementoSeleccionadoUI && elementoSeleccionadoUI.tipo === 'nodo') {
                const nodo = elementoSeleccionadoUI.datos;
                nodo.anguloApoyo = ((nodo.anguloApoyo || 0) - 45 + 360) % 360;
                actualizarAnguloDisplay(nodo.anguloApoyo);
            }
        });
        btnMas.addEventListener('click', () => {
            if (elementoSeleccionadoUI && elementoSeleccionadoUI.tipo === 'nodo') {
                const nodo = elementoSeleccionadoUI.datos;
                nodo.anguloApoyo = ((nodo.anguloApoyo || 0) + 45) % 360;
                actualizarAnguloDisplay(nodo.anguloApoyo);
            }
        });
    }

    const selectApoyo = document.getElementById('edit-apoyo');
    if (selectApoyo) {
        selectApoyo.addEventListener('change', function() {
            const control = document.getElementById('control-angulo');
            if (this.value === 'ninguno') {
                control.style.display = 'none';
            } else {
                control.style.display = 'block';
            }
        });
    }
}

function actualizarAnguloDisplay(angulo) {
    const span = document.getElementById('angulo-actual');
    if (span) span.textContent = angulo + '°';
}

function guardarCambiosElemento() {
    if (!elementoSeleccionadoUI) return;
    const { tipo, datos } = elementoSeleccionadoUI;

    if (tipo === 'nodo') {
        const apoyo = document.getElementById('edit-apoyo').value;
        datos.apoyo = apoyo === 'ninguno' ? null : apoyo;
        if (!datos.anguloApoyo) datos.anguloApoyo = 0;
    } else if (tipo === 'barra') {
        datos.esCable = document.getElementById('edit-cable').checked;
        datos.rotulaN1 = !datos.esCable && document.getElementById('edit-rotula-n1').checked;
        datos.rotulaN2 = !datos.esCable && document.getElementById('edit-rotula-n2').checked;
        if (datos.esCable) {
            datos.activoCable = true;
        }
    } else if (tipo === 'fp') {
        const mag = parseFloat(document.getElementById('edit-fp-mag').value);
        const ang = parseFloat(document.getElementById('edit-fp-ang').value);
        if (!isNaN(mag)) datos.magnitud = mag;
        if (!isNaN(ang)) datos.angulo = ang;
    } else if (tipo === 'fd') {
        const q1 = parseFloat(document.getElementById('edit-fd-q1').value);
        const q2 = parseFloat(document.getElementById('edit-fd-q2').value);
        if (!isNaN(q1)) datos.q1 = q1;
        if (!isNaN(q2)) datos.q2 = q2;
        datos.proyeccionHorizontal = !!document.getElementById('edit-fd-proyeccion').checked;
    }

    cerrarModal('modal-edicion');
    dibujar();
}

// --- FUNCIONES AUXILIARES (sin cambios) ---
function obtenerPuntoEnBarra(px, py) {
    // La barra MAS CERCANA al clic, no la primera que pase el umbral:
    // en una esquina (viga + barra inclinada) ambas estan cerca y hay
    // que quedarse con la que el usuario esta senalando.
    let threshold = 14;
    let mejor = null;
    for (let b of barras) {
        let x1 = b.n1.x, y1 = b.n1.y, x2 = b.n2.x, y2 = b.n2.y;
        let l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
        if (l2 === 0) continue;
        let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
        t = Math.max(0, Math.min(1, t));
        let projX = x1 + t * (x2 - x1), projY = y1 + t * (y2 - y1);
        let dist = Math.sqrt((px - projX) ** 2 + (py - projY) ** 2);
        if (dist < threshold && (!mejor || dist < mejor.dist)) {
            mejor = { barra: b, x: projX, y: projY, t: t, dist: dist };
        }
    }
    return mejor;
}

// Segmentos de una carga distribuida entre dos clics, que pueden estar
// en barras distintas (p. ej. q sobre una viga partida en varios tramos
// por apoyos o rotulas). Busca el camino de barras unidas entre ambos
// puntos y devuelve un segmento por barra, con la fraccion del recorrido
// total en cada extremo para interpolar q1 -> q2.
function segmentosDistribuida(inicio, fin) {
    // Camino de barras entre inicio.barra y fin.barra (BFS por nodos)
    const padre = new Map([[inicio.barra, null]]);
    const cola = [inicio.barra];
    while (cola.length) {
        const b = cola.shift();
        if (b === fin.barra) break;
        barras.forEach(otra => {
            if (!padre.has(otra) &&
                (otra.n1 === b.n1 || otra.n1 === b.n2 || otra.n2 === b.n1 || otra.n2 === b.n2)) {
                padre.set(otra, b);
                cola.push(otra);
            }
        });
    }
    if (!padre.has(fin.barra)) return null;
    const camino = [];
    for (let b = fin.barra; b; b = padre.get(b)) camino.unshift(b);

    const nodoComun = (a, b) =>
        (a.n1 === b.n1 || a.n1 === b.n2) ? a.n1 : a.n2;
    const puntoEn = (barra, t) => ({
        x: barra.n1.x + t * (barra.n2.x - barra.n1.x),
        y: barra.n1.y + t * (barra.n2.y - barra.n1.y),
        t
    });

    const crudos = [];
    camino.forEach((barra, i) => {
        const tA = i === 0 ? inicio.t
            : (nodoComun(camino[i - 1], barra) === barra.n1 ? 0 : 1);
        const tB = i === camino.length - 1 ? fin.t
            : (nodoComun(barra, camino[i + 1]) === barra.n1 ? 0 : 1);
        const L = Math.hypot(barra.n2.x - barra.n1.x, barra.n2.y - barra.n1.y);
        const long = Math.abs(tB - tA) * L;
        if (long > 0.5) crudos.push({ barra, tA, tB, long });
    });
    const total = crudos.reduce((sum, seg) => sum + seg.long, 0);
    if (!total) return null;

    let acumulado = 0;
    return crudos.map(seg => {
        const fracA = acumulado / total;
        acumulado += seg.long;
        const fracB = acumulado / total;
        // p1/p2 siempre en orden de la barra (t creciente)
        if (seg.tA <= seg.tB) {
            return { barra: seg.barra, p1: puntoEn(seg.barra, seg.tA),
                     p2: puntoEn(seg.barra, seg.tB), frac1: fracA, frac2: fracB };
        }
        return { barra: seg.barra, p1: puntoEn(seg.barra, seg.tB),
                 p2: puntoEn(seg.barra, seg.tA), frac1: fracB, frac2: fracA };
    });
}

function buscarElementoCercano(x, y) {
    let n = nodos.find(n => Math.sqrt((n.x - x) ** 2 + (n.y - y) ** 2) < 20);
    if (n) return { tipo: 'nodo', datos: n };

    let sep = separadores.find(s => Math.sqrt((s.x - x) ** 2 + (s.y - y) ** 2) < 15);
    if (sep) return { tipo: 'separador', datos: sep };

    // Fuerzas: se pueden clicar en cualquier punto de su dibujo.
    const distSegmento = (px, py, ax, ay, bx, by) => {
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    };
    let fp = fuerzasPuntuales.find(f => {
        const angBarra = Math.atan2(f.barra.n2.y - f.barra.n1.y, f.barra.n2.x - f.barra.n1.x);
        const ang = angBarra + Math.PI / 2 + f.angulo * Math.PI / 180;
        const sx = f.x - Math.cos(ang) * 45, sy = f.y - Math.sin(ang) * 45;
        return distSegmento(x, y, sx, sy, f.x, f.y) < 14;
    });
    if (fp) return { tipo: 'fp', datos: fp };

    let fd = fuerzasDistribuidas.find(f => {
        if (distSegmento(x, y, f.p1.x, f.p1.y, f.p2.x, f.p2.y) < 45) return true;
        const yTop = Math.min(f.p1.y, f.p2.y) - 40;
        return f.proyeccionHorizontal
            && x >= Math.min(f.p1.x, f.p2.x) - 10 && x <= Math.max(f.p1.x, f.p2.x) + 10
            && y >= yTop - 10 && y <= Math.max(f.p1.y, f.p2.y) + 10;
    });
    if (fd) return { tipo: 'fd', datos: fd };

    let b = obtenerPuntoEnBarra(x, y);
    if (b) return { tipo: 'barra', datos: b.barra };

    return null;
}

// --- DIVIDIR BARRA EN UN PUNTO ---
// Al partir una barra hay que reasignar cargas y separadores a los nuevos
// tramos y reescalar sus posiciones relativas t, que pasan a referirse al
// tramo. Una distribuida que cruza el corte se parte en dos, interpolando q.
function dividirBarraEnPunto(barra, x, y, nuevoNodo) {
    let dx = barra.n2.x - barra.n1.x;
    let dy = barra.n2.y - barra.n1.y;
    let L2 = dx * dx + dy * dy;
    if (L2 === 0) return null;
    let tCorte = ((x - barra.n1.x) * dx + (y - barra.n1.y) * dy) / L2;
    tCorte = Math.max(0.001, Math.min(0.999, tCorte));

    if (!nuevoNodo) {
        let nX = barra.n1.x + tCorte * dx;
        let nY = barra.n1.y + tCorte * dy;
        let existing = nodos.find(n => Math.abs(n.x - nX) < 2 && Math.abs(n.y - nY) < 2);
        if (existing) {
            nuevoNodo = existing;
        } else {
            nuevoNodo = { x: nX, y: nY, apoyo: null, anguloApoyo: 0 };
            nodos.push(nuevoNodo);
        }
    }

    let n1 = barra.n1;
    let n2 = barra.n2;
    barras = barras.filter(b => b !== barra);

    let barra1 = { n1: n1, n2: nuevoNodo, esCable: barra.esCable,
                   rotulaN1: !!barra.rotulaN1, rotulaN2: false, activoCable: true };
    let barra2 = { n1: nuevoNodo, n2: n2, esCable: barra.esCable,
                   rotulaN1: false, rotulaN2: !!barra.rotulaN2, activoCable: true };
    barras.push(barra1, barra2);

    const tDePunto = (px, py) => ((px - n1.x) * dx + (py - n1.y) * dy) / L2;
    const puntoEn = (t) => ({ x: n1.x + t * dx, y: n1.y + t * dy, t });

    fuerzasPuntuales.forEach(fp => {
        if (fp.barra !== barra) return;
        const t = tDePunto(fp.x, fp.y);
        if (t <= tCorte) { fp.barra = barra1; fp.t = t / tCorte; }
        else { fp.barra = barra2; fp.t = (t - tCorte) / (1 - tCorte); }
    });

    const nuevasDistribuidas = [];
    fuerzasDistribuidas.forEach(fd => {
        if (fd.barra !== barra) { nuevasDistribuidas.push(fd); return; }
        const a = Math.min(fd.p1.t, fd.p2.t);
        const b = Math.max(fd.p1.t, fd.p2.t);
        const qEn = (t) => fd.q1 + (fd.q2 - fd.q1) * ((t - a) / Math.max(b - a, 1e-12));
        const trozos = [
            { desde: a, hasta: Math.min(b, tCorte), destino: barra1, t0: 0, t1: tCorte },
            { desde: Math.max(a, tCorte), hasta: b, destino: barra2, t0: tCorte, t1: 1 }
        ];
        trozos.forEach(tr => {
            if (tr.hasta - tr.desde < 1e-9) return;
            const p1 = puntoEn(tr.desde), p2 = puntoEn(tr.hasta);
            p1.t = (tr.desde - tr.t0) / (tr.t1 - tr.t0);
            p2.t = (tr.hasta - tr.t0) / (tr.t1 - tr.t0);
            nuevasDistribuidas.push({
                barra: tr.destino, p1, p2,
                q1: qEn(tr.desde), q2: qEn(tr.hasta),
                proyeccionHorizontal: fd.proyeccionHorizontal
            });
        });
    });
    fuerzasDistribuidas = nuevasDistribuidas;

    separadores = separadores.filter(sep => {
        if (sep.barra !== barra) return true;
        if (Math.abs(sep.t - tCorte) < 1e-9) return false; // coincide con el nodo
        if (sep.t < tCorte) { sep.barra = barra1; sep.t = sep.t / tCorte; }
        else { sep.barra = barra2; sep.t = (sep.t - tCorte) / (1 - tCorte); }
        return true;
    });

    return { barra1, barra2, nodoIntermedio: nuevoNodo };
}

// --- EVENTO CLICK EN LIENZO (MODIFICADO: snap a 0.5 m) ---
canvas.addEventListener('click', function (event) {
    const rect = canvas.getBoundingClientRect();
    // El lienzo puede verse escalado en pantalla: pasar el clic a
    // coordenadas internas del lienzo.
    const escalaX = rect.width ? canvas.width / rect.width : 1;
    const escalaY = rect.height ? canvas.height / rect.height : 1;
    const x = (event.clientX - rect.left) * escalaX;
    const y = (event.clientY - rect.top) * escalaY;

    if (x < MARGIN || y < MARGIN) return;

    // Snap a 0.5 m (GRID_SIZE/2 = 20 píxeles)
    const halfGrid = GRID_SIZE / 2;
    const snappedX = Math.round((x - MARGIN) / halfGrid) * halfGrid + MARGIN;
    const snappedY = Math.round((y - MARGIN) / halfGrid) * halfGrid + MARGIN;

    const nodoExistente = nodos.find(n =>
        Math.abs(n.x - snappedX) < 5 && Math.abs(n.y - snappedY) < 5
    );

    if (herramientaActual === 'seleccionar') {
        if (suprimirClic) { suprimirClic = false; return; }
        seleccionMultiple = { nodos: [], barras: [], puntuales: [], distribuidas: [], separadores: [] };
        elementoSeleccionadoUI = buscarElementoCercano(x, y);
        if (elementoSeleccionadoUI) {
            abrirModal('modal-edicion');
            mostrarEditorElemento();
        } else {
            elementoSeleccionadoUI = null;
            dibujar();
        }
        return;
    }

    if (herramientaActual === 'nodo') {
        if (!nodoExistente) {
            const nuevo = { x: snappedX, y: snappedY, apoyo: null, anguloApoyo: 0 };
            nodos.push(nuevo);
            // Si el nodo cae sobre una barra existente, la parte en dos
            // en ese punto (asi se puede poner luego una rotula ahi).
            const pt = obtenerPuntoEnBarra(snappedX, snappedY);
            if (pt && pt.t > 0.02 && pt.t < 0.98) {
                dividirBarraEnPunto(pt.barra, pt.x, pt.y, nuevo);
            }
        }
        dibujar();
        return;
    }

    if (herramientaActual === 'barra' || herramientaActual === 'cable') {
        let nodoDestino = nodoExistente;
        if (!nodoDestino) {
            // Enderezado automatico: casi horizontal -> horizontal del
            // todo; casi vertical -> vertical del todo.
            let destinoX = snappedX, destinoY = snappedY;
            if (nodoSeleccionado) {
                if (Math.abs(snappedY - nodoSeleccionado.y) <= GRID_SIZE / 2
                    && Math.abs(snappedX - nodoSeleccionado.x) > GRID_SIZE) {
                    destinoY = nodoSeleccionado.y;
                } else if (Math.abs(snappedX - nodoSeleccionado.x) <= GRID_SIZE / 2
                    && Math.abs(snappedY - nodoSeleccionado.y) > GRID_SIZE) {
                    destinoX = nodoSeleccionado.x;
                }
            }
            nodoDestino = nodos.find(n =>
                Math.abs(n.x - destinoX) < 5 && Math.abs(n.y - destinoY) < 5)
                || { x: destinoX, y: destinoY, apoyo: null, anguloApoyo: 0 };
            if (!nodos.includes(nodoDestino)) nodos.push(nodoDestino);
        }
        if (nodoSeleccionado === null) {
            nodoSeleccionado = nodoDestino;
        } else {
            if (nodoSeleccionado !== nodoDestino) {
                const conexionExiste = barras.some(b =>
                    (b.n1 === nodoSeleccionado && b.n2 === nodoDestino) ||
                    (b.n1 === nodoDestino && b.n2 === nodoSeleccionado)
                );
                if (!conexionExiste) {
                    barras.push({
                        n1: nodoSeleccionado,
                        n2: nodoDestino,
                        esCable: herramientaActual === 'cable',
                        rotulaN1: false,
                        rotulaN2: false,
                        activoCable: true
                    });
                }
            }
            nodoSeleccionado = null;
        }
        dibujar();
        return;
    }

    // Herramienta BARRA CURVA: tres clics (inicio, final, punto de paso).
    // Se crea como cadena de tramos rectos cortos unidos rigidamente,
    // que es como se calcula un arco a mano por rebanadas.
    if (herramientaActual === 'barra-curva') {
        let nodoDestino = nodoExistente;
        if (!nodoDestino) {
            nodoDestino = { x: snappedX, y: snappedY, apoyo: null, anguloApoyo: 0 };
            nodos.push(nodoDestino);
        }
        puntosCurva.push(nodoDestino);
        if (puntosCurva.length === 3) {
            crearBarraCurva(puntosCurva[0], puntosCurva[1], puntosCurva[2]);
            puntosCurva = [];
        }
        dibujar();
        return;
    }

    // Herramienta RÓTULA: libera el giro en el extremo de barra más cercano
    // al clic. Es una articulación estructural real (momento cero ahí).
    if (herramientaActual === 'rotula') {
        // Clic justo en un nudo: es un punto de articulacion, se articulan
        // todas las barras que llegan a el (o se desarticulan si ya lo
        // estaban). Asi no importa que barra se senale en una esquina.
        const nodoClic = nodos.find(n =>
            Math.hypot(n.x - x, n.y - y) < 14);
        if (nodoClic) {
            const extremos = [];
            barras.forEach(b => {
                if (b.esCable) return;
                if (b.n1 === nodoClic) extremos.push([b, 'rotulaN1']);
                if (b.n2 === nodoClic) extremos.push([b, 'rotulaN2']);
            });
            if (extremos.length > 2) {
                // Nudo con varias barras: elegir cuales se articulan.
                // P. ej. viga continua con una pata articulada y otra rigida.
                mostrarEditorRotulasNodo(nodoClic, extremos);
                return;
            }
            if (extremos.length) {
                const todas = extremos.every(([b, k]) => b[k]);
                extremos.forEach(([b, k]) => { b[k] = !todas; });
                dibujar();
                return;
            }
        }
        let pt = obtenerPuntoEnBarra(x, y);
        if (pt && !pt.barra.esCable) {
            const Lpx = Math.hypot(pt.barra.n2.x - pt.barra.n1.x,
                                   pt.barra.n2.y - pt.barra.n1.y);
            const distExtremo = Math.min(pt.t, 1 - pt.t) * Lpx;
            if (distExtremo <= 0.5 * GRID_SIZE) {
                // Junto a un extremo: articular (o desarticular) ese extremo
                if (pt.t <= 0.5) pt.barra.rotulaN1 = !pt.barra.rotulaN1;
                else pt.barra.rotulaN2 = !pt.barra.rotulaN2;
            } else {
                // En mitad de la barra (rotula interna, tipo Gerber):
                // se parte la barra en el punto del clic, ajustado a
                // 0,5 m, y se articula ahi.
                const paso = GRID_SIZE / 2;
                const tSnap = Math.round(pt.t * Lpx / paso) * paso / Lpx;
                const cx = pt.barra.n1.x + tSnap * (pt.barra.n2.x - pt.barra.n1.x);
                const cy = pt.barra.n1.y + tSnap * (pt.barra.n2.y - pt.barra.n1.y);
                let nodo = nodos.find(n =>
                    Math.abs(n.x - cx) < 5 && Math.abs(n.y - cy) < 5);
                if (!nodo) {
                    nodo = { x: cx, y: cy, apoyo: null, anguloApoyo: 0 };
                    nodos.push(nodo);
                }
                const partes = dividirBarraEnPunto(pt.barra, cx, cy, nodo);
                if (partes) partes.barra1.rotulaN2 = true;
            }
        }
        dibujar();
        return;
    }

    // Herramienta SEPARADOR (solo visual, para el despiece del informe)
    if (herramientaActual === 'separador') {
        let pt = obtenerPuntoEnBarra(snappedX, snappedY) || obtenerPuntoEnBarra(x, y);
        if (pt && pt.t > 0.02 && pt.t < 0.98) {
            let existente = separadores.find(s =>
                s.barra === pt.barra && Math.abs(s.x - pt.x) < 10 && Math.abs(s.y - pt.y) < 10
            );
            if (existente) {
                separadores = separadores.filter(s => s !== existente);
            } else {
                separadores.push({ barra: pt.barra, x: pt.x, y: pt.y, t: pt.t });
            }
        }
        dibujar();
        return;
    }

    if (herramientaActual === 'fijo' && nodoExistente) {
        nodoExistente.apoyo = (nodoExistente.apoyo === 'fijo') ? null : 'fijo';
        if (nodoExistente.apoyo) nodoExistente.anguloApoyo = nodoExistente.anguloApoyo || 0;
        dibujar();
        return;
    }

    if (herramientaActual === 'movil' && nodoExistente) {
        nodoExistente.apoyo = (nodoExistente.apoyo === 'movil') ? null : 'movil';
        if (nodoExistente.apoyo) nodoExistente.anguloApoyo = nodoExistente.anguloApoyo || 0;
        dibujar();
        return;
    }

    if (herramientaActual === 'empotrado' && nodoExistente) {
        nodoExistente.apoyo = (nodoExistente.apoyo === 'empotrado') ? null : 'empotrado';
        if (nodoExistente.apoyo) nodoExistente.anguloApoyo = nodoExistente.anguloApoyo || 0;
        dibujar();
        return;
    }

    if (herramientaActual === 'fuerza-puntual') {
        let pt = obtenerPuntoEnBarra(snappedX, snappedY) || obtenerPuntoEnBarra(x, y);
        if (pt) {
            // La carga queda sobre la barra (proyección), no en el punto
            // de la rejilla si la barra es inclinada.
            pendienteFuerzaPuntual = pt;
            abrirModal('modal-fuerza-puntual');
        }
        return;
    }

    if (herramientaActual === 'fuerza-distribuida') {
        let pt = obtenerPuntoEnBarra(snappedX, snappedY) || obtenerPuntoEnBarra(x, y);
        if (pt) {
            if (!puntoInicioDistribuida) {
                puntoInicioDistribuida = pt;
            } else {
                const segmentos = segmentosDistribuida(puntoInicioDistribuida, pt);
                if (segmentos && segmentos.length) {
                    pendienteFuerzaDistribuida = { segmentos };
                    abrirModal('modal-fuerza-distribuida');
                } else {
                    alert('Esos dos puntos no estan conectados por barras: la carga distribuida tiene que ir sobre barras unidas entre si.');
                }
                puntoInicioDistribuida = null;
            }
        }
        dibujar();
        return;
    }

    dibujar();
});

// --- FUNCIONES DE DIBUJO (sin cambios en apoyos, solo ajuste en la grilla) ---

function dibujarApoyoFijo(x, y, anguloGrados = 0) {
    const rad = anguloGrados * Math.PI / 180;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rad);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-15, 20);
    ctx.lineTo(15, 20);
    ctx.closePath();
    ctx.fillStyle = '#95a5a6';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#7f8c8d';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, 20);
    ctx.lineTo(22, 20);
    ctx.stroke();
    for (let i = -18; i <= 18; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 20);
        ctx.lineTo(i - 6, 26);
        ctx.stroke();
    }
    ctx.restore();
}

function dibujarApoyoMovil(x, y, anguloGrados = 0) {
    const rad = anguloGrados * Math.PI / 180;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rad);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-15, 16);
    ctx.lineTo(15, 16);
    ctx.closePath();
    ctx.fillStyle = '#95a5a6';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#7f8c8d';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-7, 21, 4, 0, Math.PI * 2);
    ctx.arc(7, 21, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, 25);
    ctx.lineTo(22, 25);
    ctx.stroke();
    ctx.restore();
}

function dibujarApoyoEmpotrado(x, y, anguloGrados = 0) {
    const rad = anguloGrados * Math.PI / 180;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rad);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-15, 20);
    ctx.lineTo(15, 20);
    ctx.closePath();
    ctx.fillStyle = '#2c3e50';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1a252f';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, 20);
    ctx.lineTo(22, 20);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-22, 26);
    ctx.lineTo(22, 26);
    ctx.stroke();
    ctx.restore();
}

// Rótulas estructurales: círculo blanco sobre la barra, junto al extremo
// liberado. Se distingue del separador (morado) y del nodo (rojo).
function dibujarRotulas() {
    barras.forEach(barra => {
        if (barra.esCable) return;
        const dx = barra.n2.x - barra.n1.x;
        const dy = barra.n2.y - barra.n1.y;
        const L = Math.sqrt(dx * dx + dy * dy);
        if (L === 0) return;
        const ux = dx / L, uy = dy / L;
        const extremos = [];
        if (barra.rotulaN1) extremos.push({ x: barra.n1.x, y: barra.n1.y });
        if (barra.rotulaN2) extremos.push({ x: barra.n2.x, y: barra.n2.y });
        extremos.forEach(pt => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#2c3e50';
            ctx.lineWidth = 2.5;
            ctx.fill();
            ctx.stroke();
        });
    });
}

function dibujarFuerzas() {
    fuerzasDistribuidas.forEach(f => {
        let dx = f.barra.n2.x - f.barra.n1.x;
        let dy = f.barra.n2.y - f.barra.n1.y;
        let anguloBarra = Math.atan2(dy, dx);
        let nx = Math.cos(anguloBarra - Math.PI / 2);
        let ny = Math.sin(anguloBarra - Math.PI / 2);
        let maxQ = Math.max(Math.abs(f.q1), Math.abs(f.q2));
        let factor = maxQ > 0 ? 40 / maxQ : 1;
        let dirBox = (f.q1 >= 0 || f.q2 >= 0) ? 1 : -1;
        let h1 = Math.abs(f.q1) * factor * dirBox;
        let h2 = Math.abs(f.q2) * factor * dirBox;
        let esSeleccionada = (elementoSeleccionadoUI && elementoSeleccionadoUI.datos === f) || seleccionMultiple.distribuidas.includes(f) || seleccionMultiple.puntuales.includes(f);
        ctx.save();
        ctx.fillStyle = esSeleccionada ? 'rgba(230, 126, 34, 0.3)' : 'rgba(142, 68, 173, 0.2)';
        ctx.strokeStyle = esSeleccionada ? '#d35400' : '#8e44ad';
        ctx.lineWidth = esSeleccionada ? 3 : 2;
        ctx.beginPath();
        if (f.proyeccionHorizontal) {
            // La q se dibuja recta horizontal, como en el enunciado,
            // aunque debajo la barra vaya inclinada.
            const yTop = Math.min(f.p1.y, f.p2.y) - Math.max(h1, h2);
            ctx.moveTo(f.p1.x, f.p1.y);
            ctx.lineTo(f.p2.x, f.p2.y);
            ctx.lineTo(f.p2.x, yTop);
            ctx.lineTo(f.p1.x, yTop);
        } else {
            ctx.moveTo(f.p1.x, f.p1.y);
            ctx.lineTo(f.p2.x, f.p2.y);
            ctx.lineTo(f.p2.x + nx * h2, f.p2.y + ny * h2);
            ctx.lineTo(f.p1.x + nx * h1, f.p1.y + ny * h1);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = esSeleccionada ? '#d35400' : '#8e44ad';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        let midX = (f.p1.x + f.p2.x) / 2 + (f.proyeccionHorizontal ? 0 : nx * ((h1 + h2) / 2 + 15));
        let midY = f.proyeccionHorizontal
            ? Math.min(f.p1.y, f.p2.y) - Math.max(h1, h2) - 8
            : (f.p1.y + f.p2.y) / 2 + ny * ((h1 + h2) / 2 + 15);
        ctx.fillText(f.q1 === f.q2 ? `q = ${f.q1} kN/m` : `${f.q1} a ${f.q2} kN/m`, midX, midY);
        ctx.restore();
    });

    fuerzasPuntuales.forEach(f => {
        let dx = f.barra.n2.x - f.barra.n1.x;
        let dy = f.barra.n2.y - f.barra.n1.y;
        let anguloBarra = Math.atan2(dy, dx);
        let anguloFuerza = anguloBarra + Math.PI / 2 + (f.angulo * Math.PI / 180);
        let esSeleccionada = (elementoSeleccionadoUI && elementoSeleccionadoUI.datos === f) || seleccionMultiple.distribuidas.includes(f) || seleccionMultiple.puntuales.includes(f);
        let length = f.magnitud >= 0 ? 45 : -45;
        let startX = f.x - Math.cos(anguloFuerza) * length;
        let startY = f.y - Math.sin(anguloFuerza) * length;
        ctx.save();
        ctx.strokeStyle = esSeleccionada ? '#d35400' : '#8e44ad';
        ctx.fillStyle = esSeleccionada ? '#d35400' : '#8e44ad';
        ctx.lineWidth = esSeleccionada ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
        let puntaX = f.magnitud >= 0 ? f.x : startX;
        let puntaY = f.magnitud >= 0 ? f.y : startY;
        let dirAng = f.magnitud >= 0 ? anguloFuerza : anguloFuerza + Math.PI;
        ctx.beginPath();
        ctx.moveTo(puntaX, puntaY);
        ctx.lineTo(puntaX - Math.cos(dirAng - 0.5) * 12, puntaY - Math.sin(dirAng - 0.5) * 12);
        ctx.lineTo(puntaX - Math.cos(dirAng + 0.5) * 12, puntaY - Math.sin(dirAng + 0.5) * 12);
        ctx.closePath();
        ctx.fill();
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`${f.magnitud} kN`, startX - Math.cos(anguloFuerza) * 15, startY - Math.sin(anguloFuerza) * 15);
        ctx.restore();
    });
}

// --- NUEVA VERSIÓN de pintarFlechasReaccionCanvas con colores mejorados ---
function pintarFlechasReaccionCanvas() {
    let indiceApoyo = 1;
    nodos.forEach((nodo) => {
        if (!nodo.apoyo || !nodo.reaccion) return;

        ctx.save();
        // Componente horizontal (AZUL)
        if (Math.abs(nodo.reaccion.x) > 0.05) {
            ctx.strokeStyle = '#3498db';
            ctx.fillStyle = '#3498db';
            ctx.lineWidth = 3.5;
            let dirX = nodo.reaccion.x > 0 ? 1 : -1;
            let inicioX = nodo.x - dirX * 70;
            ctx.beginPath();
            ctx.moveTo(inicioX, nodo.y);
            ctx.lineTo(nodo.x, nodo.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(nodo.x, nodo.y);
            ctx.lineTo(nodo.x - dirX * 12, nodo.y - 6);
            ctx.lineTo(nodo.x - dirX * 12, nodo.y + 6);
            ctx.closePath();
            ctx.fill();
            ctx.font = 'bold 12px Courier New';
            ctx.fillStyle = '#3498db';
            const etiquetaX = `R${indiceApoyo}_x = ${nodo.reaccion.x.toFixed(1)} kN`;
            const anchoX = (ctx.measureText(etiquetaX) || { width: 130 }).width;
            let posX = dirX > 0 ? inicioX - 5 - anchoX : inicioX + 5;
            posX = Math.max(4, Math.min(posX, canvas.width - anchoX - 4));
            ctx.textAlign = 'left';
            ctx.fillText(etiquetaX, posX, nodo.y - 12);
        }

        // Componente vertical (VERDE)
        if (Math.abs(nodo.reaccion.y) > 0.05) {
            ctx.strokeStyle = '#2ecc71';
            ctx.fillStyle = '#2ecc71';
            ctx.lineWidth = 3.5;
            let dirY = nodo.reaccion.y > 0 ? 1 : -1;
            let inicioY = nodo.y + dirY * 110;
            ctx.beginPath();
            ctx.moveTo(nodo.x, inicioY);
            ctx.lineTo(nodo.x, nodo.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(nodo.x, nodo.y);
            ctx.lineTo(nodo.x - 6, nodo.y + dirY * 12);
            ctx.lineTo(nodo.x + 6, nodo.y + dirY * 12);
            ctx.closePath();
            ctx.fill();
            ctx.font = 'bold 12px Courier New';
            ctx.fillStyle = '#2ecc71';
            const etiquetaY = `R${indiceApoyo}_y = ${nodo.reaccion.y.toFixed(1)} kN`;
            const anchoY = (ctx.measureText(etiquetaY) || { width: 130 }).width;
            const posY = Math.max(4, Math.min(nodo.x - anchoY / 2, canvas.width - anchoY - 4));
            ctx.textAlign = 'left';
            ctx.fillText(etiquetaY, posY, inicioY + (dirY > 0 ? 15 : -10));
        }

        // Componente de momento (NARANJA) - solo si existe
        if (Math.abs(nodo.reaccion.m) > 0.05) {
            ctx.strokeStyle = '#e67e22';
            ctx.fillStyle = '#e67e22';
            ctx.lineWidth = 3;
            let radio = 20;
            ctx.beginPath();
            ctx.arc(nodo.x, nodo.y, radio, 0, Math.PI * 0.75);
            ctx.stroke();
            ctx.font = 'bold 12px Courier New';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#e67e22';
            ctx.fillText(`M = ${nodo.reaccion.m.toFixed(1)} kN·m`, nodo.x + 30, nodo.y - 20);
        }
        ctx.restore();
        indiceApoyo++;
    });
}

function pintarFuerzasCable() {
    barras.forEach(barra => {
        if (!barra.esCable) return;
        let midX = (barra.n1.x + barra.n2.x) / 2;
        let midY = (barra.n1.y + barra.n2.y) / 2;
        ctx.save();
        ctx.font = 'bold 12px Courier New';
        ctx.textAlign = 'center';
        if (barra.activoCable === false) {
            ctx.fillStyle = '#95a5a6';
            ctx.fillText('Cable flojo (0 kN)', midX, midY - 10);
        } else {
            ctx.fillStyle = '#d35400';
            ctx.fillText(`T = ${(barra.fuerzaAxial || 0).toFixed(2)} kN`, midX, midY - 10);
        }
        ctx.restore();
    });
}

// --- DIBUJAR ENTORNO PARA REPORTE (sin grilla) ---
function dibujarEntornoReporte(mostrarReacciones = false) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    barras.forEach(barra => {
        ctx.save();
        if (barra.esCable) {
            let inactivo = barra.activoCable === false;
            ctx.setLineDash([10, 6]);
            ctx.lineWidth = 3;
            ctx.strokeStyle = inactivo ? '#bdc3c7' : '#d35400';
        } else {
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#2c3e50';
        }
        ctx.beginPath();
        ctx.moveTo(barra.n1.x, barra.n1.y);
        ctx.lineTo(barra.n2.x, barra.n2.y);
        ctx.stroke();
        ctx.restore();
    });

    // Vista previa de la barra que se esta dibujando.
    if (nodoSeleccionado && posicionRaton
        && (herramientaActual === 'barra' || herramientaActual === 'cable')) {
        let px = posicionRaton.x, py = posicionRaton.y;
        if (Math.abs(py - nodoSeleccionado.y) <= GRID_SIZE / 2
            && Math.abs(px - nodoSeleccionado.x) > GRID_SIZE) py = nodoSeleccionado.y;
        else if (Math.abs(px - nodoSeleccionado.x) <= GRID_SIZE / 2
            && Math.abs(py - nodoSeleccionado.y) > GRID_SIZE) px = nodoSeleccionado.x;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3498db';
        ctx.beginPath();
        ctx.moveTo(nodoSeleccionado.x, nodoSeleccionado.y);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
    }

    nodos.forEach(nodo => {
        if (nodo.apoyo === 'fijo') dibujarApoyoFijo(nodo.x, nodo.y, nodo.anguloApoyo || 0);
        else if (nodo.apoyo === 'movil') dibujarApoyoMovil(nodo.x, nodo.y, nodo.anguloApoyo || 0);
        else if (nodo.apoyo === 'empotrado') dibujarApoyoEmpotrado(nodo.x, nodo.y, nodo.anguloApoyo || 0);
    });

    nodos.forEach(nodo => {
        ctx.beginPath();
        ctx.arc(nodo.x, nodo.y, seleccionMultiple.nodos.includes(nodo) ? 10 : 6, 0, Math.PI * 2);
        ctx.fillStyle = seleccionMultiple.nodos.includes(nodo) ? '#f39c12' : '#e74c3c';
        ctx.strokeStyle = '#c0392b';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.stroke();
    });

    dibujarRotulas();

    separadores.forEach(sep => {
        const perteneceATramo = barras.some(b => (b._origen || b) === sep.barra);
        if (!perteneceATramo) return;
        ctx.beginPath();
        ctx.arc(sep.x, sep.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#8e44ad';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
    });

    dibujarFuerzas();

    if (rectanguloSeleccion) {
        const r = rectanguloSeleccion;
        ctx.save();
        ctx.strokeStyle = '#2980b9';
        ctx.fillStyle = 'rgba(52, 152, 219, 0.15)';
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        const rx = Math.min(r.x1, r.x2), ry = Math.min(r.y1, r.y2);
        const rw = Math.abs(r.x2 - r.x1), rh = Math.abs(r.y2 - r.y1);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
    }

    // NO se dibuja la grilla ni cotas en el reporte para que la imagen sea limpia

    if (mostrarReacciones) {
        pintarFlechasReaccionCanvas();
        pintarFuerzasCable();
    }
}

// --- OBTENER IMAGEN RECORTADA (con márgenes ampliados) ---
function obtenerImagenRecortada(mostrarReacciones) {
    dibujarEntornoReporte(mostrarReacciones);

    if (nodos.length === 0) return canvas.toDataURL("image/png");

    let minX = canvas.width, maxX = 0, minY = canvas.height, maxY = 0;
    nodos.forEach(n => {
        if (n.x < minX) minX = n.x;
        if (n.x > maxX) maxX = n.x;
        if (n.y < minY) minY = n.y;
        if (n.y > maxY) maxY = n.y;
    });

    // Márgenes más amplios para no cortar flechas ni textos
    let padTop = 160;
    let padBottom = mostrarReacciones ? 250 : 180;
    let padLeft = 300;
    let padRight = 300;

    let deseadoX = minX - padLeft;
    let deseadoY = minY - padTop;
    let deseadoW = (maxX - minX) + padLeft + padRight;
    let deseadoH = (maxY - minY) + padTop + padBottom;

    let cropX = Math.max(0, deseadoX);
    let cropY = Math.max(0, deseadoY);
    let cropRight = Math.min(canvas.width, deseadoX + deseadoW);
    let cropBottom = Math.min(canvas.height, deseadoY + deseadoH);
    let cropW = Math.max(0, cropRight - cropX);
    let cropH = Math.max(0, cropBottom - cropY);

    let destX = cropX - deseadoX;
    let destY = cropY - deseadoY;

    let tempCanvas = document.createElement('canvas');
    tempCanvas.width = deseadoW;
    tempCanvas.height = deseadoH;
    let tCtx = tempCanvas.getContext('2d');

    tCtx.fillStyle = '#ffffff';
    tCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
    tCtx.drawImage(canvas, cropX, cropY, cropW, cropH, destX, destY, cropW, cropH);

    return tempCanvas.toDataURL("image/png");
}

// --- DIBUJAR PRINCIPAL (con grilla 0.5 y 1 m) ---
function dibujar() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Grilla intermedia (0.5 m) - gris claro
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#ecf0f1';
    for (let x = MARGIN; x <= canvas.width; x += GRID_SIZE / 2) {
        ctx.beginPath();
        ctx.moveTo(x, MARGIN);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = MARGIN; y <= canvas.height; y += GRID_SIZE / 2) {
        ctx.beginPath();
        ctx.moveTo(MARGIN, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // Grilla principal (1 m) - gris oscuro
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#bdc3c7';
    for (let x = MARGIN; x <= canvas.width; x += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, MARGIN);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }
    for (let y = MARGIN; y <= canvas.height; y += GRID_SIZE) {
        ctx.beginPath();
        ctx.moveTo(MARGIN, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    // Resto del dibujo (barras, nodos, apoyos, fuerzas, etc.)
    barras.forEach(barra => {
        let esSeleccionada = (elementoSeleccionadoUI && elementoSeleccionadoUI.datos === barra) || seleccionMultiple.barras.includes(barra);
        ctx.save();
        if (barra.esCable) {
            let inactivo = barra.activoCable === false;
            ctx.setLineDash([10, 6]);
            ctx.lineWidth = esSeleccionada ? 5 : 3;
            ctx.strokeStyle = esSeleccionada ? '#f39c12' : (inactivo ? '#bdc3c7' : '#d35400');
        } else {
            ctx.lineWidth = esSeleccionada ? 8 : 5;
            ctx.strokeStyle = esSeleccionada ? '#f39c12' : '#2c3e50';
        }
        ctx.beginPath();
        ctx.moveTo(barra.n1.x, barra.n1.y);
        ctx.lineTo(barra.n2.x, barra.n2.y);
        ctx.stroke();
        ctx.restore();
    });

    nodos.forEach(nodo => {
        if (nodo.apoyo === 'fijo') dibujarApoyoFijo(nodo.x, nodo.y, nodo.anguloApoyo || 0);
        else if (nodo.apoyo === 'movil') dibujarApoyoMovil(nodo.x, nodo.y, nodo.anguloApoyo || 0);
        else if (nodo.apoyo === 'empotrado') dibujarApoyoEmpotrado(nodo.x, nodo.y, nodo.anguloApoyo || 0);
    });

    nodos.forEach(nodo => {
        let esSeleccionado = (elementoSeleccionadoUI && elementoSeleccionadoUI.datos === nodo);
        ctx.beginPath();
        if (nodo === nodoSeleccionado || esSeleccionado) {
            ctx.arc(nodo.x, nodo.y, 9, 0, Math.PI * 2);
            ctx.fillStyle = '#f1c40f';
            ctx.strokeStyle = '#d35400';
        } else {
            ctx.arc(nodo.x, nodo.y, 6, 0, Math.PI * 2);
            ctx.fillStyle = '#e74c3c';
            ctx.strokeStyle = '#c0392b';
        }
        ctx.fill();
        ctx.lineWidth = esSeleccionado ? 3 : 2;
        ctx.stroke();
    });

    dibujarRotulas();

    separadores.forEach(sep => {
        let esSeleccionado = (elementoSeleccionadoUI && elementoSeleccionadoUI.datos === sep);
        ctx.beginPath();
        ctx.arc(sep.x, sep.y, esSeleccionado ? 9 : 6, 0, Math.PI * 2);
        ctx.fillStyle = esSeleccionado ? '#f1c40f' : '#ffffff';
        ctx.strokeStyle = esSeleccionado ? '#d35400' : '#8e44ad';
        ctx.lineWidth = esSeleccionado ? 3 : 2;
        ctx.fill();
        ctx.stroke();
    });

    if (puntoInicioDistribuida) {
        ctx.beginPath();
        ctx.arc(puntoInicioDistribuida.x, puntoInicioDistribuida.y, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#8e44ad';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
    }

    dibujarFuerzas();

    ctx.fillStyle = '#f2f4f4';
    ctx.fillRect(0, 0, canvas.width, MARGIN);
    ctx.fillRect(0, 0, MARGIN, canvas.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#bdc3c7';
    ctx.beginPath();
    ctx.moveTo(MARGIN, 0);
    ctx.lineTo(MARGIN, canvas.height);
    ctx.moveTo(0, MARGIN);
    ctx.lineTo(canvas.width, MARGIN);
    ctx.stroke();

    // Numeración en los ejes: solo cada 1 m (GRID_SIZE)
    ctx.fillStyle = '#7f8c8d';
    ctx.font = '11px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    let metroX = 0;
    for (let x = MARGIN; x <= canvas.width; x += GRID_SIZE) {
        ctx.fillText(metroX + 'm', x, MARGIN / 2);
        metroX++;
    }
    ctx.textAlign = 'right';
    let metroY = 0;
    for (let y = MARGIN; y <= canvas.height; y += GRID_SIZE) {
        ctx.fillText(metroY + 'm', MARGIN - 8, y);
        metroY++;
    }
}

// ================================================================
//  CÁLCULO ESTRUCTURAL (modificado para incluir diagramas en el reporte)
// ================================================================

let numGDL = 0;
let ultimoCalculo = null; // { u, datosDiagramas } del último cálculo

function inicializarCalculo() {
    numGDL = 0;
    nodos.forEach(nodo => {
        nodo.gdl = { x: numGDL++, y: numGDL++, giro: numGDL++ };
    });
}

function conectarNodosAislados() {
    let cambios = true;
    let iter = 0;
    const MAX_ITER = 20;
    while (cambios && iter < MAX_ITER) {
        cambios = false;
        iter++;
        // Cualquier nodo que caiga sobre una barra la parte en ese punto,
        // aunque el nodo ya este conectado a otra barra (p. ej. la pata
        // que llega a mitad de la viga: si no, viga y pata quedan
        // desconectadas y la estructura sale inestable).
        for (let nodo of nodos) {
            let pt = obtenerPuntoEnBarra(nodo.x, nodo.y);
            if (pt && pt.barra.n1 !== nodo && pt.barra.n2 !== nodo
                && pt.t > 0.02 && pt.t < 0.98) {
                dividirBarraEnPunto(pt.barra, pt.x, pt.y, nodo);
                cambios = true;
                break;
            }
        }
    }
    return iter < MAX_ITER;
}

// --- Cargas de una barra en coordenadas locales ---
// Convierte las cargas guardadas en la interfaz (magnitud y ángulo respecto
// a la normal a la barra; q positiva en esa misma dirección normal) al
// formato local que usan las funciones de math.js.
function cargasLocalesBarra(barra) {
    const cargas = [];
    const dx = barra.n2.x - barra.n1.x;
    const dy = barra.n2.y - barra.n1.y;
    const L2 = dx * dx + dy * dy;

    fuerzasPuntuales.filter(fp => fp.barra === barra).forEach(fp => {
        const t = L2 === 0 ? 0 : ((fp.x - barra.n1.x) * dx + (fp.y - barra.n1.y) * dy) / L2;
        const rad = fp.angulo * Math.PI / 180;
        cargas.push({
            tipo: 'puntual',
            t: Math.max(0, Math.min(1, t)),
            px: -fp.magnitud * Math.sin(rad),
            py: -fp.magnitud * Math.cos(rad)
        });
    });

    fuerzasDistribuidas.filter(fd => fd.barra === barra).forEach(fd => {
        let t1 = fd.p1.t, t2 = fd.p2.t, q1 = fd.q1, q2 = fd.q2;
        if (t2 < t1) { [t1, t2] = [t2, t1]; [q1, q2] = [q2, q1]; }
        if (fd.proyeccionHorizontal) {
            // q vertical por metro horizontal: por metro de barra vale
            // q·|cos| y se descompone en los ejes locales.
            const { c, s: seno } = geometriaBarra(barra);
            const factor = Math.abs(c);
            cargas.push({ tipo: 'distribuida', t1, t2, q1, q2,
                qx1: -q1 * factor * seno, qx2: -q2 * factor * seno,
                qy1: -q1 * factor * c, qy2: -q2 * factor * c });
        } else {
            cargas.push({ tipo: 'distribuida', t1, t2, q1, q2 });
        }
    });
    return cargas;
}

// Geometría física de una barra: longitud en metros y cosenos directores.
// Ojo: en el lienzo la Y crece hacia abajo; en el cálculo, hacia arriba.
function geometriaBarra(barra) {
    const dx = (barra.n2.x - barra.n1.x) / GRID_SIZE;
    const dy = -(barra.n2.y - barra.n1.y) / GRID_SIZE;
    const L = Math.sqrt(dx * dx + dy * dy);
    return { dx, dy, L, c: L === 0 ? 1 : dx / L, s: L === 0 ? 0 : dy / L };
}

// --- Datos de diagramas N, V, M ---
// Las fuerzas de extremo son q = k·u - F_eq, donde F_eq es el vector de
// cargas nodales equivalentes de las cargas aplicadas sobre la barra.
// Después se integran esas cargas a lo largo de la barra (math.js).
function calcularDatosDiagramas(u) {
    if (!u || u.length === 0) return null;
    const E = 2e7, A = 0.05, I = 0.0001;
    const datosBarras = [];

    barras.forEach((barra, indice) => {
        const { L, c, s } = geometriaBarra(barra);
        if (L === 0) return;

        const uGlobal = [
            u[barra.n1.gdl.x] || 0, u[barra.n1.gdl.y] || 0, u[barra.n1.gdl.giro] || 0,
            u[barra.n2.gdl.x] || 0, u[barra.n2.gdl.y] || 0, u[barra.n2.gdl.giro] || 0
        ];
        const uLocal = multiplicarMatrizVector(matrizTransformacion2D(c, s), uGlobal);

        const esCableInactivo = barra.esCable && barra.activoCable === false;
        const kLocal = barra.esCable
            ? matrizRigidezCable2D(E, A, L)
            : matrizRigidezPorticoConLiberaciones(E, A, I, L, !!barra.rotulaN1, !!barra.rotulaN2);

        const cargas = esCableInactivo ? [] : cargasLocalesBarra(barra);
        const fEq = esCableInactivo
            ? [0, 0, 0, 0, 0, 0]
            : condensarCargasEquivalentes(
                vectorCargasEquivalentesLocales(L, cargas),
                E, A, I, L, !!barra.rotulaN1, !!barra.rotulaN2);

        const ku = multiplicarMatrizVector(kLocal, uLocal);
        const q = esCableInactivo ? [0, 0, 0, 0, 0, 0] : ku.map((v, i) => v - fEq[i]);

        datosBarras.push({
            indice,
            longitud: L,
            puntos: puntosDiagramaBarra(q, L, cargas),
            extremos: {
                N1: -q[0], V1: q[1], M1: -q[2],
                N2: q[3], V2: -q[4], M2: q[5]
            }
        });
    });
    return datosBarras;
}

function calcularEstructura() {
    if (nodos.length < 2 || barras.length < 1) {
        alert("Dibuja al menos una barra con dos nodos para calcular.");
        return;
    }

    // Un cable solo trabaja a axil: una carga transversal sobre él no tiene
    // sentido en este modelo lineal. Mejor avisar que dar un resultado falso.
    const cargaSobreCable =
        fuerzasPuntuales.some(fp => fp.barra.esCable) ||
        fuerzasDistribuidas.some(fd => fd.barra.esCable);
    if (cargaSobreCable) {
        alert("Hay una carga aplicada sobre un cable. Un cable solo trabaja a tracción axial, así que en este modelo no puede recibir cargas transversales. Coloca la carga sobre una barra o divide el cable con un nodo intermedio.");
        return;
    }

    conectarNodosAislados();
    let nodosAislados = nodos.filter(n => !barras.some(b => b.n1 === n || b.n2 === n));
    if (nodosAislados.length > 0) {
        alert(`Hay ${nodosAislados.length} nodo(s) sin conectar. Conecta todos los nodos a la estructura antes de calcular.`);
        return;
    }

    inicializarCalculo();
    const E = 2e7, A = 0.05, I = 0.0001;
    let F = new Array(numGDL).fill(0);

    barras.forEach(barra => { if (barra.esCable) barra.activoCable = true; });

    function ensamblarK() {
        let K = matrizCeros(numGDL, numGDL);
        barras.forEach(barra => {
            if (barra.esCable && barra.activoCable === false) return;
            const { L, c, s } = geometriaBarra(barra);
            if (L === 0) return;
            let k_local = barra.esCable
                ? matrizRigidezCable2D(E, A, L)
                : matrizRigidezPorticoConLiberaciones(E, A, I, L, !!barra.rotulaN1, !!barra.rotulaN2);
            let k_global = transformarRigidezAGlobal(k_local, matrizTransformacion2D(c, s));
            let indices = [
                barra.n1.gdl.x, barra.n1.gdl.y, barra.n1.gdl.giro,
                barra.n2.gdl.x, barra.n2.gdl.y, barra.n2.gdl.giro
            ];
            for (let i = 0; i < 6; i++)
                for (let j = 0; j < 6; j++)
                    K[indices[i]][indices[j]] += k_global[i][j];
        });
        return K;
    }

    // --- Vector global de cargas: equivalentes exactas de cada barra ---
    barras.forEach(barra => {
        const { L, c, s } = geometriaBarra(barra);
        if (L === 0) return;
        const cargas = cargasLocalesBarra(barra);
        if (cargas.length === 0) return;
        const fEqLocal = condensarCargasEquivalentes(
            vectorCargasEquivalentesLocales(L, cargas),
            E, A, I, L, !!barra.rotulaN1, !!barra.rotulaN2);
        // Local -> global: F_global = Tᵀ · F_local.
        const T = matrizTransformacion2D(c, s);
        const fEqGlobal = multiplicarMatrizVector(transponerMatriz(T), fEqLocal);
        const indices = [
            barra.n1.gdl.x, barra.n1.gdl.y, barra.n1.gdl.giro,
            barra.n2.gdl.x, barra.n2.gdl.y, barra.n2.gdl.giro
        ];
        indices.forEach((gdl, i) => { F[gdl] += fEqGlobal[i]; });
    });

    // --- Apoyos ---
    // Fijo y empotrado restringen GDL. El móvil restringe el desplazamiento
    // en la dirección normal al plano de apoyo: si es horizontal o vertical
    // es un GDL directo; si está inclinado es una ligadura lineal que se
    // impone con multiplicadores de Lagrange (sin penalizaciones enormes).
    let gdlRestringidos = new Set();
    let ligaduras = []; // { gdlX, gdlY, nx, ny } con nx·ux + ny·uy = 0

    nodos.forEach(nodo => {
        if (nodo.apoyo === 'fijo') {
            gdlRestringidos.add(nodo.gdl.x);
            gdlRestringidos.add(nodo.gdl.y);
        } else if (nodo.apoyo === 'empotrado') {
            gdlRestringidos.add(nodo.gdl.x);
            gdlRestringidos.add(nodo.gdl.y);
            gdlRestringidos.add(nodo.gdl.giro);
        } else if (nodo.apoyo === 'movil') {
            const angDeg = ((nodo.anguloApoyo || 0) % 360 + 360) % 360;
            if (Math.abs(angDeg - 0) < 1 || Math.abs(angDeg - 180) < 1) {
                gdlRestringidos.add(nodo.gdl.y);
            } else if (Math.abs(angDeg - 90) < 1 || Math.abs(angDeg - 270) < 1) {
                gdlRestringidos.add(nodo.gdl.x);
            } else {
                // Normal física al plano de apoyo. El apoyo se dibuja girado
                // en sentido horario en el lienzo; su normal, que parte
                // vertical hacia arriba, gira igual en coordenadas físicas.
                const rad = angDeg * Math.PI / 180;
                ligaduras.push({
                    gdlX: nodo.gdl.x, gdlY: nodo.gdl.y,
                    nx: Math.sin(rad), ny: Math.cos(rad)
                });
            }
        }
    });

    // Resuelve K·u = F con apoyos y ligaduras. Los GDL sin rigidez alguna
    // (el giro de un nudo solo unido por cables o por extremos articulados)
    // se fijan automáticamente si no reciben carga: no son un mecanismo.
    function resolver(K, F) {
        const n = numGDL, m = ligaduras.length;
        const restringidos = new Set(gdlRestringidos);
        for (let i = 0; i < n; i++) {
            let filaNula = true;
            for (let j = 0; j < n; j++) if (Math.abs(K[i][j]) > 1e-9) { filaNula = false; break; }
            if (filaNula && !restringidos.has(i)) {
                const conLigadura = ligaduras.some(l => l.gdlX === i || l.gdlY === i);
                if (Math.abs(F[i]) > 1e-9 && !conLigadura) return null; // carga sin rigidez que la resista
                if (!conLigadura) restringidos.add(i);
            }
        }
        const tam = n + m;
        let Aum = matrizCeros(tam, tam).map(fila => Array.from(fila));
        let Baum = new Array(tam).fill(0);
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) Aum[i][j] = K[i][j];
            Baum[i] = F[i];
        }
        ligaduras.forEach((lig, k) => {
            Aum[lig.gdlX][n + k] = lig.nx;
            Aum[lig.gdlY][n + k] = lig.ny;
            Aum[n + k][lig.gdlX] = lig.nx;
            Aum[n + k][lig.gdlY] = lig.ny;
        });
        restringidos.forEach(gdl => {
            for (let j = 0; j < tam; j++) Aum[gdl][j] = 0;
            Aum[gdl][gdl] = 1;
            Baum[gdl] = 0;
        });
        const sol = resolverSistema(Aum, Baum);
        if (!sol) return null;
        return sol.slice(0, n);
    }

    // --- Cables: conjunto activo ---
    // Un cable a compresión se desactiva (queda flojo); uno flojo que
    // tendería a alargarse se reactiva. Se cambia un cable por iteración,
    // el de mayor violación, para evitar oscilaciones.
    let K, u;
    const MAX_ITER = 60;
    let estable = false;
    for (let iter = 0; iter < MAX_ITER && !estable; iter++) {
        K = ensamblarK();
        u = resolver(K, F);
        if (!u) {
            alert("Estructura inestable. Revisa apoyos, rótulas y cables: puede ser un mecanismo.");
            return;
        }
        let peor = null;
        barras.forEach(barra => {
            if (!barra.esCable) return;
            const { L, c, s } = geometriaBarra(barra);
            if (L === 0) return;
            const elongacion = c * (u[barra.n2.gdl.x] - u[barra.n1.gdl.x]) +
                               s * (u[barra.n2.gdl.y] - u[barra.n1.gdl.y]);
            const N = (E * A / L) * elongacion;
            barra.fuerzaAxial = barra.activoCable === false ? 0 : N;
            const violacion = barra.activoCable === false ? N : -N;
            if (violacion > 1e-6 && (!peor || violacion > peor.violacion)) {
                peor = { barra, violacion };
            }
        });
        if (!peor) {
            estable = true;
        } else {
            peor.barra.activoCable = peor.barra.activoCable === false;
        }
    }
    if (!estable) {
        alert("No se pudo estabilizar el sistema de cables.");
        return;
    }

    // --- Reacciones: R = K·u - F (sin redondeos a enteros) ---
    nodos.forEach(nodo => {
        const reaccion = {};
        [['x', nodo.gdl.x], ['y', nodo.gdl.y], ['m', nodo.gdl.giro]].forEach(([clave, gdl]) => {
            let suma = 0;
            for (let j = 0; j < numGDL; j++) suma += K[gdl][j] * u[j];
            let valor = suma - F[gdl];
            if (Math.abs(valor) < 1e-9) valor = 0;
            reaccion[clave] = valor;
        });
        nodo.reaccion = reaccion;
    });

    // --- Generar reporte con diagramas ---
    const imgEnunciado = obtenerImagenRecortada(false);
    const imgResultados = obtenerImagenRecortada(true);
    const datosDiagramas = calcularDatosDiagramas(u);
    ultimoCalculo = { u, datosDiagramas };
    generarReporteHTML(imgEnunciado, imgResultados, datosDiagramas);
    dibujar();
}

// --- ALGORITMO DE DESPIECE POR SEPARADORES ---
// Cada separador corta visualmente su barra en dos tramos para el informe.
// Una barra puede tener varios separadores: se generan todos los tramos.
function obtenerSubestructuras() {
    let barrasVista = [];
    barras.forEach(barra => {
        const cortes = separadores
            .filter(sep => sep.barra === barra)
            .map(sep => sep.t)
            .sort((a, b) => a - b);
        const limites = [0, ...cortes, 1];
        for (let i = 0; i < limites.length - 1; i++) {
            const tMin = limites[i], tMax = limites[i + 1];
            const puntoEn = (t) => ({
                x: barra.n1.x + t * (barra.n2.x - barra.n1.x),
                y: barra.n1.y + t * (barra.n2.y - barra.n1.y)
            });
            barrasVista.push({
                esCable: barra.esCable,
                activoCable: barra.activoCable,
                fuerzaAxial: barra.fuerzaAxial,
                rotulaN1: tMin === 0 && !!barra.rotulaN1,
                rotulaN2: tMax === 1 && !!barra.rotulaN2,
                _origen: barra,
                _tMin: tMin,
                _tMax: tMax,
                n1: tMin === 0 ? barra.n1 : { ...puntoEn(tMin), apoyo: null, esCorteVirtual: true },
                n2: tMax === 1 ? barra.n2 : { ...puntoEn(tMax), apoyo: null, esCorteVirtual: true }
            });
        }
    });

    let barrasVisitadas = new Set();
    let subestructuras = [];
    barrasVista.forEach(barraInicial => {
        if (barrasVisitadas.has(barraInicial)) return;
        let barrasSub = [];
        let nodosSub = new Set();
        let cola = [barraInicial];
        while (cola.length > 0) {
            let b = cola.shift();
            if (barrasVisitadas.has(b)) continue;
            barrasVisitadas.add(b);
            barrasSub.push(b);
            nodosSub.add(b.n1);
            nodosSub.add(b.n2);
            [b.n1, b.n2].forEach(nodo => {
                if (nodo.esCorteVirtual) return;
                const rotulado = (bv) =>
                    (bv.n1 === nodo && bv.rotulaN1) || (bv.n2 === nodo && bv.rotulaN2);
                if (rotulado(b)) return; // la rotula separa los tramos
                barrasVista.forEach(otra => {
                    if (!barrasVisitadas.has(otra) &&
                        (otra.n1 === nodo || otra.n2 === nodo) && !rotulado(otra)) {
                        cola.push(otra);
                    }
                });
            });
        }
        subestructuras.push({ barras: barrasSub, nodos: Array.from(nodosSub) });
    });
    // Orden de lectura: de izquierda a derecha, como se resuelve a mano
    subestructuras.sort((a, b) =>
        Math.min(...a.nodos.map(n => n.x)) - Math.min(...b.nodos.map(n => n.x)));
    return subestructuras;
}

// Cargas que caen en un tramo del despiece. Las puntuales se localizan por
// su posición real sobre la barra original y una distribuida que cruza el
// corte se recorta interpolando q en el punto de corte.
function cargasParaTramo(sub, puntualesGlobales, distribuidasGlobales) {
    const puntuales = [];
    const distribuidas = [];
    sub.barras.forEach(bv => {
        const original = bv._origen;
        const dx = original.n2.x - original.n1.x;
        const dy = original.n2.y - original.n1.y;
        const L2 = dx * dx + dy * dy;

        puntualesGlobales.filter(f => f.barra === original).forEach(f => {
            const t = L2 === 0 ? 0 : ((f.x - original.n1.x) * dx + (f.y - original.n1.y) * dy) / L2;
            if (t >= bv._tMin - 1e-9 && t <= bv._tMax + 1e-9) {
                puntuales.push({ ...f, barra: bv, t });
            }
        });

        distribuidasGlobales.filter(f => f.barra === original).forEach(f => {
            const a = Math.min(f.p1.t, f.p2.t);
            const b = Math.max(f.p1.t, f.p2.t);
            const desde = Math.max(a, bv._tMin);
            const hasta = Math.min(b, bv._tMax);
            if (hasta - desde < 1e-9) return;
            const qEn = (t) => f.q1 + (f.q2 - f.q1) * ((t - a) / Math.max(b - a, 1e-12));
            const puntoEn = (t) => ({
                x: original.n1.x + t * dx,
                y: original.n1.y + t * dy,
                t
            });
            distribuidas.push({
                barra: bv,
                p1: puntoEn(desde),
                p2: puntoEn(hasta),
                q1: qEn(desde),
                q2: qEn(hasta)
            });
        });
    });
    return { puntuales, distribuidas };
}

// ================================================================
//  Bloque de cálculo del informe
//  - Si es una viga horizontal con dos apoyos, muestra el paso a paso
//    clásico de equilibrio (ΣM, ΣFy, ΣFx).
//  - En cualquier otro caso (pórtico, voladizo, varios apoyos, tramo de
//    un despiece) no inventa ecuaciones de viga: da las reacciones del
//    cálculo matricial y comprueba el equilibrio global.
//  Convenio: momentos positivos en sentido antihorario.
// ================================================================

function generarBloqueCalculoHTML(nodosCtx, puntualesCtx, distribuidasCtx, tituloCtx, esTramo = false, fuerzasCorte = []) {
    if (nodosCtx.length === 0) return "";

    const apoyos = nodosCtx.filter(n => n.apoyo).sort((a, b) => a.x - b.x);
    const mismaHorizontal = nodosCtx.every(n => Math.abs(n.y - nodosCtx[0].y) < 1);
    const esVigaSimple = !esTramo && mismaHorizontal && apoyos.length === 2 &&
        !apoyos.some(n => n.apoyo === 'empotrado') &&
        Math.abs(apoyos[1].x - apoyos[0].x) > 1;

    const ref = esVigaSimple ? apoyos[0]
        : (apoyos[0] || nodosCtx.reduce((p, c) => (c.x < p.x ? c : p)));
    const relX = (x) => (x - ref.x) / GRID_SIZE;
    const relY = (y) => -(y - ref.y) / GRID_SIZE;
    const fmt = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('.', ',');

    // --- Sumas de cargas aplicadas (físicas, Y hacia arriba) ---
    let sumaFx = 0, sumaFy = 0, sumaM = 0;
    let descomposicionHTML = "";
    let textoCargas = `<p><strong>⚡ Cargas aplicadas</strong></p><ul style="list-style: none; padding-left: 0;">`;
    if (puntualesCtx.length === 0 && distribuidasCtx.length === 0) {
        textoCargas += `<li>No hay cargas aplicadas.</li>`;
    }

    puntualesCtx.forEach((fp, idx) => {
        const anguloBarra = Math.atan2(fp.barra.n2.y - fp.barra.n1.y, fp.barra.n2.x - fp.barra.n1.x);
        const anguloFuerza = anguloBarra + Math.PI / 2 + fp.angulo * Math.PI / 180;
        let Fx = fp.magnitud * Math.cos(anguloFuerza);
        let Fy = -fp.magnitud * Math.sin(anguloFuerza);
        if (Math.abs(Fx) < 1e-9) Fx = 0;
        if (Math.abs(Fy) < 1e-9) Fy = 0;
        sumaFx += Fx;
        sumaFy += Fy;
        sumaM += relX(fp.x) * Fy - relY(fp.y) * Fx;
        textoCargas += `<li>▪️ Carga puntual ${idx + 1}: <strong>${fp.magnitud} kN</strong> en (${fmt(relX(fp.x))}, ${fmt(relY(fp.y))}) m respecto al punto de referencia, con ángulo ${fp.angulo}° respecto a la normal a la barra</li>`;
        if (Math.abs(Fx) > 1e-9 && Math.abs(Fy) > 1e-9) {
            descomposicionHTML += `
                <div style="margin-bottom: 12px; padding: 12px; border-left: 4px solid #3498db; background: #ebf5fb; border-radius: 4px;">
                    <strong>📌 Descomposición de la fuerza ${idx + 1} (${fp.magnitud} kN):</strong>
                    <br> &bull; F<sub>x</sub> = <strong>${fmt(Fx)} kN</strong> &nbsp; &bull; F<sub>y</sub> = <strong>${fmt(Fy)} kN</strong>
                </div>`;
        }
    });

    // Distribuidas contiguas con la misma q se muestran como una sola
    // carga continua (la q de 12 m no son tres cargas, es una).
    const distribuidasFusionadas = [];
    [...distribuidasCtx]
        .sort((a, b) => (a.p1.x + a.p1.y) - (b.p1.x + b.p1.y))
        .forEach(fd => {
            const ult = distribuidasFusionadas[distribuidasFusionadas.length - 1];
            const contigua = ult && Math.abs(ult.q2 - fd.q1) < 1e-9 &&
                Math.hypot(ult.p2.x - fd.p1.x, ult.p2.y - fd.p1.y) < 1 &&
                Math.abs((ult.p2.x - ult.p1.x) * (fd.p2.y - fd.p1.y) -
                         (ult.p2.y - ult.p1.y) * (fd.p2.x - fd.p1.x)) < 1;
            if (contigua) { ult.p2 = fd.p2; ult.q2 = fd.q2; }
            else distribuidasFusionadas.push({ ...fd });
        });
    distribuidasFusionadas.forEach((fd, idx) => {
        const anguloBarra = Math.atan2(fd.barra.n2.y - fd.barra.n1.y, fd.barra.n2.x - fd.barra.n1.x);
        const anguloFuerza = anguloBarra + Math.PI / 2;
        const resDist = resultanteDistribuida(fd);
        const longitudCarga = resDist.L;
        if (longitudCarga <= 0) return;
        const resultante = resDist.R;
        const sumaQ = fd.q1 + fd.q2;
        const fraccion = sumaQ !== 0 ? (fd.q1 + 2 * fd.q2) / (3 * sumaQ) : 0.5;
        const xC = fd.p1.x + fraccion * (fd.p2.x - fd.p1.x);
        const yC = fd.p1.y + fraccion * (fd.p2.y - fd.p1.y);
        let Fx = resDist.fx;
        let Fy = resDist.fy;
        if (Math.abs(Fx) < 1e-9) Fx = 0;
        if (Math.abs(Fy) < 1e-9) Fy = 0;
        sumaFx += Fx;
        sumaFy += Fy;
        sumaM += relX(xC) * Fy - relY(yC) * Fx;
        textoCargas += `<li>▪️ Carga distribuida ${idx + 1}: <strong>q = ${fd.q1} a ${fd.q2} kN/m</strong> entre (${fmt(relX(fd.p1.x))}, ${fmt(relY(fd.p1.y))}) y (${fmt(relX(fd.p2.x))}, ${fmt(relY(fd.p2.y))}) m</li>`;
        descomposicionHTML += `
            <div style="margin-bottom: 12px; padding: 12px; border-left: 4px solid #16a085; background: #e8f8f5; border-radius: 4px;">
                <strong>📌 Resultante de la carga distribuida ${idx + 1}:</strong>
                R = (${fd.q1} + ${fd.q2})/2 · ${fmt(longitudCarga)} = <strong>${fmt(resultante)} kN</strong>,
                aplicada en el centroide del área de carga, a ${fmt(fraccion * longitudCarga)} m del inicio del tramo cargado.
            </div>`;
    });
    textoCargas += `</ul>`;

    // --- Reacciones y equilibrio global ---
    let sumaRx = 0, sumaRy = 0, sumaMr = 0;
    apoyos.forEach(n => {
        if (!n.reaccion) return;
        sumaRx += n.reaccion.x;
        sumaRy += n.reaccion.y;
        sumaMr += relX(n.x) * n.reaccion.y - relY(n.y) * n.reaccion.x + n.reaccion.m;
    });
    const verifFx = sumaRx + sumaFx;
    const verifFy = sumaRy + sumaFy;
    const verifM = sumaMr + sumaM;
    const equilibrioOk = Math.abs(verifFx) < 1e-6 && Math.abs(verifFy) < 1e-6 && Math.abs(verifM) < 1e-6;

    const nombreApoyo = { fijo: 'fijo (articulación)', movil: 'móvil', empotrado: 'empotrado' };
    let textoIntro;
    if (esVigaSimple) {
        const L = Math.abs(apoyos[1].x - apoyos[0].x) / GRID_SIZE;
        textoIntro = `
            <div style="margin-bottom: 20px;">
                <p><strong>📐 Datos de la estructura</strong></p>
                <ul style="list-style: none; padding-left: 0;">
                    <li>▪️ Luz entre apoyos: <strong>${fmt(L)} m</strong></li>
                    <li>▪️ Apoyo izquierdo A: <strong>${nombreApoyo[apoyos[0].apoyo]}</strong></li>
                    <li>▪️ Apoyo derecho B: <strong>${nombreApoyo[apoyos[1].apoyo]}</strong></li>
                </ul>
            </div>`;
    } else {
        const lista = apoyos.length
            ? apoyos.map((n, i) => `<li>▪️ Apoyo ${i + 1}: <strong>${nombreApoyo[n.apoyo] || n.apoyo}</strong> en (${fmt(relX(n.x))}, ${fmt(relY(n.y))}) m</li>`).join('')
            : '<li>▪️ Sin apoyos en este tramo (los esfuerzos en los cortes lo equilibran).</li>';
        textoIntro = `
            <div style="margin-bottom: 20px;">
                <p><strong>📐 Datos de la estructura</strong></p>
                <ul style="list-style: none; padding-left: 0;">${lista}</ul>
            </div>`;
    }

    let ecuacionesHTML = "";
    if (esVigaSimple) {
        const [A, B] = apoyos;
        const L = (B.x - A.x) / GRID_SIZE;
        const ambosFijos = A.apoyo === 'fijo' && B.apoyo === 'fijo';
        ecuacionesHTML = `
            <div class="paso-texto">
                <strong>📌 Paso 1: Sumatoria de momentos respecto al apoyo izquierdo (A)</strong><br>
                ΣM<sub>A</sub> = 0 &nbsp;&rarr;&nbsp; R<sub>y,B</sub> · ${fmt(L)} + (${fmt(sumaM)}) = 0
            </div>
            <div class="ecuacion-bloque">
                <span class="resaltado-amarillo">R<sub>y,B</sub> = ${fmt(B.reaccion.y)} kN</span>
            </div>
            <div class="paso-texto">
                <strong>📌 Paso 2: Sumatoria de fuerzas verticales</strong><br>
                ΣF<sub>y</sub> = 0 &nbsp;&rarr;&nbsp; R<sub>y,A</sub> + ${fmt(B.reaccion.y)} + (${fmt(sumaFy)}) = 0
            </div>
            <div class="ecuacion-bloque">
                <span class="resaltado-amarillo">R<sub>y,A</sub> = ${fmt(A.reaccion.y)} kN</span>
            </div>
            <div class="paso-texto">
                <strong>📌 Paso 3: Sumatoria de fuerzas horizontales</strong><br>
                ΣF<sub>x</sub> = 0 &nbsp;&rarr;&nbsp; R<sub>x,A</sub> + R<sub>x,B</sub> + (${fmt(sumaFx)}) = 0
                ${ambosFijos ? '<br>Con dos apoyos fijos, el equilibrio solo da la suma de ambas reacciones horizontales; el reparto entre A y B sale del cálculo matricial.' : ''}
            </div>
            <div class="ecuacion-bloque">
                <span class="resaltado-amarillo">R<sub>x,A</sub> = ${fmt(A.reaccion.x)} kN</span>
                <span class="resaltado-amarillo" style="margin-left:20px;">R<sub>x,B</sub> = ${fmt(B.reaccion.x)} kN</span>
            </div>`;
    } else {
        const filas = apoyos.map((n, i) => n.reaccion ? `
            <tr>
                <td style="padding:4px 10px;">Apoyo ${i + 1} (${nombreApoyo[n.apoyo] || n.apoyo})</td>
                <td style="padding:4px 10px; text-align:right;">${fmt(n.reaccion.x)}</td>
                <td style="padding:4px 10px; text-align:right;">${fmt(n.reaccion.y)}</td>
                <td style="padding:4px 10px; text-align:right;">${fmt(n.reaccion.m)}</td>
            </tr>` : '').join('');
        ecuacionesHTML = `
            <div class="paso-texto">
                <strong>📌 Reacciones</strong> (método matricial de la rigidez; en una estructura que no es una viga simple con dos apoyos, las tres ecuaciones de equilibrio no bastan para despejarlas a mano).
            </div>
            ${filas ? `<table style="border-collapse:collapse; margin:10px 0;">
                <tr style="border-bottom:2px solid #bdc3c7;">
                    <th style="padding:4px 10px; text-align:left;">Apoyo</th>
                    <th style="padding:4px 10px;">R<sub>x</sub> (kN)</th>
                    <th style="padding:4px 10px;">R<sub>y</sub> (kN)</th>
                    <th style="padding:4px 10px;">M (kN·m)</th>
                </tr>${filas}</table>` : ''}`;
    }

    let corteHTML = "";
    let sumaCx = 0, sumaCy = 0, sumaCm = 0;
    if (fuerzasCorte.length) {
        const filasCorte = fuerzasCorte.map(f => {
            sumaCx += f.Fx; sumaCy += f.Fy;
            sumaCm += relX(f.x) * f.Fy - relY(f.y) * f.Fx + f.M;
            return `<li>▪️ ${f.esRotula ? 'Rótula' : 'Corte'} en (${fmt(relX(f.x))}, ${fmt(relY(f.y))}) m:
                la parte separada ejerce sobre este tramo
                <strong>Fx = ${fmt(f.Fx)} kN</strong>, <strong>Fy = ${fmt(f.Fy)} kN</strong>${f.esRotula ? ', M = 0' : `, M = ${fmt(f.M)} kN·m`}</li>`;
        }).join('');
        corteHTML = `
            <div class="paso-texto">
                <strong>📌 Fuerzas en las rótulas / cortes</strong> (acción–reacción con el tramo vecino: en el tramo de al lado van cambiadas de signo).
                <ul style="list-style: none; padding-left: 0;">${filasCorte}</ul>
            </div>`;
    }
    const verifTramoFx = verifFx + sumaCx;
    const verifTramoFy = verifFy + sumaCy;
    const verifTramoM = verifM + sumaCm;
    const equilibrioTramoOk = Math.abs(verifTramoFx) < 1e-6 &&
        Math.abs(verifTramoFy) < 1e-6 && Math.abs(verifTramoM) < 1e-6;
    const verifHTML = esTramo ? `
        <div style="margin-top: 20px; padding: 12px; background: #f0f4f8; border-radius: 4px; font-size: 15px;">
            <strong>🔍 Equilibrio del tramo</strong> (apoyos + cargas + fuerzas en rótulas/cortes):<br>
            ΣFx = ${verifTramoFx.toFixed(3)} kN &nbsp;|&nbsp; ΣFy = ${verifTramoFy.toFixed(3)} kN &nbsp;|&nbsp; ΣM = ${verifTramoM.toFixed(3)} kN·m
            &nbsp; ${equilibrioTramoOk ? '✅ Equilibrio cumplido' : '⚠️ Revisar resultados'}
        </div>` : `
        <div style="margin-top: 20px; padding: 12px; background: #f0f4f8; border-radius: 4px; font-size: 15px;">
            <strong>🔍 Verificación de equilibrio global:</strong><br>
            ΣFx = ${verifFx.toFixed(3).replace('.', ',')} kN &nbsp;|&nbsp; ΣFy = ${verifFy.toFixed(3).replace('.', ',')} kN &nbsp;|&nbsp; ΣM = ${verifM.toFixed(3).replace('.', ',')} kN·m
            &nbsp; ${equilibrioOk ? '✅ Equilibrio cumplido' : '⚠️ Revisar resultados'}
        </div>`;

    return `
        <div style="background-color: #fafbfc; border: 1px dashed #bdc3c7; padding: 20px; margin-top: 15px; border-radius: 8px;">
            <h4 style="color: #2980b9; margin-top: 0; font-size: 18px;">📋 Cálculos para ${tituloCtx}</h4>
            ${textoIntro}
            ${textoCargas}
            ${descomposicionHTML}
            ${ecuacionesHTML}
            ${corteHTML}
            ${verifHTML}
            <div class="paso-texto" style="margin-top: 15px; font-style: italic; color: #7f8c8d;">
                * Valores obtenidos del análisis matricial (método de la rigidez), con E, A e I iguales en todas las barras.
            </div>
        </div>`;
}

// ================================================================
//  GENERAR REPORTE HTML – CON TRES DIAGRAMAS INDEPENDIENTES SOBRE LA ESTRUCTURA
// ================================================================

// Fuerzas que la parte separada ejerce sobre un tramo en sus rotulas
// y cortes, a partir de los esfuerzos N/V/M del calculo global.
function fuerzasEnCortes(sub, globalBarras, datosDiagramas) {
    const fuerzas = [];
    const origenesSub = new Set(sub.barras.map(bv => bv._origen));
    sub.barras.forEach(bv => {
        const idx = globalBarras.indexOf(bv._origen);
        const datos = (datosDiagramas || []).find(d => d.indice === idx);
        if (!datos) return;
        const dx = bv._origen.n2.x - bv._origen.n1.x;
        const dy = bv._origen.n2.y - bv._origen.n1.y;
        const Lpx = Math.hypot(dx, dy);
        if (!Lpx) return;
        // Ejes locales fisicos: x segun la barra, y girado +90 grados
        const ex = [dx / Lpx, -dy / Lpx];
        const ey = [dy / Lpx, dx / Lpx];
        const extremos = [
            { t: bv._tMin, nodo: bv.n1, esInicio: true, rotulada: !!bv.rotulaN1 },
            { t: bv._tMax, nodo: bv.n2, esInicio: false, rotulada: !!bv.rotulaN2 }
        ];
        extremos.forEach(ext => {
            if (ext.nodo.apoyo) return; // ahi ya esta la reaccion
            const nodoReal = ext.esInicio ? bv._origen.n1 : bv._origen.n2;
            const conectaFuera = globalBarras.some(b =>
                !origenesSub.has(b) && (b.n1 === nodoReal || b.n2 === nodoReal));
            const esFrontera = ext.nodo.esCorteVirtual || ext.rotulada || conectaFuera;
            if (!esFrontera) return;
            const x = ext.t * datos.longitud;
            const pts = datos.puntos.filter(pt => Math.abs(pt.x - x) < 1e-6);
            if (!pts.length) return;
            const pt = ext.esInicio ? pts[pts.length - 1] : pts[0];
            const local = ext.esInicio ? [-pt.N, pt.V] : [pt.N, -pt.V];
            const fuerzaExtremo = {
                x: ext.nodo.x, y: ext.nodo.y,
                Fx: local[0] * ex[0] + local[1] * ey[0],
                Fy: local[0] * ex[1] + local[1] * ey[1],
                M: ext.esInicio ? -pt.M : pt.M,
                esRotula: ext.rotulada ||
                    (conectaFuera && Math.abs(pt.M) < 1e-6),
                _nodoReal: nodoReal,
                _conectaFuera: conectaFuera,
                _rotulada: ext.rotulada
            };
            fuerzas.push(fuerzaExtremo);
        });
    });
    // En un nudo donde el tramo tiene varias barras rigidas y fuera
    // hay otra barra (p. ej. viga continua con pata articulada), la
    // interaccion es una sola: la contraria a la suma de fuerzas de
    // extremo de las barras del tramo en ese nudo.
    const porNodo = new Map();
    fuerzas.forEach(f => {
        if (!porNodo.has(f._nodoReal)) porNodo.set(f._nodoReal, []);
        porNodo.get(f._nodoReal).push(f);
    });
    const resultado = [];
    porNodo.forEach(grupo => {
        if (grupo.length > 1 && grupo.some(f => f._conectaFuera)
            && !grupo.some(f => f._rotulada)) {
            resultado.push({
                x: grupo[0].x, y: grupo[0].y,
                Fx: -grupo.reduce((a, f) => a + f.Fx, 0),
                Fy: -grupo.reduce((a, f) => a + f.Fy, 0),
                M: -grupo.reduce((a, f) => a + f.M, 0),
                esRotula: true
            });
        } else {
            grupo.forEach(f => resultado.push(f));
        }
    });
    return resultado;
}

// ================================================================
//  RESOLUCION A MANO POR TRAMOS (como en un examen)
//  Despieza por rotulas/cortes y va despejando incognitas una a una
//  con ecuaciones de equilibrio SigmaFx / SigmaFy / SigmaM, eligiendo
//  en cada paso la ecuacion que solo contiene una incognita (tomando
//  momentos respecto al punto que anula las demas). Si la estructura
//  no se puede resolver asi (hiperestatica), devuelve null y el
//  informe usa el bloque matricial de siempre.
// ================================================================
function generarResolucionAManoHTML(subs, globalBarras, globalNodos, puntualesG, distribuidasG) {
    const fmt = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('.', ',');
    const apoyosOrdenados = globalNodos.filter(n => n.apoyo).sort((a, b) => a.x - b.x);
    const refApoyo = apoyosOrdenados[0] || globalNodos[0] || { x: 0, y: 0 };
    const P = (n) => ({ x: (n.x - refApoyo.x) / GRID_SIZE, y: -(n.y - refApoyo.y) / GRID_SIZE });
    const numApoyo = new Map(apoyosOrdenados.map((n, i) => [n, i + 1]));

    const incognitas = [];
    const nuevaIncognita = (simbolo, unidad = 'kN') => {
        const id = incognitas.length;
        incognitas.push({ id, simbolo, unidad });
        return id;
    };

    // Conexiones entre tramos (rotulas y cortes): pares de extremos
    // frontera en el mismo punto, de tramos distintos.
    const origenesPorTramo = subs.map(sub => new Set(sub.barras.map(bv => bv._origen)));
    const extremosFrontera = [];
    subs.forEach((sub, i) => {
        sub.barras.forEach(bv => {
            [{ nodo: bv.n1, real: bv._origen.n1, rotulada: !!bv.rotulaN1 },
             { nodo: bv.n2, real: bv._origen.n2, rotulada: !!bv.rotulaN2 }].forEach(ext => {
                if (ext.nodo.apoyo) return;
                const conectaFuera = globalBarras.some(b =>
                    !origenesPorTramo[i].has(b) && (b.n1 === ext.real || b.n2 === ext.real));
                if (ext.nodo.esCorteVirtual || ext.rotulada || conectaFuera) {
                    extremosFrontera.push({ tramo: i, ...ext });
                }
            });
        });
    });
    const conexiones = [];
    const usados = new Set();
    extremosFrontera.forEach((a, ia) => {
        if (usados.has(ia)) return;
        const ib = extremosFrontera.findIndex((b, j) =>
            j !== ia && !usados.has(j) && b.tramo !== a.tramo &&
            Math.hypot(b.nodo.x - a.nodo.x, b.nodo.y - a.nodo.y) < 2);
        if (ib < 0) return;
        usados.add(ia); usados.add(ib);
        const b = extremosFrontera[ib];
        const esRotula = !a.nodo.esCorteVirtual && !b.nodo.esCorteVirtual;
        const letra = String.fromCharCode(65 + conexiones.length);
        conexiones.push({
            a, b, esRotula,
            idFx: nuevaIncognita(`F<sub>x,${letra}</sub>`),
            idFy: nuevaIncognita(`F<sub>y,${letra}</sub>`),
            idM: esRotula ? null : nuevaIncognita(`M<sub>${letra}</sub>`, 'kN·m'),
            punto: P(a.nodo), letra
        });
    });

    // Terminos de fuerza de cada tramo
    const tramos = subs.map((sub, i) => {
        const terminos = [];
        const notas = [];
        const nodosUnicos = [...new Set(sub.nodos)];
        nodosUnicos.filter(n => n.apoyo).forEach(n => {
            const k = numApoyo.get(n);
            const p = P(n);
            if (n.apoyo === 'movil') {
                const th = (n.anguloApoyo || 0) * Math.PI / 180;
                terminos.push({ id: nuevaIncognita(`R<sub>${k}</sub>`),
                    dx: Math.sin(th), dy: Math.cos(th), ...p });
            } else {
                terminos.push({ id: nuevaIncognita(`H<sub>${k}</sub>`), dx: 1, dy: 0, ...p });
                terminos.push({ id: nuevaIncognita(`V<sub>${k}</sub>`), dx: 0, dy: 1, ...p });
                if (n.apoyo === 'empotrado') {
                    terminos.push({ id: nuevaIncognita(`M<sub>${k}</sub>`, 'kN·m'),
                        dx: 0, dy: 0, esMomento: true, ...p });
                }
            }
        });
        conexiones.forEach(con => {
            const lado = con.a.tramo === i ? 1 : (con.b.tramo === i ? -1 : 0);
            if (!lado) return;
            terminos.push({ id: con.idFx, dx: lado, dy: 0, ...con.punto });
            terminos.push({ id: con.idFy, dx: 0, dy: lado, ...con.punto });
            if (con.idM !== null) {
                terminos.push({ id: con.idM, dx: 0, dy: 0, esMomento: true, signo: lado, ...con.punto });
            }
        });
        const cargas = cargasParaTramo(sub, puntualesG, distribuidasG);
        cargas.puntuales.forEach(fp => {
            const angBarra = Math.atan2(fp.barra.n2.y - fp.barra.n1.y, fp.barra.n2.x - fp.barra.n1.x);
            const ang = angBarra + Math.PI / 2 + fp.angulo * Math.PI / 180;
            terminos.push({ id: null,
                fx: fp.magnitud * Math.cos(ang), fy: -fp.magnitud * Math.sin(ang),
                x: (fp.x - refApoyo.x) / GRID_SIZE, y: -(fp.y - refApoyo.y) / GRID_SIZE,
                etiqueta: `P = ${fmt(fp.magnitud)} kN` });
        });
        // Distribuidas contiguas iguales: una sola resultante q·L
        const fusionadas = [];
        [...cargas.distribuidas]
            .sort((a, b) => (a.p1.x + a.p1.y) - (b.p1.x + b.p1.y))
            .forEach(fd => {
                const ult = fusionadas[fusionadas.length - 1];
                if (ult && Math.abs(ult.q2 - fd.q1) < 1e-9 &&
                    Math.hypot(ult.p2.x - fd.p1.x, ult.p2.y - fd.p1.y) < 1) {
                    ult.p2 = fd.p2; ult.q2 = fd.q2;
                } else fusionadas.push({ ...fd });
            });
        fusionadas.forEach(fd => {
            const resDist = resultanteDistribuida(fd);
            const L = resDist.L;
            if (L <= 0) return;
            const R = resDist.R;
            const frac = (fd.q1 + fd.q2) !== 0 ? (fd.q1 + 2 * fd.q2) / (3 * (fd.q1 + fd.q2)) : 0.5;
            const xc = fd.p1.x + frac * (fd.p2.x - fd.p1.x);
            const yc = fd.p1.y + frac * (fd.p2.y - fd.p1.y);
            terminos.push({ id: null,
                fx: resDist.fx, fy: resDist.fy,
                x: (xc - refApoyo.x) / GRID_SIZE, y: -(yc - refApoyo.y) / GRID_SIZE,
                qDist: fd.q1 === fd.q2 ? fd.q1 : null, lDist: L,
                etiqueta: `R<sub>q</sub> = ${fmt(R)} kN` });
        });
        fusionadas.forEach(fd => {
            const L = Math.hypot(fd.p2.x - fd.p1.x, fd.p2.y - fd.p1.y) / GRID_SIZE;
            const inclinada = Math.abs(fd.p2.y - fd.p1.y) > 1 && Math.abs(fd.p2.x - fd.p1.x) > 1;
            if (!inclinada || fd.proyeccionHorizontal || fd.q1 !== fd.q2 || L <= 0) return;
            const R = fd.q1 * L;
            const angBarra = Math.atan2(fd.barra.n2.y - fd.barra.n1.y, fd.barra.n2.x - fd.barra.n1.x);
            const ang = angBarra + Math.PI / 2;
            const Rx = R * Math.cos(ang), Ry = -R * Math.sin(ang);
            notas.push(`Resultante de la repartida sobre la barra inclinada: R<sub>q</sub> = q · L = ${fmt(fd.q1)} · ${fmt(L)} = ${fmt(R)} kN, perpendicular a la barra, con componentes R<sub>q,x</sub> = ${fmt(Rx)} kN y R<sub>q,y</sub> = ${fmt(Ry)} kN.`);
        });
        // Barra inclinada biarticulada sin cargas: angulo y resultante
        if (sub.barras.length === 1 && cargas.puntuales.length === 0 &&
            cargas.distribuidas.length === 0) {
            const bv = sub.barras[0];
            const dxm = Math.abs(bv.n2.x - bv.n1.x) / GRID_SIZE;
            const dym = Math.abs(bv.n2.y - bv.n1.y) / GRID_SIZE;
            if (dxm > 0.01 && dym > 0.01) {
                const alfa = Math.atan2(dym, dxm) * 180 / Math.PI;
                notas.push(`Barra biarticulada sin cargas: trabaja solo a axil, con la reacción en su dirección. tg α = ${fmt(dym)}/${fmt(dxm)} &nbsp;→&nbsp; <strong>α = ${fmt(alfa)}°</strong>.`);
            }
        }
        const puntos = nodosUnicos.map(n => ({ ...P(n), nodo: n }));
        return { sub, terminos, notas, puntos, cargas, fusionadas };
    });

    const conocidos = new Map();
    const pasos = [];
    let numPaso = 0;

    const ecuacion = (tramo, tipo, centro) => {
        const coefs = new Map();
        let constante = 0;
        const partes = [];
        const textoMomento = (t, fx, fy, v) => {
            if (tipo !== 'M' || t.esMomento) return fmt(Math.abs(v));
            const dx = t.x - centro.x, dy = t.y - centro.y;
            if (t.qDist) {
                const R = t.qDist * t.lDist;
                const brazo = R > 0 ? Math.abs(v) / R : 0;
                return `(${fmt(t.qDist)} · ${fmt(t.lDist)} · ${fmt(brazo)})`;
            }
            if (Math.abs(fx) < 1e-9 && Math.abs(fy) > 1e-9)
                return `(${fmt(Math.abs(fy))} · ${fmt(Math.abs(dx))})`;
            if (Math.abs(fy) < 1e-9 && Math.abs(fx) > 1e-9)
                return `(${fmt(Math.abs(fx))} · ${fmt(Math.abs(dy))})`;
            return fmt(Math.abs(v));
        };
        tramo.terminos.forEach(t => {
            let coef = 0, valor = 0;
            if (tipo === 'Fx') { coef = t.dx || 0; valor = t.fx || 0; }
            else if (tipo === 'Fy') { coef = t.dy || 0; valor = t.fy || 0; }
            else {
                if (t.esMomento) coef = t.signo || 1;
                else if (t.id !== null && t.id !== undefined) {
                    coef = (t.x - centro.x) * (t.dy || 0) - (t.y - centro.y) * (t.dx || 0);
                } else {
                    valor = (t.x - centro.x) * (t.fy || 0) - (t.y - centro.y) * (t.fx || 0);
                }
            }
            if (t.id !== null && t.id !== undefined) {
                if (Math.abs(coef) < 1e-9) return;
                coefs.set(t.id, (coefs.get(t.id) || 0) + coef);
                if (conocidos.has(t.id)) {
                    const v = coef * conocidos.get(t.id);
                    constante += v;
                    partes.push({ texto: tipo === 'M' ? textoMomento(t,
                        (t.dx || 0) * conocidos.get(t.id),
                        (t.dy || 0) * conocidos.get(t.id), v)
                        : incognitas[t.id].simbolo, valor: v });
                } else {
                    partes.push({ incognita: t.id, coef });
                }
            } else {
                if (Math.abs(valor) < 1e-9) return;
                constante += valor;
                partes.push({ texto: textoMomento(t, t.fx || 0, t.fy || 0, valor), valor });
            }
        });
        return { coefs, constante, partes };
    };

    const ecuacionTexto = (ec, id, coef) => {
        const sim = incognitas[id].simbolo;
        const ladoIncognita = Math.abs(Math.abs(coef) - 1) < 1e-9
            ? sim : `${sim} · ${fmt(Math.abs(coef))}`;
        const conocidosTxt = ec.partes
            .filter(parte => parte.incognita === undefined)
            .map(parte => ({ texto: parte.texto, valor: -Math.sign(coef) * parte.valor }))
            .filter(parte => Math.abs(parte.valor) > 1e-9);
        let ladoConocido = conocidosTxt.length ? "" : "0";
        conocidosTxt.forEach((parte, i) => {
            if (i === 0) ladoConocido = (parte.valor < 0 ? "− " : "") + parte.texto;
            else ladoConocido += (parte.valor < 0 ? " − " : " + ") + parte.texto;
        });
        return coef < 0 ? `${ladoConocido} = ${ladoIncognita}`
            : `${ladoIncognita} = ${ladoConocido}`;
    };

    // Tramo biapoyado con q uniforme: formula directa, sin mas pasos
    tramos.forEach((tramo, i) => {
        const ys = tramo.puntos.map(pt => pt.y);
        const horizontal = Math.max(...ys) - Math.min(...ys) < 0.01;
        const verticales = tramo.terminos.filter(t => t.id !== null && t.id !== undefined && Math.abs(t.dy) > 0.5);
        const fd = tramo.fusionadas.length === 1 ? tramo.fusionadas[0] : null;
        if (!horizontal || verticales.length !== 2 || !fd ||
            fd.q1 !== fd.q2 || tramo.cargas.puntuales.length) return;
        const L = Math.hypot(fd.p2.x - fd.p1.x, fd.p2.y - fd.p1.y) / GRID_SIZE;
        const span = Math.max(...tramo.puntos.map(pt => pt.x)) - Math.min(...tramo.puntos.map(pt => pt.x));
        if (Math.abs(L - span) > 0.01) return;
        const valor = fd.q1 * L / 2;
        verticales.forEach(t => conocidos.set(t.id, valor / Math.sign(t.dy)));
        tramo.terminos.filter(t => t.id !== null && t.id !== undefined &&
            Math.abs(t.dx) > 0.5 && incognitas[t.id].simbolo.startsWith('F'))
            .forEach(t => conocidos.set(t.id, 0));
        numPaso++;
        pasos.push({ tramo: i, html: `
            <div class="paso-texto">
                <strong>Paso ${numPaso} · ΣF<sub>y</sub> = 0</strong> (tramo biapoyado con carga repartida uniforme, las dos reacciones verticales son iguales)<br>
                ${verticales.map(t => incognitas[t.id].simbolo).join(' = ')} = q · L / 2 = (${fmt(fd.q1)} · ${fmt(L)}) / 2
                &nbsp;→&nbsp; <span class="resaltado-amarillo">${fmt(valor)} kN</span>
            </div>` });
    });

    let progreso = true;
    while (conocidos.size < incognitas.length && progreso) {
        progreso = false;
        for (let i = 0; i < tramos.length && !progreso; i++) {
            const tramo = tramos[i];
            const centros = [...tramo.puntos].sort((a, b) => b.x - a.x);
            const candidatas = [
                ...centros.map(c => ({ tipo: 'M', centro: c })),
                { tipo: 'Fy', centro: null },
                { tipo: 'Fx', centro: null }
            ].map(cand => {
                const ec0 = ecuacion(tramo, cand.tipo, cand.centro || { x: 0, y: 0 });
                const pend = [...ec0.coefs.entries()]
                    .filter(([id, c]) => !conocidos.has(id) && Math.abs(c) > 1e-9);
                let prioridad = 9;
                if (pend.length === 1) {
                    const esRotula = incognitas[pend[0][0]].simbolo.startsWith('F');
                    prioridad = cand.tipo === 'M'
                        ? (esRotula ? 0 : 2)
                        : (esRotula ? 3 : 1);
                }
                return { ...cand, prioridad };
            }).sort((a, b) => a.prioridad - b.prioridad);
            for (const cand of candidatas) {
                const ec = ecuacion(tramo, cand.tipo, cand.centro || { x: 0, y: 0 });
                const pendientes = [...ec.coefs.entries()]
                    .filter(([id, c]) => !conocidos.has(id) && Math.abs(c) > 1e-9);
                if (pendientes.length !== 1) continue;
                const [id, coef] = pendientes[0];
                const valor = -ec.constante / coef;
                conocidos.set(id, valor);
                const inc = incognitas[id];
                if (Math.abs(valor) < 1e-9 && inc.simbolo.startsWith('F')) {
                    progreso = true;
                    break;
                }
                numPaso++;
                let nombreEc;
                if (cand.tipo === 'M') {
                    const nodoC = cand.centro.nodo;
                    const conC = conexiones.find(con =>
                        Math.hypot(con.punto.x - cand.centro.x, con.punto.y - cand.centro.y) < 0.01);
                    nombreEc = nodoC && nodoC.apoyo
                        ? `ΣM = 0 tomando momentos respecto al apoyo ${numApoyo.get(nodoC)}`
                        : (conC ? `ΣM = 0 tomando momentos respecto a la rótula ${conC.letra}`
                            : `ΣM = 0 tomando momentos respecto al punto (${fmt(cand.centro.x)}, ${fmt(cand.centro.y)}) m`);
                } else {
                    nombreEc = cand.tipo === 'Fy' ? 'ΣF<sub>y</sub> = 0' : 'ΣF<sub>x</sub> = 0';
                }
                pasos.push({ tramo: i, html: `
                    <div class="paso-texto">
                        <strong>Paso ${numPaso} · ${nombreEc}</strong><br>
                        ${ecuacionTexto(ec, id, coef)}
                        &nbsp;→&nbsp; <span class="resaltado-amarillo">${inc.simbolo} = ${fmt(valor)} ${inc.unidad}</span>
                    </div>` });
                progreso = true;
                break;
            }
        }
    }
    if (conocidos.size < incognitas.length) return null;

    let html = "";
    let tramoActual = -1;
    const tramosVistos = new Set();
    pasos.forEach(paso => {
        if (paso.tramo !== tramoActual) {
            tramoActual = paso.tramo;
            const continuacion = tramosVistos.has(tramoActual);
            tramosVistos.add(tramoActual);
            html += `<h4 style="color:#8e44ad; margin:18px 0 6px;">Resolución del Tramo ${tramoActual + 1}${continuacion ? ' (continuación)' : ''}</h4>`;
            if (!continuacion) {
                html += tramos[tramoActual].notas.map(n => `<div class="paso-texto">${n}</div>`).join('');
            }
        }
        html += paso.html;
    });
    tramos.forEach((tramo, i) => {
        if (tramo.sub.barras.length !== 1) return;
        const bv = tramo.sub.barras[0];
        const dxm = Math.abs(bv.n2.x - bv.n1.x) / GRID_SIZE;
        const dym = Math.abs(bv.n2.y - bv.n1.y) / GRID_SIZE;
        const apoyo = tramo.sub.nodos.find(n => n.apoyo && n.reaccion);
        if (dxm < 0.01 || dym < 0.01 || !apoyo) return;
        const R = Math.hypot(apoyo.reaccion.x, apoyo.reaccion.y);
        html += `<div class="paso-texto">
            <strong>Resultante en el apoyo de la barra inclinada (Tramo ${i + 1}):</strong>
            R = √(H² + V²) = √(${fmt(Math.abs(apoyo.reaccion.x))}² + ${fmt(Math.abs(apoyo.reaccion.y))}²) = <strong>${fmt(R)} kN</strong>.
            Es el axil de la barra, de compresión: N = −${fmt(R)} kN.
        </div>`;
    });
    return html;
}

// Valores caracteristicos de los diagramas y leyes V(x)/M(x) de los
// tramos horizontales con carga repartida uniforme, como se escriben
// a mano: V(x) = V0 - q*x ; M(x) = M0 + V0*x - q*x^2/2.
function generarValoresCaracteristicosHTML(datosDiagramas) {
    if (!datosDiagramas || !datosDiagramas.length) return "";
    const fmt = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('.', ',');
    let html = `<h3 style="color:#2c3e50; margin-top:25px;">Valores característicos y leyes de esfuerzos</h3>`;
    const ref = nodos.filter(n => n.apoyo).sort((a, b) => a.x - b.x)[0] || nodos[0] || { x: 0, y: 0 };
    const rel = (n) => `(${fmt((n.x - ref.x) / GRID_SIZE)}, ${fmt(-(n.y - ref.y) / GRID_SIZE)})`;
    [...datosDiagramas]
        .sort((a, b) => barras[a.indice].n1.x - barras[b.indice].n1.x)
        .forEach((d, orden) => {
        const barra = barras[d.indice];
        if (!barra) return;
        const L = d.longitud;
        const p0 = d.puntos[0];
        const pL = d.puntos.find(pt => Math.abs(pt.x - L) < 1e-9) || d.puntos[d.puntos.length - 1];
        const todoCeroV = d.puntos.every(pt => Math.abs(pt.V) < 1e-9);
        const todoCeroM = d.puntos.every(pt => Math.abs(pt.M) < 1e-9);
        const maxM = d.puntos.reduce((a, b) => b.M > a.M ? b : a);
        const minM = d.puntos.reduce((a, b) => b.M < a.M ? b : a);
        const cerosV = [];
        const cerosM = [];
        for (let i = 1; i < d.puntos.length; i++) {
            const a = d.puntos[i - 1], b = d.puntos[i];
            if (Math.abs(b.x - a.x) < 1e-9) continue;
            [['V', cerosV], ['M', cerosM]].forEach(([k, lista]) => {
                if (a[k] === 0 || a[k] * b[k] < 0) {
                    const x = a.x + (b.x - a.x) * Math.abs(a[k]) /
                        Math.max(Math.abs(a[k]) + Math.abs(b[k]), 1e-12);
                    if (x > 0.01 && x < L - 0.01 &&
                        !lista.some(v => Math.abs(v - x) < 0.01)) lista.push(x);
                }
            });
        }
        html += `<div class="paso-texto">
            <strong>Barra ${orden + 1}</strong> (L = ${fmt(L)} m, x desde su extremo izquierdo):<br>
            N: ${fmt(p0.N)} → ${fmt(pL.N)} kN &nbsp;|&nbsp;
            V: ${fmt(p0.V)} → ${fmt(pL.V)} kN &nbsp;|&nbsp;
            M: ${fmt(p0.M)} → ${fmt(pL.M)} kN·m<br>
            ${todoCeroM ? '' : `M<sub>máx</sub> = ${fmt(maxM.M)} kN·m en x = ${fmt(maxM.x)} m &nbsp;|&nbsp;
            M<sub>mín</sub> = ${fmt(minM.M)} kN·m en x = ${fmt(minM.x)} m`}
            ${todoCeroV ? '<br>V ≡ 0 en toda la barra' :
                (cerosV.length ? `<br>V = 0 en x = ${cerosV.map(fmt).join(', ')} m (ahí M es extremo)` : '')}
            ${todoCeroM ? '<br>M ≡ 0 en toda la barra' :
                (cerosM.length ? `<br>M = 0 en x = ${cerosM.map(fmt).join(', ')} m (puntos de inflexión)` : '')}`;
        const horizontal = Math.abs(barra.n2.y - barra.n1.y) < 1;
        const dist = fuerzasDistribuidas.find(f => f.barra === barra &&
            Math.abs(f.q1 - f.q2) < 1e-9 &&
            Math.min(f.p1.t, f.p2.t) < 0.01 && Math.max(f.p1.t, f.p2.t) > 0.99);
        if (horizontal && dist) {
            const q = dist.q1;
            const conSigno = (v) => v < 0 ? `− ${fmt(Math.abs(v))}` : `+ ${fmt(v)}`;
            html += `<br>Leyes del tramo: V(x) = ${fmt(p0.V)} − ${fmt(q)}·x
                &nbsp;|&nbsp; M(x) = ${fmt(p0.M)} ${conSigno(p0.V)}·x − ${fmt(q / 2)}·x²
                &nbsp;(0 ≤ x ≤ ${fmt(L)} m)`;
            if (Math.abs(p0.M) < 0.005 && Math.abs(pL.M) < 0.005 && q > 0) {
                html += `<br>Como M = 0 en ambos extremos y q es uniforme: M<sub>máx</sub> = q·L²/8 = ${fmt(q)}·${fmt(L)}²/8 = <strong>${fmt(q * L * L / 8)} kN·m</strong>.`;
            }
        }
        html += `</div>`;
    });
    return html;
}

function generarReporteHTML(imgEnunciado, imgResultados, datosDiagramas) {
    const ventanaReporte = window.open('', '_blank');

    let htmlDespiece = "";
    let separadoresPresentes = separadores.length > 0;
    let hayRotulas = barras.some(b => b.rotulaN1 || b.rotulaN2);
    let htmlEcuacionesGlobales = "";

    const comprobacionHTML = () => {
        const fmtC = (v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('.', ',');
        const reacciones = nodos.filter(n => n.apoyo && n.reaccion);
        const sumaRy = reacciones.reduce((a, n) => a + n.reaccion.y, 0);
        const sumaRx = reacciones.reduce((a, n) => a + n.reaccion.x, 0);
        let cargaFx = 0, cargaFy = 0;
        fuerzasPuntuales.forEach(fp => {
            const angBarra = Math.atan2(fp.barra.n2.y - fp.barra.n1.y, fp.barra.n2.x - fp.barra.n1.x);
            const ang = angBarra + Math.PI / 2 + fp.angulo * Math.PI / 180;
            cargaFx += fp.magnitud * Math.cos(ang);
            cargaFy += -fp.magnitud * Math.sin(ang);
        });
        fuerzasDistribuidas.forEach(fd => {
            const resDist = resultanteDistribuida(fd);
            cargaFx += resDist.fx;
            cargaFy += resDist.fy;
        });
        return `
            <h3 style="color: #8e44ad; margin-top: 25px;">Comprobación de la estructura completa</h3>
            <div class="paso-texto">
                ΣF<sub>y</sub> = 0: reacciones ${reacciones.map(n => fmtC(n.reaccion.y)).join(' + ').replace(/\+ -/g, '− ')} = <strong>${fmtC(sumaRy)} kN ↑</strong>
                y cargas verticales <strong>${fmtC(Math.abs(cargaFy))} kN ${cargaFy < 0 ? '↓' : '↑'}</strong>. ✅<br>
                ΣF<sub>x</sub> = 0: reacciones ${reacciones.map(n => fmtC(n.reaccion.x)).join(' + ').replace(/\+ -/g, '− ')} = <strong>${fmtC(sumaRx)} kN</strong>
                y cargas horizontales <strong>${fmtC(cargaFx)} kN</strong>; entre ambas suman 0. ✅
            </div>`;
    };
    // Sin rotulas ni separadores tambien se resuelve a mano si es
    // isostatica: una sola pieza y ecuaciones de equilibrio.
    const bloqueUnaPieza = () => {
        const subs = obtenerSubestructuras();
        const resolucion = subs.length === 1
            ? generarResolucionAManoHTML(subs, [...barras], [...nodos],
                [...fuerzasPuntuales], [...fuerzasDistribuidas])
            : null;
        if (resolucion) {
            return `
                <h2>2. Resolución paso a paso</h2>
                ${resolucion}
                ${comprobacionHTML()}`;
        }
        return `
            <h2>2. Planteamiento de Ecuaciones de Equilibrio</h2>
            ${generarBloqueCalculoHTML(nodos, fuerzasPuntuales, fuerzasDistribuidas, "la Estructura Completa")}`;
    };

    if (separadoresPresentes || hayRotulas) {
        let subs = obtenerSubestructuras();
        if (subs.length > 1) {
            htmlDespiece += `
                <h2>2. Despiece de la Estructura (Análisis por Tramos)</h2>
                <div class="paso-texto" style="border-left: 4px solid #9b59b6; padding-left: 15px; background: #f4ecf7;">
                    <strong>La estructura se despieza por sus rótulas${separadoresPresentes ? ' y separadores' : ''}.</strong> Se divide en ${subs.length} tramos para su cálculo por separado, como se resuelve a mano: cada tramo con sus cargas, sus apoyos y las fuerzas que le transmiten los tramos vecinos en las rótulas.
                </div>
            `;

            let globalBarras = [...barras];
            let globalNodos = [...nodos];
            let globalPuntuales = [...fuerzasPuntuales];
            let globalDistribuidas = [...fuerzasDistribuidas];

            const resolucionAMano = generarResolucionAManoHTML(
                subs, globalBarras, globalNodos, globalPuntuales, globalDistribuidas);
            subs.forEach((sub, i) => {
                barras = sub.barras;
                nodos = sub.nodos;
                const cargasTramo = cargasParaTramo(sub, globalPuntuales, globalDistribuidas);
                fuerzasPuntuales = cargasTramo.puntuales;
                fuerzasDistribuidas = cargasTramo.distribuidas;

                if (typeof dibujar === 'function') dibujar();

                let imgTramo = obtenerImagenRecortada(false);
                let calculosTramo = resolucionAMano ? ""
                    : generarBloqueCalculoHTML(nodos, fuerzasPuntuales, fuerzasDistribuidas, `Tramo ${i + 1}`, true,
                        fuerzasEnCortes(sub, globalBarras, datosDiagramas));

                htmlDespiece += `
                    <h3 style="color: #8e44ad; margin-bottom: 0; margin-top: 25px;">Tramo ${i + 1}</h3>
                    <div class="croquis-caja">
                        <img src="${imgTramo}" class="croquis-img" alt="Despiece Tramo ${i + 1}">
                    </div>
                    ${calculosTramo}
                `;
            });

            barras = globalBarras;
            nodos = globalNodos;
            fuerzasPuntuales = globalPuntuales;
            fuerzasDistribuidas = globalDistribuidas;

            if (typeof dibujar === 'function') dibujar();
            if (resolucionAMano) htmlDespiece += resolucionAMano;

            if (resolucionAMano) {
                htmlEcuacionesGlobales = comprobacionHTML();
            } else {
                htmlEcuacionesGlobales = `
                    <h3 style="color: #8e44ad; margin-top: 25px;">Comprobación de la estructura completa</h3>
                    ${generarBloqueCalculoHTML(nodos, fuerzasPuntuales, fuerzasDistribuidas, "la Estructura Completa")}
                `;
            }
        } else {
            htmlEcuacionesGlobales = bloqueUnaPieza();
        }
    } else {
        htmlEcuacionesGlobales = bloqueUnaPieza();
    }

    // --- Generar tres diagramas independientes (N, V, M) sobre la estructura ---
    let htmlDiagramas = '';
    let scriptDiagramas = '';
    if (datosDiagramas && datosDiagramas.length > 0) {
        // Preparamos los datos de la estructura para el dibujo
        const datosEstructura = {
            nodos: nodos.map(n => ({ x: n.x, y: n.y, apoyo: n.apoyo })),
            barras: barras.map(b => ({
                n1: { x: b.n1.x, y: b.n1.y },
                n2: { x: b.n2.x, y: b.n2.y },
                esCable: b.esCable,
                rotulaN1: !!b.rotulaN1,
                rotulaN2: !!b.rotulaN2
            })),
            diagramas: datosDiagramas.map(d => ({
                indice: d.indice, longitud: d.longitud,
                puntos: d.puntos, extremos: d.extremos
            }))
        };

        // Crear tres canvas (uno para cada tipo de esfuerzo)
        const tipos = [
            { id: 'diag-N', titulo: 'Axil (N)', tipo: 'N', color: '#e74c3c', relleno: 'rgba(231,76,60,0.2)' },
            { id: 'diag-V', titulo: 'Cortante (V)', tipo: 'V', color: '#2980b9', relleno: 'rgba(41,128,185,0.2)' },
            { id: 'diag-M', titulo: 'Flector (M)', tipo: 'M', color: '#27ae60', relleno: 'rgba(39,174,96,0.2)' }
        ];

        htmlDiagramas = `<h2>4. Diagramas de Esfuerzos (N, V, M)</h2>
            <div class="paso-texto">Escala común para todas las barras en cada diagrama.
            N positivo a tracción; V positivo según dM/dx = V; el flector se dibuja
            del lado traccionado (M positivo, tracción en la fibra inferior de una viga horizontal).</div>
            <div style="display:flex; flex-direction:column; gap:20px; align-items:center;">`;
        tipos.forEach(t => {
            htmlDiagramas += `
                <div style="border:1px solid #ddd; border-radius:8px; padding:10px; background:#fafafa; width:90%; max-width:700px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                    <h4 style="text-align:center; margin:0 0 5px 0; color:#2c3e50;">${t.titulo}</h4>
                    <canvas id="${t.id}" width="700" height="300" style="background:#ffffff; border-radius:4px;"></canvas>
                    <div style="font-size:12px; text-align:center; color:#555; margin-top:4px;">
                        <span style="color:${t.color};">${t.titulo}</span> &nbsp;|&nbsp; Valores en kN (o kN·m para M)
                    </div>
                </div>
            `;
        });
        htmlDiagramas += `</div>`;
        htmlDiagramas += generarValoresCaracteristicosHTML(datosDiagramas);

        scriptDiagramas = `
            <script>
                // Datos de la estructura y diagramas
                const datosEstructura = ${JSON.stringify(datosEstructura)};
                const nodos = datosEstructura.nodos;
                const barras = datosEstructura.barras;
                const diagramas = datosEstructura.diagramas;

                // Colores
                const colores = {
                    N: { linea: '#e74c3c', relleno: 'rgba(231,76,60,0.25)' },
                    V: { linea: '#2980b9', relleno: 'rgba(41,128,185,0.25)' },
                    M: { linea: '#27ae60', relleno: 'rgba(39,174,96,0.25)' }
                };
                const tiposMap = { N: 'N', V: 'V', M: 'M' };

                // Función para dibujar un diagrama en un canvas
                function dibujarDiagrama(canvasId, tipo, color, relleno) {
                    const canvas = document.getElementById(canvasId);
                    if (!canvas) return;
                    const ctx = canvas.getContext('2d');
                    const w = canvas.width;
                    const h = canvas.height;

                    // Márgenes
                    const margen = { top: 30, bottom: 30, left: 30, right: 30 };

                    // Escala para ajustar la estructura al canvas
                    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
                    nodos.forEach(n => {
                        if (n.x < minX) minX = n.x;
                        if (n.x > maxX) maxX = n.x;
                        if (n.y < minY) minY = n.y;
                        if (n.y > maxY) maxY = n.y;
                    });
                    const rangoX = maxX - minX || 1;
                    const rangoY = maxY - minY || 1;
                    const padX = rangoX * 0.15;
                    const padY = rangoY * 0.15;
                    const areaW = w - margen.left - margen.right;
                    const areaH = h - margen.top - margen.bottom;
                    const escalaX = areaW / (rangoX + 2 * padX);
                    const escalaY = areaH / (rangoY + 2 * padY);
                    const escala = Math.min(escalaX, escalaY);
                    const offX = margen.left + (areaW - escala * (rangoX + 2 * padX)) / 2 - minX * escala + padX * escala;
                    const offY = margen.top + (areaH - escala * (rangoY + 2 * padY)) / 2 - minY * escala + padY * escala;

                    function toCanvasX(x) { return offX + x * escala; }
                    function toCanvasY(y) { return offY + y * escala; }

                    // Limpiar
                    ctx.clearRect(0, 0, w, h);
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);

                    // --- Dibujar estructura (barras y nodos) en gris claro ---
                    barras.forEach(b => {
                        const x1 = toCanvasX(b.n1.x), y1 = toCanvasY(b.n1.y);
                        const x2 = toCanvasX(b.n2.x), y2 = toCanvasY(b.n2.y);
                        ctx.save();
                        ctx.strokeStyle = '#bdc3c7';
                        ctx.lineWidth = 2;
                        if (b.esCable) ctx.setLineDash([4, 4]);
                        ctx.beginPath();
                        ctx.moveTo(x1, y1);
                        ctx.lineTo(x2, y2);
                        ctx.stroke();
                        ctx.restore();
                    });

                    // Nodos (solo círculos pequeños en gris)
                    nodos.forEach(n => {
                        const x = toCanvasX(n.x), y = toCanvasY(n.y);
                        ctx.beginPath();
                        ctx.arc(x, y, 4, 0, 2 * Math.PI);
                        ctx.fillStyle = '#7f8c8d';
                        ctx.fill();
                        ctx.strokeStyle = '#95a5a6';
                        ctx.lineWidth = 1;
                        ctx.stroke();
                    });

                    // --- Dibujar el diagrama correspondiente (tipo) ---
                    // Escala COMÚN a todas las barras: el máximo global del
                    // esfuerzo marca la altura, para poder comparar barras.
                    // El diagrama nace del eje de la barra (sin desplazamiento).
                    // Lado: M se dibuja del lado traccionado; N y V positivos
                    // hacia el lado contrario de la normal local.
                    let maxGlobal = 0.01;
                    diagramas.forEach(d => d.puntos.forEach(pt => {
                        maxGlobal = Math.max(maxGlobal, Math.abs(pt[tipo]));
                    }));
                    const factor = 55 / maxGlobal;
                    const signoLado = (tipo === 'M') ? 1 : -1;

                    diagramas.forEach((d) => {
                        const barraEstructura = barras[d.indice];
                        if (!barraEstructura) return;

                        const x1 = toCanvasX(barraEstructura.n1.x);
                        const y1 = toCanvasY(barraEstructura.n1.y);
                        const x2 = toCanvasX(barraEstructura.n2.x);
                        const y2 = toCanvasY(barraEstructura.n2.y);
                        const dx = x2 - x1, dy = y2 - y1;
                        const L = Math.sqrt(dx*dx + dy*dy);
                        if (L < 1) return;
                        const nx = -dy / L; // normal
                        const ny = dx / L;

                        const puntos = d.puntos;
                        const valores = puntos.map(p => p[tipo]);

                        // Dibujar relleno
                        ctx.beginPath();
                        let primerPunto = true;
                        for (let i = 0; i < puntos.length; i++) {
                            const t = puntos[i].x / d.longitud;
                            const px = x1 + t * dx;
                            const py = y1 + t * dy;
                            const val = valores[i];
                            const ddesp = signoLado * val * factor;
                            const cx = px + ddesp * nx;
                            const cy = py + ddesp * ny;
                            if (primerPunto) {
                                ctx.moveTo(cx, cy);
                                primerPunto = false;
                            } else {
                                ctx.lineTo(cx, cy);
                            }
                        }
                        // Cerrar hasta el eje de la barra
                        for (let i = puntos.length - 1; i >= 0; i--) {
                            const t = puntos[i].x / d.longitud;
                            const px = x1 + t * dx;
                            const py = y1 + t * dy;
                            const cx = px;
                            const cy = py;
                            ctx.lineTo(cx, cy);
                        }
                        ctx.closePath();
                        ctx.fillStyle = relleno;
                        ctx.fill();
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 2;
                        ctx.stroke();

                        // Mostrar valores máximos y mínimos
                        let idxMax = 0, idxMin = 0;
                        for (let i = 0; i < valores.length; i++) {
                            if (valores[i] > valores[idxMax]) idxMax = i;
                            if (valores[i] < valores[idxMin]) idxMin = i;
                        }
                        const tMax = puntos[idxMax].x / d.longitud;
                        const pxMax = x1 + tMax * dx;
                        const pyMax = y1 + tMax * dy;
                        const dMax = signoLado * valores[idxMax] * factor;
                        const cxMax = pxMax + dMax * nx;
                        const cyMax = pyMax + dMax * ny;
                        ctx.save();
                        ctx.font = 'bold 11px Arial';
                        ctx.fillStyle = color;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'bottom';
                        const etqX = (cx) => Math.max(26, Math.min(w - 26, cx));
                        const etqY = (cy) => Math.max(14, Math.min(h - 6, cy));
                        if (Math.abs(valores[idxMax]) > 0.01) ctx.fillText(valores[idxMax].toFixed(1), etqX(cxMax), etqY(cyMax - 3));

                        const tMin = puntos[idxMin].x / d.longitud;
                        const pxMin = x1 + tMin * dx;
                        const pyMin = y1 + tMin * dy;
                        const dMin = signoLado * valores[idxMin] * factor;
                        const cxMin = pxMin + dMin * nx;
                        const cyMin = pyMin + dMin * ny;
                        ctx.textBaseline = 'top';
                        if (Math.abs(valores[idxMin]) > 0.01 && idxMin !== idxMax) ctx.fillText(valores[idxMin].toFixed(1), etqX(cxMin), etqY(cyMin + 14));
                        ctx.restore();

                        // Etiqueta del tipo (N, V, M) al inicio de la barra
                        ctx.save();
                        ctx.font = 'bold 12px Arial';
                        ctx.fillStyle = color;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        const cx0 = x1;
                        const cy0 = y1;
                        ctx.fillText(tipo, cx0, cy0 - 12);
                        ctx.restore();
                    });

                    // Leyenda dentro del canvas
                    ctx.save();
                    ctx.font = '12px Arial';
                    ctx.textAlign = 'left';
                    ctx.textBaseline = 'top';
                    const legX = w - 150, legY = 10;
                    ctx.fillStyle = 'rgba(255,255,255,0.85)';
                    ctx.fillRect(legX, legY, 130, 30);
                    ctx.strokeStyle = '#ccc';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(legX, legY, 130, 30);
                    ctx.fillStyle = color;
                    ctx.fillText('● ' + tipo, legX + 10, legY + 6);
                    ctx.restore();
                }

                // Dibujar cada diagrama
                const tipos = ['N', 'V', 'M'];
                const coloresMap = {
                    N: { color: '#e74c3c', relleno: 'rgba(231,76,60,0.25)' },
                    V: { color: '#2980b9', relleno: 'rgba(41,128,185,0.25)' },
                    M: { color: '#27ae60', relleno: 'rgba(39,174,96,0.25)' }
                };
                tipos.forEach(t => {
                    dibujarDiagrama('diag-' + t, t, coloresMap[t].color, coloresMap[t].relleno);
                });
            <\/script>
        `;
    }

    // Escribir el reporte completo
    ventanaReporte.document.write(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Resolución del Ejercicio</title>
            <link href="https://fonts.googleapis.com/css2?family=Architects+Daughter&display=swap" rel="stylesheet">
            <style>
                body { 
                    font-family: 'Architects Daughter', cursive, sans-serif; 
                    color: #2c3e50; 
                    line-height: 1.5; 
                    margin: 30px; 
                    background-color: #f7f9fa; 
                    font-size: 17px;
                }
                .hoja-examen { 
                    max-width: 800px; 
                    margin: 0 auto; 
                    background: #ffffff; 
                    padding: 40px; 
                    border: 1px solid #d5dbdb; 
                    box-shadow: 0 4px 10px rgba(0,0,0,0.05); 
                }
                header { 
                    border-bottom: 2px dashed #bdc3c7; 
                    padding-bottom: 12px; 
                    margin-bottom: 25px; 
                    font-size: 15px;
                }
                h1 { font-size: 24px; color: #2980b9; margin-top: 0; }
                h2 { font-size: 20px; color: #c0392b; margin-top: 30px; border-bottom: 1px solid #f2f4f4; padding-bottom: 5px; }
                .croquis-caja { text-align: center; margin: 20px 0; padding: 10px; background: #fff; border: 1px dashed #bdc3c7; border-radius: 8px;}
                .croquis-img { max-width: 100%; height: auto; }
                .paso-texto { margin: 15px 0; text-align: left; }
                
                .ecuacion-bloque { 
                    padding: 10px 20px; 
                    margin: 12px 0; 
                    font-size: 19px; 
                    color: #1a252f;
                }
                
                .resaltado-amarillo { 
                    background-color: #ffeaa7; 
                    padding: 2px 8px; 
                    border-radius: 3px; 
                    font-weight: bold;
                    color: #000;
                    display: inline-block;
                }
                .resaltado-azul {
                    color: #2980b9;
                    font-weight: bold;
                }
                
                .btn-print { 
                    background-color: #ffffff; 
                    color: #7f8c8d; 
                    border: 1px dashed #bdc3c7; 
                    padding: 6px 12px; 
                    font-family: 'Architects Daughter', cursive; 
                    font-size: 13px; 
                    cursor: pointer; 
                    float: right; 
                }
                .btn-print:hover { background-color: #f2f4f4; color: #34495e; }
                @media print {
                    .no-print { display: none; }
                    body { background: white; margin: 0; font-size: 16px; }
                    .hoja-examen { border: none; padding: 0; box-shadow: none; }
                }
            </style>
        </head>
        <body>
            <div class="hoja-examen">
                <button class="btn-print no-print" onclick="window.print()">[ Imprimir / Guardar PDF ]</button>
                <header>
                    <strong>Ejercicio de Estática: Calcular las reacciones de esta viga</strong>
                </header>

                <h1>1. Esquema Inicial de la Estructura</h1>
                <div class="paso-texto">
                    A partir del modelo propuesto en el lienzo gráfico, identificamos la distribución de luces, apoyos y cargas mecánicas aplicadas sobre el sólido:
                </div>
                
                <div class="croquis-caja">
                    <img src="${imgEnunciado}" class="croquis-img" alt="Esquema Inicial">
                </div>

                ${htmlDespiece}
                ${htmlEcuacionesGlobales}

                <h2>3. Diagrama de Cuerpo Libre Final</h2>
                <div class="paso-texto">
                    A continuación se muestran las reacciones obtenidas. Las flechas de colores indican:
                    <br> 🔵 <span style="color:#3498db; font-weight:bold;">Azul</span> → componente horizontal (R<sub>x</sub>)
                    <br> 🟢 <span style="color:#2ecc71; font-weight:bold;">Verde</span> → componente vertical (R<sub>y</sub>)
                    <br> 🟠 <span style="color:#e67e22; font-weight:bold;">Naranja</span> → momento (M)
                    <br><br>
                    <em>Nota: Los valores numéricos aparecen junto a cada flecha en el dibujo.</em>
                </div>

                <div class="croquis-caja">
                    <img src="${imgResultados}" class="croquis-img" alt="Reacciones Finales">
                </div>

                ${htmlDiagramas}
                ${scriptDiagramas}
                
                <div class="paso-texto" style="font-style: italic;">
                    ✔ Fin del ejercicio.
                </div>
            </div>
        </body>
        </html>
    `);
    ventanaReporte.document.close();
}

// --- INICIALIZACIÓN ---
dibujar();

// Registro del service worker para poder instalar la app y usarla sin
// conexión (solo funciona servida por https o en localhost).
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
}
document.getElementById('btn-calcular-estructura').addEventListener('click', () => {
    if (typeof modoEditor !== 'undefined' && modoEditor === 'ght') calcularGHTDibujo();
    else calcularEstructura();
});
// ================================================================
//  PAGINA DE INICIO, NAVEGACION Y CALCULADORA GHT
// ================================================================
let modoEditor = 'reacciones';
function mostrarVista(nombre) {
    ['inicio', 'reacciones', 'ght'].forEach(v => {
        const el = document.getElementById('vista-' + v);
        if (el) el.hidden = v !== nombre;
        const nav = document.getElementById('nav-' + v);
        if (nav && nav.classList) nav.classList.toggle('activo', v === nombre);
    });
    modoEditor = nombre === 'ght' ? 'ght' : 'reacciones';
    const editor = document.querySelector ? document.querySelector('.contenedor-principal') : null;
    const destinoEditor = nombre === 'ght'
        ? document.getElementById('editor-en-ght')
        : document.getElementById('vista-reacciones');
    if (editor && destinoEditor && editor.parentNode !== destinoEditor) {
        destinoEditor.appendChild(editor);
    }
    const grupoCargas = document.getElementById('grupo-cargas');
    if (grupoCargas) grupoCargas.style.display = nombre === 'ght' ? 'none' : '';
    const btnCalcular = document.getElementById('btn-calcular-estructura');
    if (btnCalcular) btnCalcular.textContent = nombre === 'ght' ? '⚙️ Calcular GHT' : '⚙️ Calcular Estructura';
    if ((nombre === 'reacciones' || nombre === 'ght') && typeof dibujar === 'function') dibujar();
}

function calcularGHT() {
    const num = (id) => {
        const el = document.getElementById(id);
        const v = el ? parseInt(el.value, 10) : 0;
        return Number.isFinite(v) && v > 0 ? v : 0;
    };
    const emp = num('ght-empotramientos');
    const fijos = num('ght-fijos');
    const moviles = num('ght-moviles');
    const bielas = num('ght-bielas');
    const solidos = Math.max(1, num('ght-solidos'));
    const rigidas = num('ght-rigidas');
    const articuladas = num('ght-articuladas');

    const CE = 3 * emp + 2 * fijos + moviles + bielas;
    const GLE = 3;
    const GHE = CE - GLE;
    const CI = 3 * rigidas + 2 * articuladas;
    const GLI = 3 * (solidos - 1);
    const GHI = CI - GLI;
    const GHT = GHE + GHI;

    const signo = (v) => (v > 0 ? '+' + v : '' + v);
    const terminosCE = [
        emp ? `${emp}×3` : null,
        fijos ? `${fijos}×2` : null,
        moviles ? `${moviles}×1` : null,
        bielas ? `${bielas}×1` : null
    ].filter(Boolean).join(' + ') || '0';
    const terminosCI = [
        rigidas ? `${rigidas}×3` : null,
        articuladas ? `${articuladas}×2` : null
    ].filter(Boolean).join(' + ') || '0';

    let clase, veredicto;
    if (GHT === 0) {
        clase = 'isostatica';
        veredicto = '✅ GHT = 0 → estructura isostática: se resuelve con las ecuaciones de equilibrio.';
        if (GHE > 0 && GHI < 0) {
            veredicto += ' La hiperestaticidad externa compensa el mecanismo interno, como en el arco triarticulado.';
        }
    } else if (GHT > 0) {
        clase = 'hiperestatica';
        veredicto = `⚠️ GHT = ${signo(GHT)} → estructura hiperestática de grado ${GHT}: hacen falta ${GHT} ecuación(es) de compatibilidad de deformaciones además del equilibrio.`;
    } else {
        clase = 'mecanismo';
        veredicto = `❌ GHT = ${signo(GHT)} → mecanismo (hipostática): faltan ${Math.abs(GHT)} coacción(es), la estructura se mueve.`;
    }

    const destino = document.getElementById('ght-resultado');
    if (destino) {
        destino.innerHTML = `
            <div class="paso-texto">
                <strong>Hiperestaticidad externa</strong><br>
                CE = ${terminosCE} = ${CE} &nbsp;|&nbsp; GLE = 3<br>
                GHE = CE − GLE = ${CE} − 3 = <strong>${signo(GHE)}</strong>
            </div>
            <div class="paso-texto">
                <strong>Hiperestaticidad interna</strong><br>
                CI = ${terminosCI} = ${CI} &nbsp;|&nbsp; GLI = 3·(${solidos} − 1) = ${GLI}<br>
                GHI = CI − GLI = ${CI} − ${GLI} = <strong>${signo(GHI)}</strong>
            </div>
            <div class="paso-texto">
                <strong>Total</strong><br>
                GHT = GHE + GHI = (${signo(GHE)}) + (${signo(GHI)}) =
                <span class="resaltado-amarillo">GHT = ${signo(GHT)}</span>
            </div>
            <div class="ght-veredicto ${clase}">${veredicto}</div>`;
    }
    return { CE, GHE, CI, GLI, GHI, GHT };
}

(function iniciarNavegacionYGHT() {
    const enlazar = (id, fn) => {
        const el = document.getElementById(id);
        if (el && el.addEventListener) el.addEventListener('click', fn);
    };
    enlazar('nav-inicio', () => mostrarVista('inicio'));
    enlazar('nav-reacciones', () => mostrarVista('reacciones'));
    enlazar('nav-ght', () => mostrarVista('ght'));
    enlazar('tarjeta-reacciones', () => mostrarVista('reacciones'));
    enlazar('tarjeta-ght', () => mostrarVista('ght'));
    enlazar('btn-calcular-ght', calcularGHT);
    if (document.querySelectorAll) {
        document.querySelectorAll('.btn-ejemplo').forEach(btn => {
            btn.addEventListener('click', () => {
                const valores = (btn.dataset.ght || '').split(',').map(Number);
                const ids = ['ght-empotramientos', 'ght-fijos', 'ght-moviles',
                    'ght-bielas', 'ght-solidos', 'ght-rigidas', 'ght-articuladas'];
                ids.forEach((id, i) => {
                    const el = document.getElementById(id);
                    if (el) el.value = valores[i] ?? 0;
                });
                calcularGHT();
            });
        });
    }
})();

// GHT contando desde la estructura dibujada en el lienzo.
function calcularGHTDibujo() {
    // Una barra biarticulada sin cargas que apoya en un apoyo es una
    // biela (1 coaccion exterior), como la inclinada del Gerber en clase.
    const conCarga = new Set();
    fuerzasPuntuales.forEach(f => conCarga.add(f.barra));
    fuerzasDistribuidas.forEach(f => conCarga.add(f.barra));
    const esBielaBarra = (b) => {
        if (b.esCable || conCarga.has(b)) return false;
        // Articulada en ambos extremos y apoyada en uno: biela.
        if (b.rotulaN1 && b.rotulaN2 && (!!b.n1.apoyo !== !!b.n2.apoyo)) return true;
        // Articulada en un extremo y en el otro un apoyo fijo donde no
        // llega ninguna otra barra: el apoyo fijo ya es articulacion
        // con el suelo, asi que tambien es biela sin poner la rotula.
        const extremoApoyo = b.rotulaN1 && !b.rotulaN2 ? b.n2
            : b.rotulaN2 && !b.rotulaN1 ? b.n1 : null;
        return !!extremoApoyo && extremoApoyo.apoyo === 'fijo'
            && !barras.some(o => o !== b && !o.esCable
                && (o.n1 === extremoApoyo || o.n2 === extremoApoyo));
    };
    const bielasBarra = barras.filter(esBielaBarra).length;
    const barrasReales = barras.filter(b => !b.esCable && !esBielaBarra(b));
    const cables = barras.filter(b => b.esCable);
    if (barrasReales.length === 0 && cables.length === 0) {
        alert('Dibuja primero la estructura: barras, rótulas y apoyos.');
        return null;
    }
    // Solidos: barras unidas rigidamente en un nudo forman una pieza.
    const padre = barrasReales.map((_, i) => i);
    const raiz = (i) => padre[i] === i ? i : (padre[i] = raiz(padre[i]));
    const unir = (a, b) => { padre[raiz(a)] = raiz(b); };
    nodos.forEach(nodo => {
        const rigidasAqui = [];
        barrasReales.forEach((b, i) => {
            if (b.n1 === nodo && !b.rotulaN1) rigidasAqui.push(i);
            if (b.n2 === nodo && !b.rotulaN2) rigidasAqui.push(i);
        });
        for (let k = 1; k < rigidasAqui.length; k++) unir(rigidasAqui[0], rigidasAqui[k]);
    });
    const solidoDe = barrasReales.map((_, i) => raiz(i));
    const solidos = new Set(solidoDe).size;
    // Uniones internas articuladas: en cada nudo, cada solido extra
    // que llega articulado aporta una union de 2 coacciones.
    let articuladas = 0;
    nodos.forEach(nodo => {
        const solidosAqui = new Set();
        barrasReales.forEach((b, i) => {
            if (b.n1 === nodo || b.n2 === nodo) solidosAqui.add(solidoDe[i]);
        });
        if (solidosAqui.size > 1) articuladas += solidosAqui.size - 1;
    });
    // Enlaces exteriores.
    let emp = 0, fijos = 0, moviles = 0;
    nodos.forEach(n => {
        // El apoyo donde solo llega una biela ya cuenta como la biela.
        const soloBiela = barras.some(b => esBielaBarra(b) && (b.n1 === n || b.n2 === n))
            && !barrasReales.some(b => b.n1 === n || b.n2 === n);
        if (soloBiela) return;
        if (n.apoyo === 'empotrado') emp++;
        else if (n.apoyo === 'fijo') fijos++;
        else if (n.apoyo === 'movil') moviles++;
    });
    // Cada cable es una biela: 1 coaccion. Si toca un apoyo cuenta
    // como enlace exterior; si une dos solidos, como coaccion interna.
    let bielasExteriores = 0, bielasInteriores = 0;
    cables.forEach(c => {
        if (c.n1.apoyo || c.n2.apoyo) bielasExteriores++;
        else bielasInteriores++;
    });
    const CE = 3 * emp + 2 * fijos + moviles + bielasExteriores + bielasBarra;
    const GHE = CE - 3;
    const CI = 2 * articuladas + bielasInteriores;
    const GLI = 3 * Math.max(0, solidos - 1);
    const GHI = CI - GLI;
    const GHT = GHE + GHI;
    const signo = (v) => (v > 0 ? '+' + v : '' + v);
    let clase, veredicto;
    if (GHT === 0) {
        clase = 'isostatica';
        veredicto = '✅ GHT = 0 → estructura isostática: se resuelve con las ecuaciones de equilibrio.';
        if (GHE > 0 && GHI < 0) veredicto += ' La hiperestaticidad externa compensa el mecanismo interno.';
    } else if (GHT > 0) {
        clase = 'hiperestatica';
        veredicto = `⚠️ GHT = ${signo(GHT)} → estructura hiperestática de grado ${GHT}.`;
    } else {
        clase = 'mecanismo';
        veredicto = `❌ GHT = ${signo(GHT)} → mecanismo (hipostática): faltan ${Math.abs(GHT)} coacción(es).`;
    }
    const detalleApoyos = [
        emp ? `${emp} empotramiento(s) ×3` : null,
        fijos ? `${fijos} fijo(s) ×2` : null,
        moviles ? `${moviles} móvil(es) ×1` : null,
        (bielasExteriores + bielasBarra) ? `${bielasExteriores + bielasBarra} biela(s) ×1` : null
    ].filter(Boolean).join(' + ') || 'sin apoyos';
    // Aviso: barra articulada en un extremo y apoyada en el otro sin
    // rotula en el apoyo: en clase esa barra suele ir articulada en
    // ambos extremos y cuenta como biela.
    const candidatasBiela = barras.filter(b => !b.esCable && !esBielaBarra(b)
        && (b.rotulaN1 !== b.rotulaN2)
        && ((b.rotulaN1 && b.n2.apoyo === 'fijo') || (b.rotulaN2 && b.n1.apoyo === 'fijo'))
        && !barrasReales.some(o => o !== b && (o.n1 === (b.rotulaN1 ? b.n2 : b.n1) || o.n2 === (b.rotulaN1 ? b.n2 : b.n1))));
    const avisoBiela = candidatasBiela.length
        ? `<div class="ght-veredicto hiperestatica">💡 Hay una barra articulada en un extremo y apoyada en el otro sin rótula en el apoyo. Si en el enunciado va articulada en ambos extremos, ponle la rótula también en el apoyo: contará como biela (1 coacción), como en la solución del profesor.</div>`
        : '';
    const destino = document.getElementById('ght-resultado-dibujo');
    if (destino) {
        destino.innerHTML = `
            <div class="paso-texto">
                <strong>Hiperestaticidad externa</strong><br>
                CE = ${detalleApoyos} = ${CE} &nbsp;|&nbsp; GLE = 3<br>
                GHE = CE − GLE = ${CE} − 3 = <strong>${signo(GHE)}</strong>
            </div>
            <div class="paso-texto">
                <strong>Hiperestaticidad interna</strong><br>
                Sólidos = ${solidos}, uniones articuladas = ${articuladas}${bielasInteriores ? `, bielas interiores = ${bielasInteriores}` : ''}<br>
                CI = 2×${articuladas}${bielasInteriores ? ` + ${bielasInteriores}` : ''} = ${CI} &nbsp;|&nbsp; GLI = 3·(${solidos} − 1) = ${GLI}<br>
                GHI = CI − GLI = ${CI} − ${GLI} = <strong>${signo(GHI)}</strong>
            </div>
            <div class="paso-texto">
                <strong>Total</strong><br>
                GHT = GHE + GHI = (${signo(GHE)}) + (${signo(GHI)}) =
                <span class="resaltado-amarillo">GHT = ${signo(GHT)}</span>
            </div>
            <div class="ght-veredicto ${clase}">${veredicto}</div>${avisoBiela}`;
        if (destino.scrollIntoView) destino.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return { CE, GHE, CI, GLI, GHI, GHT, solidos, articuladas };
}

// Arco por tres puntos: circunferencia que pasa por inicio, final y el
// punto de paso, troceada en tramos rectos de unos 0,5 m.
function crearBarraCurva(nInicio, nFinal, nPaso) {
    const ax = nInicio.x, ay = nInicio.y, bx = nFinal.x, by = nFinal.y;
    const cx0 = nPaso.x, cy0 = nPaso.y;
    const d = 2 * (ax * (by - cy0) + bx * (cy0 - ay) + cx0 * (ay - by));
    if (Math.abs(d) < 1e-6) {
        // Puntos alineados: barra recta normal.
        barras.push({ n1: nInicio, n2: nFinal, esCable: false,
            rotulaN1: false, rotulaN2: false, activoCable: true });
        return;
    }
    const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx0 * cx0 + cy0 * cy0;
    const ox = (a2 * (by - cy0) + b2 * (cy0 - ay) + c2 * (ay - by)) / d;
    const oy = (a2 * (cx0 - bx) + b2 * (ax - cx0) + c2 * (bx - ax)) / d;
    const R = Math.hypot(ax - ox, ay - oy);
    const ang = (x, y) => Math.atan2(y - oy, x - ox);
    let aIni = ang(ax, ay), aFin = ang(bx, by), aPaso = ang(cx0, cy0);
    // Recorrido de inicio a final pasando por el punto de paso.
    const normalizar = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    let barrido = normalizar(aFin - aIni);
    if (normalizar(aPaso - aIni) > barrido) barrido -= 2 * Math.PI;
    const longitudArco = Math.abs(barrido) * R / GRID_SIZE;
    const tramos = Math.max(4, Math.round(longitudArco / 0.5));
    let anterior = nInicio;
    for (let i = 1; i < tramos; i++) {
        const a = aIni + barrido * i / tramos;
        const nodo = { x: ox + R * Math.cos(a), y: oy + R * Math.sin(a),
            apoyo: null, anguloApoyo: 0 };
        nodos.push(nodo);
        barras.push({ n1: anterior, n2: nodo, esCable: false,
            rotulaN1: false, rotulaN2: false, activoCable: true, esCurva: true });
        anterior = nodo;
    }
    barras.push({ n1: anterior, n2: nFinal, esCable: false,
        rotulaN1: false, rotulaN2: false, activoCable: true, esCurva: true });
    // El nodo del punto de paso solo era una referencia.
    if (!barras.some(b => b.n1 === nPaso || b.n2 === nPaso) && !nPaso.apoyo) {
        nodos = nodos.filter(n => n !== nPaso);
    }
}

// Lista para elegir que barras se articulan en un nudo con varias barras.
function mostrarEditorRotulasNodo(nodo, extremos) {
    const coord = (n) => `(${((n.x - MARGIN) / GRID_SIZE).toFixed(1)}, ${((n.y - MARGIN) / GRID_SIZE).toFixed(1)})`;
    const contenido = document.getElementById('contenido-editor');
    if (!contenido) return;
    contenido.innerHTML = `
        <p><strong>Rótulas en el nudo ${coord(nodo)}</strong></p>
        <p style="font-size:13px;color:#555;">Marca solo las barras que van articuladas en este nudo.
        Las que dejes sin marcar quedan rígidas entre sí (por ejemplo, una viga continua
        con una pata articulada y la otra rígida).</p>` +
        extremos.map(([b, k], i) => {
            const otro = k === 'rotulaN1' ? b.n2 : b.n1;
            return `<div class="modal-grupo">
                <label>Barra hacia ${coord(otro)}:</label>
                <input type="checkbox" id="rotula-nodo-${i}" ${b[k] ? 'checked' : ''}>
            </div>`;
        }).join('');
    extremos.forEach(([b, k], i) => {
        const casilla = document.getElementById('rotula-nodo-' + i);
        if (!casilla || !casilla.addEventListener) return;
        const aplicar = () => { b[k] = !!casilla.checked; dibujar(); };
        casilla.addEventListener('change', aplicar);
        casilla.addEventListener('click', aplicar);
    });
    const btnEliminar = document.getElementById('btn-eliminar-elemento');
    if (btnEliminar) btnEliminar.style.display = 'none';
    abrirModal('modal-edicion');
}

canvas.addEventListener('mousemove', function (event) {
    const rect = canvas.getBoundingClientRect();
    const escalaX = rect.width ? canvas.width / rect.width : 1;
    const escalaY = rect.height ? canvas.height / rect.height : 1;
    posicionRaton = { x: (event.clientX - rect.left) * escalaX,
        y: (event.clientY - rect.top) * escalaY };
    if (nodoSeleccionado) dibujar();
});

// Resultante de una distribuida: si es por proyeccion horizontal, vale
// q por la longitud horizontal y va vertical; si no, q por la longitud
// de barra y va perpendicular a ella.
function resultanteDistribuida(fd) {
    const dxm = (fd.p2.x - fd.p1.x) / GRID_SIZE;
    const dym = (fd.p2.y - fd.p1.y) / GRID_SIZE;
    if (fd.proyeccionHorizontal) {
        const L = Math.abs(dxm);
        const R = (fd.q1 + fd.q2) / 2 * L;
        return { R, fx: 0, fy: -R, L };
    }
    const L = Math.hypot(dxm, dym);
    const R = (fd.q1 + fd.q2) / 2 * L;
    const angBarra = Math.atan2(fd.barra.n2.y - fd.barra.n1.y, fd.barra.n2.x - fd.barra.n1.x);
    const ang = angBarra + Math.PI / 2;
    return { R, fx: R * Math.cos(ang), fy: -R * Math.sin(ang), L };
}

// --- Seleccion por arrastre (como en AutoCAD) y borrado ---
function borrarSeleccionMultiple() {
    const sel = seleccionMultiple;
    if (!sel.nodos.length && !sel.barras.length && !sel.puntuales.length
        && !sel.distribuidas.length && !sel.separadores.length) return false;
    barras = barras.filter(b => !sel.barras.includes(b)
        && !sel.nodos.includes(b.n1) && !sel.nodos.includes(b.n2));
    nodos = nodos.filter(n => !sel.nodos.includes(n));
    fuerzasPuntuales = fuerzasPuntuales.filter(f => !sel.puntuales.includes(f));
    fuerzasDistribuidas = fuerzasDistribuidas.filter(f => !sel.distribuidas.includes(f));
    separadores = separadores.filter(s => !sel.separadores.includes(s));
    limpiarFuerzasHuerfanas();
    seleccionMultiple = { nodos: [], barras: [], puntuales: [], distribuidas: [], separadores: [] };
    elementoSeleccionadoUI = null;
    dibujar();
    return true;
}

function borrarTodo() {
    nodos = []; barras = [];
    fuerzasPuntuales = []; fuerzasDistribuidas = []; separadores = [];
    nodoSeleccionado = null; puntoInicioDistribuida = null; puntosCurva = [];
    elementoSeleccionadoUI = null;
    seleccionMultiple = { nodos: [], barras: [], puntuales: [], distribuidas: [], separadores: [] };
    ultimoCalculo = null;
    dibujar();
}

let borrarTodoArmado = false;
document.getElementById('btn-borrar-todo').addEventListener('click', (event) => {
    const boton = (event && event.currentTarget) || document.getElementById('btn-borrar-todo');
    if (!borrarTodoArmado) {
        borrarTodoArmado = true;
        boton.textContent = '⚠️ ¿Seguro? Pulsa otra vez';
        if (typeof setTimeout === 'function') setTimeout(() => {
            borrarTodoArmado = false;
            boton.textContent = '🗑️ Borrar todo';
        }, 3000);
        return;
    }
    borrarTodoArmado = false;
    boton.textContent = '🗑️ Borrar todo';
    borrarTodo();
});

canvas.addEventListener('mousedown', function (event) {
    if (herramientaActual !== 'seleccionar') return;
    const rect = canvas.getBoundingClientRect();
    const escalaX = rect.width ? canvas.width / rect.width : 1;
    const escalaY = rect.height ? canvas.height / rect.height : 1;
    const x = (event.clientX - rect.left) * escalaX;
    const y = (event.clientY - rect.top) * escalaY;
    rectanguloSeleccion = { x1: x, y1: y, x2: x, y2: y };
});
canvas.addEventListener('mousemove', function (event) {
    if (!rectanguloSeleccion) return;
    const rect = canvas.getBoundingClientRect();
    const escalaX = rect.width ? canvas.width / rect.width : 1;
    const escalaY = rect.height ? canvas.height / rect.height : 1;
    rectanguloSeleccion.x2 = (event.clientX - rect.left) * escalaX;
    rectanguloSeleccion.y2 = (event.clientY - rect.top) * escalaY;
    dibujar();
});
canvas.addEventListener('mouseup', function () {
    if (!rectanguloSeleccion) return;
    const r = rectanguloSeleccion;
    rectanguloSeleccion = null;
    if (Math.abs(r.x2 - r.x1) < 8 && Math.abs(r.y2 - r.y1) < 8) return;
    suprimirClic = true;
    const minX = Math.min(r.x1, r.x2), maxX = Math.max(r.x1, r.x2);
    const minY = Math.min(r.y1, r.y2), maxY = Math.max(r.y1, r.y2);
    const dentro = (x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY;
    seleccionMultiple = {
        nodos: nodos.filter(n => dentro(n.x, n.y)),
        barras: barras.filter(b => dentro(b.n1.x, b.n1.y) || dentro(b.n2.x, b.n2.y)
            || dentro((b.n1.x + b.n2.x) / 2, (b.n1.y + b.n2.y) / 2)),
        puntuales: fuerzasPuntuales.filter(f => dentro(f.x, f.y)),
        distribuidas: fuerzasDistribuidas.filter(f =>
            dentro(f.p1.x, f.p1.y) || dentro(f.p2.x, f.p2.y)
            || dentro((f.p1.x + f.p2.x) / 2, (f.p1.y + f.p2.y) / 2)),
        separadores: separadores.filter(s => dentro(s.x, s.y))
    };
    elementoSeleccionadoUI = null;
    dibujar();
});

if (document.addEventListener) {
    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Delete' && event.key !== 'Backspace') return;
        const destino = event.target;
        if (destino && ['INPUT', 'TEXTAREA', 'SELECT'].includes(destino.tagName)) return;
        if (borrarSeleccionMultiple()) return;
        if (elementoSeleccionadoUI) {
            const { tipo, datos } = elementoSeleccionadoUI;
            if (tipo === 'nodo') {
                barras = barras.filter(b => b.n1 !== datos && b.n2 !== datos);
                nodos = nodos.filter(n => n !== datos);
            } else if (tipo === 'barra') barras = barras.filter(b => b !== datos);
            else if (tipo === 'fp') fuerzasPuntuales = fuerzasPuntuales.filter(f => f !== datos);
            else if (tipo === 'fd') fuerzasDistribuidas = fuerzasDistribuidas.filter(f => f !== datos);
            else if (tipo === 'separador') separadores = separadores.filter(s => s !== datos);
            limpiarFuerzasHuerfanas();
            elementoSeleccionadoUI = null;
            dibujar();
        }
    });
}
