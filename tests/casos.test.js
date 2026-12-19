// Casos de prueba con resultados conocidos de Resistencia de Materiales.
// Ejecutar con:  node tests/casos.test.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const raiz = path.join(__dirname, '..');

// --- DOM mínimo para poder cargar script.js fuera del navegador ---
function ctxStub() {
    return new Proxy({}, {
        get: (obj, prop) => (prop in obj ? obj[prop] : () => {}),
        set: (obj, prop, val) => { obj[prop] = val; return true; }
    });
}
function canvasStub() {
    const listeners = {};
    return {
        width: 1200, height: 800,
        getContext: () => ctxStub(),
        addEventListener: (ev, fn) => { listeners[ev] = fn; },
        getBoundingClientRect: () => ({ left: 0, top: 0 }),
        toDataURL: () => 'data:image/png;base64,',
        clic: (x, y) => listeners.click({ clientX: x, clientY: y }),
        raton: (ev, x, y) => listeners[ev] && listeners[ev]({ clientX: x, clientY: y })
    };
}
const elementos = {};
function elementoStub(id) {
    if (!elementos[id]) {
        const listeners = {};
        elementos[id] = {
            addEventListener: (ev, fn) => { listeners[ev] = fn; },
            classList: { add: () => {}, remove: () => {} },
            style: {}, value: '0', checked: false, innerHTML: '', textContent: '',
            clic: () => listeners.click && listeners.click()
        };
    }
    return elementos[id];
}
const lienzo = canvasStub();
const sandbox = {
    console,
    alert: (msg) => { sandbox.__ultimoAlert = msg; },
    document: {
        addEventListener: (ev, fn) => { sandbox.__teclas = sandbox.__teclas || {}; sandbox.__teclas[ev] = fn; },
        getElementById: (id) => (id === 'lienzo' ? lienzo : elementoStub(id)),
        querySelectorAll: () => [],
        createElement: () => canvasStub()
    },
    window: {
        open: () => ({ document: { write: (h) => { sandbox.__reporte = (sandbox.__reporte || '') + h; }, close: () => {} } })
    }
};
sandbox.window.document = sandbox.document;
vm.createContext(sandbox);

const codigo = fs.readFileSync(path.join(raiz, 'math.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(raiz, 'script.js'), 'utf8') + '\n' +
    `globalThis.__api = {
        get nodos() { return nodos; }, set nodos(v) { nodos = v; },
        get barras() { return barras; }, set barras(v) { barras = v; },
        get fuerzasPuntuales() { return fuerzasPuntuales; }, set fuerzasPuntuales(v) { fuerzasPuntuales = v; },
        get fuerzasDistribuidas() { return fuerzasDistribuidas; }, set fuerzasDistribuidas(v) { fuerzasDistribuidas = v; },
        get separadores() { return separadores; }, set separadores(v) { separadores = v; },
        get ultimoCalculo() { return ultimoCalculo; },
        calcularEstructura, segmentosDistribuida, calcularGHT, calcularGHTDibujo, GRID_SIZE, MARGIN
    };`;
vm.runInContext(codigo, sandbox);
const api = sandbox.__api;
const G = api.GRID_SIZE, M = api.MARGIN;

// Nodo en coordenadas físicas (metros, Y hacia arriba). Se desplaza el
// origen para que todo caiga dentro del lienzo.
function nodo(x, y, apoyo = null, anguloApoyo = 0) {
    return { x: M + x * G, y: M + (8 - y) * G, apoyo, anguloApoyo };
}
function barra(n1, n2, extra = {}) {
    return { n1, n2, esCable: false, rotulaN1: false, rotulaN2: false, activoCable: true, ...extra };
}
function puntual(barraRef, x, y, magnitud, angulo = 0) {
    return { barra: barraRef, x: M + x * G, y: M + (8 - y) * G, magnitud, angulo };
}
function distribuida(barraRef, t1, t2, q1, q2) {
    const p = (t) => ({
        x: barraRef.n1.x + t * (barraRef.n2.x - barraRef.n1.x),
        y: barraRef.n1.y + t * (barraRef.n2.y - barraRef.n1.y),
        t
    });
    return { barra: barraRef, p1: p(t1), p2: p(t2), q1, q2 };
}
function montar(nodos, barras, puntuales = [], distribuidas = []) {
    api.nodos = nodos;
    api.barras = barras;
    api.fuerzasPuntuales = puntuales;
    api.fuerzasDistribuidas = distribuidas;
    api.separadores = [];
    api.calcularEstructura();
    return api.ultimoCalculo.datosDiagramas;
}
function puntoEn(datos, indiceBarra, x, lado = 1) {
    const pts = datos[indiceBarra].puntos.filter(p => Math.abs(p.x - x) < 1e-6);
    if (!pts.length) throw new Error(`sin punto en x=${x}`);
    return lado > 0 ? pts[pts.length - 1] : pts[0];
}

let fallos = 0;
function cerca(nombre, obtenido, esperado, tol = 1e-6) {
    const ok = Math.abs(obtenido - esperado) <= tol;
    if (!ok) fallos++;
    console.log(`${ok ? 'OK  ' : 'FALLO'} ${nombre}: ${obtenido.toFixed(4)} (esperado ${esperado})`);
}

// 1. Biapoyada L=4, P=10 en el centro: R=5/5, V=+5/-5, Mmax=10.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [puntual(viga, 2, 0, 10)]);
    cerca('1 R_Ay', a.reaccion.y, 5);
    cerca('1 R_By', b.reaccion.y, 5);
    cerca('1 V(0)', puntoEn(datos, 0, 0).V, 5);
    cerca('1 V(2-)', puntoEn(datos, 0, 2, -1).V, 5);
    cerca('1 V(2+)', puntoEn(datos, 0, 2, 1).V, -5);
    cerca('1 M(2)', puntoEn(datos, 0, 2).M, 10);
    cerca('1 M(0)', puntoEn(datos, 0, 0).M, 0);
    cerca('1 M(4)', puntoEn(datos, 0, 4).M, 0);
}

// 2. Biapoyada L=4, q=5 uniforme: R=10/10, V de 10 a -10, Mmax=10.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0, 1, 5, 5)]);
    cerca('2 R_Ay', a.reaccion.y, 10);
    cerca('2 V(0)', puntoEn(datos, 0, 0).V, 10);
    cerca('2 V(2)', puntoEn(datos, 0, 2).V, 0);
    cerca('2 V(4)', puntoEn(datos, 0, 4).V, -10);
    cerca('2 M(2)', puntoEn(datos, 0, 2).M, 10);
    cerca('2 M(4)', puntoEn(datos, 0, 4).M, 0);
}

// 3. Biapoyada L=4, q=5 solo entre x=1 y x=2:
//    total 5 kN en x=1.5 -> R_A=3.125, R_B=1.875, M(2)=3.75.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0.25, 0.5, 5, 5)]);
    cerca('3 R_Ay', a.reaccion.y, 3.125);
    cerca('3 R_By', b.reaccion.y, 1.875);
    cerca('3 V(2)', puntoEn(datos, 0, 2).V, -1.875);
    cerca('3 V(3)', puntoEn(datos, 0, 3).V, -1.875);
    cerca('3 M(2)', puntoEn(datos, 0, 2).M, 3.75);
    cerca('3 M(4)', puntoEn(datos, 0, 4).M, 0);
}

// 4. Biapoyada L=4, triangular q=0 -> 10: total 20, R_A=20/3, R_B=40/3.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0, 1, 0, 10)]);
    cerca('4 R_Ay', a.reaccion.y, 20 / 3, 1e-9);
    cerca('4 R_By', b.reaccion.y, 40 / 3, 1e-9);
    cerca('4 M(4)', puntoEn(datos, 0, 4).M, 0, 1e-9);
    // V=0 en x = 4/sqrt(3); Mmax = 40/(9*sqrt(3)) * ... valor conocido:
    const mMax = Math.max(...datos[0].puntos.map(p => p.M));
    cerca('4 Mmax', mMax, 160 / (9 * Math.sqrt(3)), 1e-6); // q·L²/(9·√3)
}

// 5. Voladizo L=4 empotrado a la izquierda, P=10 en punta:
//    R_y=10, M empotramiento 40 (horario), M(x) de -40 a 0, V=+10.
{
    const a = nodo(0, 0, 'empotrado'), b = nodo(4, 0);
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [puntual(viga, 4, 0, 10)]);
    cerca('5 R_Ay', a.reaccion.y, 10);
    cerca('5 M_reaccion', a.reaccion.m, 40);
    cerca('5 M(0)', puntoEn(datos, 0, 0).M, -40);
    cerca('5 M(4)', puntoEn(datos, 0, 4).M, 0);
    cerca('5 V(2)', puntoEn(datos, 0, 2).V, 10);
}

// 6. Biempotrada L=4, q=5: momentos de empotramiento qL²/12 = 6.667,
//    M centro = qL²/24 = 3.333.
{
    const a = nodo(0, 0, 'empotrado'), b = nodo(4, 0, 'empotrado');
    const viga = barra(a, b);
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0, 1, 5, 5)]);
    cerca('6 M(0)', puntoEn(datos, 0, 0).M, -20 / 3, 1e-9);
    cerca('6 M(2)', puntoEn(datos, 0, 2).M, 10 / 3, 1e-9);
    cerca('6 M(4)', puntoEn(datos, 0, 4).M, -20 / 3, 1e-9);
}

// 7. Viga con rótula en el extremo izquierdo (apoyo fijo) y empotrada a la
//    derecha, q=5, L=4: R_A = 3qL/8 = 7.5, M_emp = qL²/8 = 10.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'empotrado');
    const viga = barra(a, b, { rotulaN1: true });
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0, 1, 5, 5)]);
    cerca('7 R_Ay', a.reaccion.y, 7.5, 1e-9);
    cerca('7 M(0) rotula', puntoEn(datos, 0, 0).M, 0, 1e-9);
    cerca('7 M(4)', puntoEn(datos, 0, 4).M, -10, 1e-9);
}

// 8. Barra biarticulada entre apoyos con q=5: como biapoyada, Mmax=10,
//    y no debe dar matriz singular por los giros libres.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const viga = barra(a, b, { rotulaN1: true, rotulaN2: true });
    const datos = montar([a, b], [viga], [], [distribuida(viga, 0, 1, 5, 5)]);
    cerca('8 R_Ay', a.reaccion.y, 10, 1e-9);
    cerca('8 M(2)', puntoEn(datos, 0, 2).M, 10, 1e-9);
}

// 9. Pórtico: pilar empotrado de 3 m y viga de 4 m con P=10 en el extremo
//    libre de la viga. Equilibrio global: R_y=10, momento en base=40.
{
    const base = nodo(0, 0, 'empotrado');
    const esquina = nodo(0, 3);
    const punta = nodo(4, 3);
    const pilar = barra(base, esquina);
    const viga = barra(esquina, punta);
    const datos = montar([base, esquina, punta], [pilar, viga], [puntual(viga, 4, 3, 10)]);
    cerca('9 R_y base', base.reaccion.y, 10, 1e-9);
    cerca('9 M base', base.reaccion.m, 40, 1e-6);
    cerca('9 M viga en esquina', puntoEn(datos, 1, 0).M, -40, 1e-6);
    cerca('9 M viga en punta', puntoEn(datos, 1, 4).M, 0, 1e-9);
    // Axil del pilar: compresión de 10 kN -> N = -10.
    cerca('9 N pilar', puntoEn(datos, 0, 1.5).N, -10, 1e-6);
}

// 10. Cable: viga biapoyada de 4 m con un cable vertical en el centro
//     anclado arriba; sin carga transversal sobre el cable no debe fallar
//     por el giro libre del nudo del cable. Con q=5 el cable trabaja a
//     tracción (N>0) y descarga los apoyos.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil');
    const centro = nodo(2, 0);
    const anclaje = nodo(2, 3, 'fijo');
    const viga1 = barra(a, centro);
    const viga2 = barra(centro, b);
    const cable = barra(centro, anclaje, { esCable: true });
    const datos = montar([a, b, centro, anclaje], [viga1, viga2, cable], [],
        [distribuida(viga1, 0, 1, 5, 5), distribuida(viga2, 0, 1, 5, 5)]);
    const nCable = datos[2].puntos[0].N;
    cerca('10 cable activo', cable.activoCable ? 1 : 0, 1);
    if (!(nCable > 0)) { fallos++; console.log(`FALLO 10 N cable traccion: ${nCable}`); }
    else console.log(`OK   10 N cable traccion: ${nCable.toFixed(4)}`);
    cerca('10 equilibrio vertical', a.reaccion.y + b.reaccion.y + anclaje.reaccion.y, 20, 1e-6);
}

// 11. Apoyo móvil inclinado 45°: viga horizontal apoyada en fijo a la
//     izquierda y móvil inclinado a la derecha, P=10 en el centro.
//     La reacción del móvil va en la normal (45°); equilibrio global.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0, 'movil', 45);
    const viga = barra(a, b);
    montar([a, b], [viga], [puntual(viga, 2, 0, 10)]);
    cerca('11 equilibrio Fy', a.reaccion.y + b.reaccion.y, 10, 1e-6);
    cerca('11 equilibrio Fx', a.reaccion.x + b.reaccion.x, 0, 1e-6);
    // Reacción del móvil paralela a la normal (sin45, cos45): Rx = Ry.
    cerca('11 R_movil Rx=Ry', b.reaccion.x - b.reaccion.y, 0, 1e-6);
}

// 12. Ejercicio tipo Gerber con barra inclinada biarticulada:
//     1 movil, rotula en 2 (x=4.5), apoyo fijo en 3 (x=6), rotula en 4
//     (x=12) con P=50, barra inclinada 4-5 (2 m horizontal, 4 m vertical)
//     biarticulada hasta apoyo fijo en 5. q=10 de 1 a 4.
//     A mano: tramo 1-2 biapoyado de 4.5 -> R1=22.5 y 22.5 sobre el
//     tramo principal; momentos en 3 dan componente vertical de la
//     inclinada 72.5 y R3y=75; inclinada a compresion
//     N = -72.5*sqrt(20)/4 = -81.05; R3x=36.25, R5=(-36.25, 72.5).
{
    const n1 = nodo(0, 4, 'movil');
    const n2 = nodo(4.5, 4);
    const n3 = nodo(6, 4, 'fijo');
    const n4 = nodo(12, 4);
    const n5 = nodo(14, 0, 'fijo');
    const b12 = barra(n1, n2, { rotulaN2: true });
    const b23 = barra(n2, n3);
    const b34 = barra(n3, n4);
    const b45 = barra(n4, n5, { rotulaN1: true, rotulaN2: true });
    const datos = montar([n1, n2, n3, n4, n5], [b12, b23, b34, b45],
        [puntual(b34, 12, 4, 50)],
        [distribuida(b12, 0, 1, 10, 10), distribuida(b23, 0, 1, 10, 10),
         distribuida(b34, 0, 1, 10, 10)]);
    cerca('12 R1y', n1.reaccion.y, 22.5, 1e-6);
    cerca('12 R3x', n3.reaccion.x, 36.25, 1e-6);
    cerca('12 R3y', n3.reaccion.y, 75, 1e-6);
    cerca('12 R5x', n5.reaccion.x, -36.25, 1e-6);
    cerca('12 R5y', n5.reaccion.y, 72.5, 1e-6);
    cerca('12 N inclinada', datos[3].puntos[0].N, -72.5 * Math.sqrt(20) / 4, 1e-6);
    cerca('12 M en rotula 2', puntoEn(datos, 0, 4.5).M, 0, 1e-6);
    cerca('12 M en 4', puntoEn(datos, 2, 6).M, 0, 1e-6);
}

// 13. Carga distribuida atravesando varias barras: la misma q=10 del
//     caso 12 colocada con dos clics (inicio de 1-2 a fin de 3-4) debe
//     generar tres segmentos y dar las mismas reacciones.
{
    const n1 = nodo(0, 4, 'movil');
    const n2 = nodo(4.5, 4);
    const n3 = nodo(6, 4, 'fijo');
    const n4 = nodo(12, 4);
    const n5 = nodo(14, 0, 'fijo');
    const b12 = barra(n1, n2, { rotulaN2: true });
    const b23 = barra(n2, n3);
    const b34 = barra(n3, n4);
    const b45 = barra(n4, n5, { rotulaN1: true, rotulaN2: true });
    api.nodos = [n1, n2, n3, n4, n5];
    api.barras = [b12, b23, b34, b45];
    const segs = api.segmentosDistribuida(
        { barra: b12, x: n1.x, y: n1.y, t: 0 },
        { barra: b34, x: n4.x, y: n4.y, t: 1 });
    cerca('13 segmentos', segs.length, 3);
    const dists = segs.map(seg => ({
        barra: seg.barra, p1: seg.p1, p2: seg.p2, q1: 10, q2: 10
    }));
    montar([n1, n2, n3, n4, n5], [b12, b23, b34, b45],
        [puntual(b34, 12, 4, 50)], dists);
    cerca('13 R1y', n1.reaccion.y, 22.5, 1e-6);
    cerca('13 R3y', n3.reaccion.y, 75, 1e-6);
    cerca('13 R5y', n5.reaccion.y, 72.5, 1e-6);
}

// 14. UI completa con clics simulados, como dibuja Jose su ejercicio:
//     barras 2-8, 8-14, 14-16 inclinada; nodo en 6.5 que parte la viga;
//     rotula junto a ese nodo y en ambos extremos de la inclinada;
//     q=10 de 2 a 14 atravesando tres barras; P=50 en la esquina.
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    const px = (xm, ym) => [M + xm * G, M + ym * G];
    const clic = (xm, ym) => lienzo.clic(...px(xm, ym));
    const boton = (id) => elementos[id].clic();

    boton('btn-barra');
    clic(2, 3); clic(8, 3);
    clic(8, 3); clic(14, 3);
    clic(14, 3); clic(16, 7);
    cerca('14 barras dibujadas', api.barras.length, 3);

    boton('btn-movil'); clic(2, 3);
    boton('btn-fijo'); clic(8, 3); clic(16, 7);

    boton('btn-nodo'); clic(6.5, 3);
    cerca('14 nodo parte la viga', api.barras.length, 4);

    boton('btn-rotula');
    clic(6.25, 3);            // junto al nodo de la rotula, lado izquierdo
    clic(14.2, 3.4);          // extremo superior de la inclinada
    clic(15.8, 6.6);          // extremo inferior de la inclinada
    const rotulas = api.barras.reduce((n, b) =>
        n + (b.rotulaN1 ? 1 : 0) + (b.rotulaN2 ? 1 : 0), 0);
    cerca('14 rotulas puestas', rotulas, 4); // en el nudo de 6,5 se articulan los dos lados

    boton('btn-fuerza-distribuida');
    clic(2, 3); clic(14, 3);
    elementoStub('inp-fd-q1').value = '10';
    elementoStub('inp-fd-q2').value = '10';
    boton('btn-aceptar-fd');
    cerca('14 tramos de distribuida', api.fuerzasDistribuidas.length, 3);

    boton('btn-fuerza-puntual');
    clic(14, 3);
    elementoStub('inp-fp-mag').value = '50';
    elementoStub('inp-fp-ang').value = '0';
    boton('btn-aceptar-fp');
    cerca('14 puntual puesta', api.fuerzasPuntuales.length, 1);

    boton('btn-calcular-estructura');
    const en = (xm, ym) => api.nodos.find(n =>
        Math.abs(n.x - (M + xm * G)) < 1 && Math.abs(n.y - (M + ym * G)) < 1);
    cerca('14 R1y', en(2, 3).reaccion.y, 22.5, 1e-6);
    cerca('14 R3x', en(8, 3).reaccion.x, 36.25, 1e-6);
    cerca('14 R3y', en(8, 3).reaccion.y, 75, 1e-6);
    cerca('14 R5x', en(16, 7).reaccion.x, -36.25, 1e-6);
    cerca('14 R5y', en(16, 7).reaccion.y, 72.5, 1e-6);
}

// 15. Rotula en mitad de barra: parte la barra y articula ahi (Gerber).
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    const clic = (xm, ym) => lienzo.clic(M + xm * G, M + ym * G);
    elementos['btn-barra'].clic();
    clic(2, 3); clic(8, 3);
    elementos['btn-rotula'].clic();
    clic(5, 3); // mitad de la barra
    cerca('15 barra partida en dos', api.barras.length, 2);
    cerca('15 nodo creado en el corte', api.nodos.length, 3);
    cerca('15 rotula en el corte', api.barras[0].rotulaN2 ? 1 : 0, 1);
    clic(7.75, 3); // junto al extremo derecho del segundo tramo
    cerca('15 rotula junto al extremo', api.barras[1].rotulaN2 ? 1 : 0, 1);
}

// 16. Barra de 6 m (2 a 8) y rotula a 1,5 m del extremo derecho (6,5):
//     tiene que partir ahi y articular en 6,5, no en el extremo.
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    const clic = (xm, ym) => lienzo.clic(M + xm * G, M + ym * G);
    elementos['btn-barra'].clic();
    clic(2, 3); clic(8, 3);
    elementos['btn-rotula'].clic();
    clic(6.5, 3);
    cerca('16 barra partida', api.barras.length, 2);
    const nodoRotula = api.nodos.find(n => Math.abs(n.x - (M + 6.5 * G)) < 1);
    cerca('16 nodo en 6,5', nodoRotula ? 1 : 0, 1);
    cerca('16 rotula en 6,5', api.barras[0].rotulaN2 ? 1 : 0, 1);
    cerca('16 extremo derecho sin rotula', api.barras[1].rotulaN2 ? 1 : 0, 0);
}

// 17. Ejercicio completo clicando las rotulas JUSTO en los nudos (esquina
//     e inclinada) y despiece del informe por rotulas en 3 tramos.
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    sandbox.__reporte = '';
    const clic = (xm, ym) => lienzo.clic(M + xm * G, M + ym * G);
    const boton = (id) => elementos[id].clic();
    boton('btn-barra');
    clic(2, 3); clic(8, 3);
    clic(8, 3); clic(14, 3);
    clic(14, 3); clic(16, 7);
    boton('btn-movil'); clic(2, 3);
    boton('btn-fijo'); clic(8, 3); clic(16, 7);
    boton('btn-rotula');
    clic(6.5, 3);   // rotula interna Gerber
    clic(14, 3);    // esquina: articula viga e inclinada
    clic(16, 7);    // apoyo de la inclinada
    boton('btn-fuerza-distribuida');
    clic(2, 3); clic(14, 3);
    elementoStub('inp-fd-q1').value = '10';
    elementoStub('inp-fd-q2').value = '10';
    boton('btn-aceptar-fd');
    boton('btn-fuerza-puntual');
    clic(14, 3);
    elementoStub('inp-fp-mag').value = '50';
    elementoStub('inp-fp-ang').value = '0';
    boton('btn-aceptar-fp');
    boton('btn-calcular-estructura');
    const en = (xm, ym) => api.nodos.find(n =>
        Math.abs(n.x - (M + xm * G)) < 1 && Math.abs(n.y - (M + ym * G)) < 1);
    cerca('17 R1y', en(2, 3).reaccion.y, 22.5, 1e-6);
    cerca('17 R3x', en(8, 3).reaccion.x, 36.25, 1e-6);
    cerca('17 R3y', en(8, 3).reaccion.y, 75, 1e-6);
    cerca('17 R5x', en(16, 7).reaccion.x, -36.25, 1e-6);
    cerca('17 R5y', en(16, 7).reaccion.y, 72.5, 1e-6);
    const rep = sandbox.__reporte;
    const contiene = (txt) => rep.includes(txt) ? 1 : 0;
    cerca('17 informe despiece', contiene('Despiece de la Estructura'), 1);
    cerca('17 informe tramo 3', contiene('Tramo 3'), 1);
    cerca('17 informe pasos a mano', contiene('Paso 1'), 1);
    cerca('17 informe SigmaM', contiene('ΣM = 0'), 1);
    cerca('17 informe V 22,50', contiene('22,50 kN'), 1);
    cerca('17 informe alfa', contiene('α = 63,43'), 1);
    cerca('17 informe qL/2', contiene('q · L / 2 = (10,00 · 4,50) / 2'), 1);
    cerca('17 informe comprobacion 170', contiene('170,00 kN'), 1);
    cerca('17 informe ley M tramo principal',
        contiene('M(x) = -45,00 + 37,50·x'), 1);
    cerca('17 informe qL2/8', contiene('q·L²/8'), 1);
    cerca('17 informe pasos totales',
        (rep.match(/Paso \d+ ·/g) || []).length, 7);
    cerca('17 informe sin lista de ceros',
        contiene('V ≡ 0 en toda la barra'), 1);
}

// 18. Sin rotulas: inclinada con q + viga con puntual (captura de Jose).
//     Tambien se resuelve a mano paso a paso.
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    sandbox.__reporte = '';
    const clic = (xm, ym) => lienzo.clic(M + xm * G, M + ym * G);
    const boton = (id) => elementos[id].clic();
    boton('btn-barra');
    clic(3, 11); clic(6, 5);
    clic(6, 5); clic(11, 5);
    boton('btn-movil'); clic(3, 11);
    boton('btn-fijo'); clic(6, 5);
    boton('btn-fuerza-distribuida');
    clic(3, 11); clic(6, 5);
    elementoStub('inp-fd-q1').value = '5';
    elementoStub('inp-fd-q2').value = '5';
    boton('btn-aceptar-fd');
    boton('btn-fuerza-puntual');
    clic(11, 5);
    elementoStub('inp-fp-mag').value = '10';
    elementoStub('inp-fp-ang').value = '0';
    boton('btn-aceptar-fp');
    boton('btn-calcular-estructura');
    const rep = sandbox.__reporte;
    const contiene = (txt) => rep.includes(txt) ? 1 : 0;
    cerca('18 informe resolucion a mano', contiene('Resolución paso a paso'), 1);
    cerca('18 informe 3 pasos', (rep.match(/Paso \d+ ·/g) || []).length, 3);
    cerca('18 informe sin bloque matricial', contiene('método matricial'), 0);
}

// 19. Hiperestatica: no inventa pasos, usa el bloque matricial.
{
    sandbox.__reporte = '';
    const a = nodo(0, 0, 'empotrado'), b = nodo(4, 0, 'empotrado');
    const bar = barra(a, b);
    montar([a, b], [bar], [], [distribuida(bar, 0, 1, 5, 5)]);
    const rep = sandbox.__reporte;
    cerca('19 hiperestatica sin pasos a mano',
        rep.includes('Resolución paso a paso') ? 1 : 0, 0);
    cerca('19 hiperestatica bloque matricial',
        rep.includes('método matricial') ? 1 : 0, 1);
}

// 20. Calculadora GHT: Gerber del examen y biempotrada.
{
    const poner = (emp, fijos, moviles, bielas, solidos, rigidas, articuladas) => {
        elementoStub('ght-empotramientos').value = emp;
        elementoStub('ght-fijos').value = fijos;
        elementoStub('ght-moviles').value = moviles;
        elementoStub('ght-bielas').value = bielas;
        elementoStub('ght-solidos').value = solidos;
        elementoStub('ght-rigidas').value = rigidas;
        elementoStub('ght-articuladas').value = articuladas;
        return api.calcularGHT();
    };
    const gerber = poner(0, 1, 1, 1, 2, 0, 1);
    cerca('20 Gerber CE', gerber.CE, 4);
    cerca('20 Gerber GHE', gerber.GHE, 1);
    cerca('20 Gerber GHI', gerber.GHI, -1);
    cerca('20 Gerber GHT', gerber.GHT, 0);
    cerca('20 biempotrada GHT', poner(2, 0, 0, 0, 1, 0, 0).GHT, 3);
    cerca('20 biapoyada GHT', poner(0, 1, 1, 0, 1, 0, 0).GHT, 0);
}

// 21. GHT desde el dibujo: Gerber del examen y biapoyada.
{
    const n1 = nodo(0, 4, 'movil'), n2 = nodo(4.5, 4), n3 = nodo(6, 4, 'fijo'),
          n4 = nodo(12, 4), n5 = nodo(14, 0, 'fijo');
    api.nodos = [n1, n2, n3, n4, n5];
    api.barras = [
        barra(n1, n2, { rotulaN2: true }),
        barra(n2, n3), barra(n3, n4),
        barra(n4, n5, { rotulaN1: true, rotulaN2: true })
    ];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    const g = api.calcularGHTDibujo();
    cerca('21 Gerber dibujo solidos', g.solidos, 2);
    cerca('21 Gerber dibujo articuladas', g.articuladas, 1);
    cerca('21 Gerber dibujo CE', g.CE, 4);
    cerca('21 Gerber dibujo GHT', g.GHT, 0);
    const a = nodo(0, 0, 'movil'), b = nodo(4, 0, 'fijo');
    api.nodos = [a, b]; api.barras = [barra(a, b)];
    cerca('21 biapoyada dibujo GHT', api.calcularGHTDibujo().GHT, 0);
    const c = nodo(0, 0, 'empotrado'), d = nodo(4, 0, 'empotrado');
    api.nodos = [c, d]; api.barras = [barra(c, d)];
    cerca('21 biempotrada dibujo GHT', api.calcularGHTDibujo().GHT, 3);
}

// 22. GHT dibujo sin rotula en el apoyo fijo de la inclinada (como Jose):
// debe contarla biela igual que el profesor.
{
    const n1 = nodo(0, 4, 'movil'), n2 = nodo(4.5, 4), n3 = nodo(6, 4, 'fijo'),
          n4 = nodo(12, 4), n5 = nodo(14, 0, 'fijo');
    api.nodos = [n1, n2, n3, n4, n5];
    api.barras = [
        barra(n1, n2, { rotulaN2: true }),
        barra(n2, n3), barra(n3, n4),
        barra(n4, n5, { rotulaN1: true })
    ];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    const g = api.calcularGHTDibujo();
    cerca('22 sin rotula en apoyo CE', g.CE, 4);
    cerca('22 sin rotula en apoyo solidos', g.solidos, 2);
    cerca('22 sin rotula en apoyo GHT', g.GHT, 0);
}

// 23. Portico del ejercicio de Jose: rotula en 4, q=10 de 4 a 6.
{
    const n1 = nodo(0, 0, 'fijo'), n3 = nodo(3, 4), n4 = nodo(6, 4),
          n5 = nodo(9, 4), n6 = nodo(12, 4), n2 = nodo(12, 0, 'fijo');
    const b13 = barra(n1, n3), b34 = barra(n3, n4, { rotulaN2: true }),
          b45 = barra(n4, n5, { rotulaN1: true }), b56 = barra(n5, n6),
          b52 = barra(n5, n2);
    montar([n1, n3, n4, n5, n6, n2], [b13, b34, b45, b56, b52], [],
        [distribuida(b45, 0, 1, 10, 10), distribuida(b56, 0, 1, 10, 10)]);
    cerca('23 calculado', api.ultimoCalculo ? 1 : 0, 1);
    // Variante como la dibujo Jose: viga derecha de una pieza y la pata
    // llegando a un nodo sobre la viga sin partirla.
    const m1 = nodo(0, 0, 'fijo'), m3 = nodo(3, 4), m4 = nodo(6, 4),
          m5 = nodo(9, 4), m6 = nodo(12, 4), m2 = nodo(12, 0, 'fijo');
    const c13 = barra(m1, m3), c34 = barra(m3, m4, { rotulaN2: true }),
          c46 = barra(m4, m6, { rotulaN1: true }), c52 = barra(m5, m2);
    montar([m1, m3, m4, m5, m6, m2], [c13, c34, c46, c52], [],
        [distribuida(c46, 0, 1, 10, 10)]);
    cerca('23 pata sobre viga calculado', api.ultimoCalculo ? 1 : 0, 1);
    cerca('23 viga partida en el nodo de la pata', api.barras.length, 5);
}

// 24. Viga continua con patas articuladas en el mismo nudo (ejercicio 2)
// y 25. barra curva por tres clics.
{
    const n1 = nodo(0, 0, 'fijo'), n2 = nodo(11, 0, 'fijo'), n3 = nodo(8, 6),
          n0 = nodo(0, 6), n4 = nodo(11, 6);
    const viga1 = barra(n0, n3), viga2 = barra(n3, n4),
          diag = barra(n1, n3), pata = barra(n3, n2);
    api.nodos = [n1, n2, n3, n0, n4];
    api.barras = [viga1, viga2, diag, pata];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    elementoStub('btn-rotula').clic();
    lienzo.clic(M + 8 * G, M + 2 * G);
    // Se abre la lista del nudo: marcar solo la diagonal (indice 2).
    elementoStub('rotula-nodo-2').checked = true;
    elementoStub('rotula-nodo-2').clic();
    cerca('24 viga continua sin rotula', (viga1.rotulaN2 || viga2.rotulaN1) ? 1 : 0, 0);
    cerca('24 diagonal articulada', diag.rotulaN2 ? 1 : 0, 1);
    cerca('24 pata rigida', pata.rotulaN1 ? 1 : 0, 0);
    sandbox.__reporte = '';
    montar(api.nodos, api.barras,
        [puntual(viga2, 11, 6, 100), puntual(viga2, 11, 6, 50, -90)],
        [distribuida(viga1, 0, 1, 50, 50), distribuida(viga2, 0, 1, 50, 50)]);
    cerca('24 calculado', sandbox.__reporte.includes('650') ? 1 : 0, 1);

    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    elementoStub('btn-barra-curva').clic();
    lienzo.clic(M + 1 * G, M + 8 * G);
    lienzo.clic(M + 5 * G, M + 4 * G);
    lienzo.clic(M + 2 * G, M + 5 * G);
    cerca('25 arco creado en tramos', api.barras.length >= 8 ? 1 : 0, 1);
    cerca('25 nodo de paso retirado', api.nodos.length, api.barras.length + 1);
}

// 26. Enderezado automatico: viga casi horizontal sale horizontal.
{
    api.nodos = []; api.barras = [];
    api.fuerzasPuntuales = []; api.fuerzasDistribuidas = []; api.separadores = [];
    elementoStub('btn-barra').clic();
    lienzo.clic(M + 1 * G, M + 2 * G);
    lienzo.clic(M + 12 * G, M + 2.5 * G);
    cerca('26 viga horizontal', api.barras[0].n1.y === api.barras[0].n2.y ? 1 : 0, 1);
}

// 27. Ejercicio 2 completo con Q horizontal: reacciones del profesor.
{
    const n1 = nodo(0, 0, 'fijo'), n2 = nodo(11, 0, 'fijo'), n3 = nodo(8, 6),
          n0 = nodo(0, 6), n4 = nodo(11, 6);
    const viga1 = barra(n0, n3), viga2 = barra(n3, n4),
          diag = barra(n1, n3), pata = barra(n3, n2, { rotulaN1: true });
    sandbox.__reporte = '';
    montar([n1, n2, n3, n0, n4], [viga1, viga2, diag, pata],
        [puntual(viga2, 11, 6, 100), puntual(viga2, 11, 6, 50, -90)],
        [distribuida(viga1, 0, 1, 50, 50), distribuida(viga2, 0, 1, 50, 50)]);
    const rep = sandbox.__reporte.replace(/,/g, '.');
    cerca('27 H1 profesor', rep.includes('151.14') ? 1 : 0, 1);
    cerca('27 V1 profesor', rep.includes('247.73') || rep.includes('247.72') ? 1 : 0, 1);
    cerca('27 H2 profesor', rep.includes('201.14') ? 1 : 0, 1);
    cerca('27 V2 profesor', rep.includes('402.27') ? 1 : 0, 1);
}

// 28. Ejercicio 2 como en el examen: sin viga a la izquierda, q recta
// horizontal por metro de proyeccion sobre la diagonal y la viga.
{
    const n1 = nodo(0, 0, 'fijo'), n2 = nodo(11, 0, 'fijo'), n3 = nodo(8, 6),
          n4 = nodo(11, 6);
    const diag = barra(n1, n3), viga = barra(n3, n4),
          pata = barra(n3, n2, { rotulaN1: true });
    const qDiag = distribuida(diag, 0, 1, 50, 50); qDiag.proyeccionHorizontal = true;
    const qViga = distribuida(viga, 0, 1, 50, 50); qViga.proyeccionHorizontal = true;
    sandbox.__reporte = '';
    montar([n1, n2, n3, n4], [diag, viga, pata],
        [puntual(viga, 11, 6, 100), puntual(viga, 11, 6, 50, -90)],
        [qDiag, qViga]);
    const rep = sandbox.__reporte.replace(/,/g, '.');
    cerca('28 H1 profesor', rep.includes('151.14') ? 1 : 0, 1);
    cerca('28 V1 profesor', rep.includes('247.73') || rep.includes('247.72') ? 1 : 0, 1);
    cerca('28 H2 profesor', rep.includes('201.14') ? 1 : 0, 1);
    cerca('28 V2 profesor', rep.includes('402.27') ? 1 : 0, 1);
    cerca('28 despiece sin aviso', rep.includes('300.000') ? 0 : 1, 1);
}

// 29. Arrastrar para seleccionar y Supr; borrar todo.
{
    const a = nodo(0, 0, 'fijo'), b = nodo(4, 0), c = nodo(8, 0, 'fijo');
    const b1 = barra(a, b), b2 = barra(b, c);
    api.nodos = [a, b, c]; api.barras = [b1, b2];
    api.fuerzasPuntuales = [puntual(b1, 2, 0, 10)];
    api.fuerzasDistribuidas = [distribuida(b2, 0, 1, 5, 5)];
    api.separadores = [];
    elementoStub('btn-seleccionar').clic();
    lienzo.raton('mousedown', M - 10, M + 7 * G);
    lienzo.raton('mousemove', M + 5 * G, M + 9 * G);
    lienzo.raton('mouseup', M + 5 * G, M + 9 * G);
    sandbox.__teclas.keydown({ key: 'Delete', target: { tagName: 'BODY' } });
    cerca('29 quedan nodos fuera del rectangulo', api.nodos.length, 1);
    cerca('29 barras borradas', api.barras.length, 0);
    cerca('29 fuerzas borradas', api.fuerzasPuntuales.length + api.fuerzasDistribuidas.length, 0);
    elementoStub('btn-borrar-todo').clic();
    elementoStub('btn-borrar-todo').clic();
    cerca('29 borrar todo', api.nodos.length, 0);
}

console.log(fallos === 0 ? '\nTodos los casos pasan.' : `\n${fallos} fallo(s).`);
process.exit(fallos === 0 ? 0 : 1);
