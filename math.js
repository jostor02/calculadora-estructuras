// =============================================================================
//   MATH.JS — LIBRERÍA DE CÁLCULOS MATEMÁTICOS Y FÍSICOS DE INGENIERÍA
//   ESTRUCTURAL, MECÁNICA DE SÓLIDOS Y ANÁLISIS NUMÉRICO
// =============================================================================
//
//  Índice de contenidos:
//    1.  Álgebra lineal y utilidades matriciales/vectoriales
//    2.  Resolución de sistemas de ecuaciones lineales (directos e iterativos)
//    3.  Interpolación, ajuste de curvas y regresión
//    4.  Integración y derivación numérica
//    5.  Base de datos de propiedades de materiales
//    6.  Propiedades geométricas de secciones transversales
//    7.  Estática de vigas: reacciones, leyes de esfuerzos (V, M) y momentos
//        de empotramiento perfecto
//    8.  Deflexiones y giros en vigas (doble integración / fórmulas clásicas)
//    9.  Método de la rigidez: elementos barra y viga-columna 2D (incluye
//        rótulas, cables y verificación de equilibrio numérico)
//    10. Análisis de cerchas (celosías) articuladas
//    11. Resistencia de materiales: esfuerzos, círculo de Mohr, Von Mises
//    12. Pandeo y estabilidad de elementos comprimidos
//    13. Dinámica estructural básica (1 GDL)
//    14. Conversión de unidades de ingeniería
//    15. Combinaciones de acciones (ELU / ELS simplificadas)
//
//  NOTA IMPORTANTE: los valores de la base de datos de materiales (sección 5)
//  son valores orientativos habituales en bibliografía técnica y normativa
//  (Eurocódigo / CTE / ASCE, entre otras). Antes de usarlos en un proyecto
//  real, deben verificarse siempre contra la normativa vigente aplicable y
//  contra la ficha técnica del fabricante del material concreto empleado.
// =============================================================================


// #############################################################################
// # 1. ÁLGEBRA LINEAL Y UTILIDADES MATRICIALES/VECTORIALES
// #############################################################################

// Crea una matriz de dimensiones filas x columnas llena de ceros.
// Se mantiene la implementación original basada en Float64Array por eficiencia
// de acceso y precisión numérica en operaciones masivas (ensamblaje de K, etc).
function matrizCeros(filas, columnas) {
    return Array.from({ length: filas }, () => new Float64Array(columnas));
}

// Crea la matriz identidad de tamaño n x n.
function matrizIdentidad(n) {
    let I = matrizCeros(n, n);
    for (let i = 0; i < n; i++) I[i][i] = 1;
    return I;
}

// Devuelve una copia profunda (independiente) de una matriz.
function clonarMatriz(M) {
    return M.map(fila => Float64Array.from(fila));
}

// Traspone una matriz m x n, devolviendo una n x m.
function transponerMatriz(M) {
    let filas = M.length, columnas = M[0].length;
    let T = matrizCeros(columnas, filas);
    for (let i = 0; i < filas; i++)
        for (let j = 0; j < columnas; j++)
            T[j][i] = M[i][j];
    return T;
}

// Suma de dos matrices de igual tamaño.
function sumarMatrices(A, B) {
    return A.map((fila, i) => fila.map((v, j) => v + B[i][j]));
}

// Resta de dos matrices de igual tamaño (A - B).
function restarMatrices(A, B) {
    return A.map((fila, i) => fila.map((v, j) => v - B[i][j]));
}

// Multiplica una matriz por un escalar.
function escalarMatriz(M, k) {
    return M.map(fila => fila.map(v => v * k));
}

// Producto matricial A (m x n) * B (n x p) => resultado (m x p).
function multiplicarMatrices(A, B) {
    let m = A.length, n = B.length, p = B[0].length;
    let R = matrizCeros(m, p);
    for (let i = 0; i < m; i++) {
        for (let k = 0; k < n; k++) {
            let aik = A[i][k];
            if (aik === 0) continue;
            for (let j = 0; j < p; j++) {
                R[i][j] += aik * B[k][j];
            }
        }
    }
    return R;
}

// Producto de una matriz A (m x n) por un vector v (n) => vector (m).
function multiplicarMatrizVector(A, v) {
    return A.map(fila => fila.reduce((acc, val, j) => acc + val * v[j], 0));
}

// Producto escalar (punto) entre dos vectores.
function productoPunto(u, v) {
    return u.reduce((acc, val, i) => acc + val * v[i], 0);
}

// Producto vectorial (cruz) entre dos vectores 3D.
function productoCruz(u, v) {
    return [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0]
    ];
}

// Norma de un vector. tipo: 'L1' (manhattan), 'L2' (euclídea, por defecto) o 'Linf' (máximo).
function normaVector(v, tipo = 'L2') {
    if (tipo === 'L1') return v.reduce((acc, x) => acc + Math.abs(x), 0);
    if (tipo === 'Linf') return v.reduce((acc, x) => Math.max(acc, Math.abs(x)), 0);
    return Math.sqrt(v.reduce((acc, x) => acc + x * x, 0));
}

// Traza de una matriz cuadrada (suma de la diagonal principal).
function trazaMatriz(M) {
    let t = 0;
    for (let i = 0; i < M.length; i++) t += M[i][i];
    return t;
}

// Determinante de una matriz cuadrada mediante eliminación gaussiana con
// pivoteo parcial (mucho más estable y eficiente que la expansión por
// cofactores para matrices de tamaño moderado/grande, O(n^3) frente a O(n!)).
function determinante(M) {
    let n = M.length;
    let A = M.map(fila => Float64Array.from(fila));
    let det = 1;
    for (let i = 0; i < n; i++) {
        let maxEl = Math.abs(A[i][i]), maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > maxEl) { maxEl = Math.abs(A[k][i]); maxRow = k; }
        }
        if (maxEl < 1e-13) return 0; // matriz singular
        if (maxRow !== i) {
            let tmp = A[maxRow]; A[maxRow] = A[i]; A[i] = tmp;
            det *= -1;
        }
        det *= A[i][i];
        for (let k = i + 1; k < n; k++) {
            let c = A[k][i] / A[i][i];
            for (let j = i; j < n; j++) A[k][j] -= c * A[i][j];
        }
    }
    return det;
}

// Inversa de una matriz cuadrada mediante Gauss-Jordan con pivoteo parcial.
// Devuelve null si la matriz es singular (no invertible).
function inversaMatriz(M) {
    let n = M.length;
    let A = M.map(fila => Float64Array.from(fila));
    let I = matrizIdentidad(n);

    for (let i = 0; i < n; i++) {
        let maxEl = Math.abs(A[i][i]), maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > maxEl) { maxEl = Math.abs(A[k][i]); maxRow = k; }
        }
        if (maxEl < 1e-13) return null;
        if (maxRow !== i) {
            let tmpA = A[maxRow]; A[maxRow] = A[i]; A[i] = tmpA;
            let tmpI = I[maxRow]; I[maxRow] = I[i]; I[i] = tmpI;
        }
        let piv = A[i][i];
        for (let j = 0; j < n; j++) { A[i][j] /= piv; I[i][j] /= piv; }
        for (let k = 0; k < n; k++) {
            if (k === i) continue;
            let factor = A[k][i];
            if (factor === 0) continue;
            for (let j = 0; j < n; j++) {
                A[k][j] -= factor * A[i][j];
                I[k][j] -= factor * I[i][j];
            }
        }
    }
    return I.map(fila => Array.from(fila));
}


// #############################################################################
// # 2. RESOLUCIÓN DE SISTEMAS DE ECUACIONES LINEALES
// #############################################################################

// Resuelve un sistema de ecuaciones lineales A * x = B usando Eliminación de
// Gauss con pivoteo parcial. Implementación de referencia, optimizada con
// Typed Arrays (Float64Array) para máxima precisión y rendimiento.
function resolverSistema(A, B) {
    let n = B.length;

    let a = A.map(row => new Float64Array(row));
    let b = new Float64Array(B);

    for (let i = 0; i < n; i++) {
        let maxEl = Math.abs(a[i][i]);
        let maxRow = i;
        for (let k = i + 1; k < n; k++) {
            if (Math.abs(a[k][i]) > maxEl) {
                maxEl = Math.abs(a[k][i]);
                maxRow = k;
            }
        }

        if (maxRow !== i) {
            let tmpA = a[maxRow];
            a[maxRow] = a[i];
            a[i] = tmpA;

            let tmpB = b[maxRow];
            b[maxRow] = b[i];
            b[i] = tmpB;
        }

        if (Math.abs(a[i][i]) < 1e-11) {
            console.error("Matriz singular detectada en el Grado de Libertad: " + i + ". La estructura es inestable.");
            return null;
        }

        for (let k = i + 1; k < n; k++) {
            let c = -a[k][i] / a[i][i];
            for (let j = i; j < n; j++) {
                if (i === j) {
                    a[k][j] = 0;
                } else {
                    a[k][j] += c * a[i][j];
                }
            }
            b[k] += c * b[i];
        }
    }

    let x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
        x[i] = b[i] / a[i][i];
        for (let k = i - 1; k >= 0; k--) {
            b[k] -= a[k][i] * x[i];
        }
    }

    return Array.from(x);
}

// Descomposición LU de Doolittle (A = L * U) sin pivoteo. Útil cuando se debe
// resolver el mismo sistema A*x=b para múltiples vectores b distintos, ya
// que la descomposición se calcula una única vez (coste O(n^3)) y cada
// resolución posterior es O(n^2).
function descomposicionLU(A) {
    let n = A.length;
    let L = matrizIdentidad(n);
    let U = matrizCeros(n, n);

    for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
            let suma = 0;
            for (let k = 0; k < i; k++) suma += L[i][k] * U[k][j];
            U[i][j] = A[i][j] - suma;
        }
        for (let j = i + 1; j < n; j++) {
            let suma = 0;
            for (let k = 0; k < i; k++) suma += L[j][k] * U[k][i];
            if (Math.abs(U[i][i]) < 1e-13) return null; // requiere pivoteo
            L[j][i] = (A[j][i] - suma) / U[i][i];
        }
    }
    return { L, U };
}

// Resuelve A*x=b reutilizando una descomposición LU ya calculada mediante
// sustitución directa (Ly=b) seguida de sustitución inversa (Ux=y).
function resolverConLU(LU, b) {
    let { L, U } = LU;
    let n = b.length;
    let y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
        let suma = 0;
        for (let k = 0; k < i; k++) suma += L[i][k] * y[k];
        y[i] = b[i] - suma;
    }
    let x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
        let suma = 0;
        for (let k = i + 1; k < n; k++) suma += U[i][k] * x[k];
        x[i] = (y[i] - suma) / U[i][i];
    }
    return x;
}

// Método iterativo de Jacobi para sistemas grandes y diagonalmente dominantes.
// Devuelve la solución aproximada tras convergencia (o null si no converge
// dentro del número máximo de iteraciones).
function resolverJacobi(A, b, tolerancia = 1e-9, maxIteraciones = 1000) {
    let n = b.length;
    let x = new Array(n).fill(0);
    for (let it = 0; it < maxIteraciones; it++) {
        let xNuevo = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
            let suma = 0;
            for (let j = 0; j < n; j++) if (j !== i) suma += A[i][j] * x[j];
            xNuevo[i] = (b[i] - suma) / A[i][i];
        }
        let error = normaVector(xNuevo.map((v, i) => v - x[i]));
        x = xNuevo;
        if (error < tolerancia) return x;
    }
    return null;
}

// Método iterativo de Gauss-Seidel (converge generalmente más rápido que
// Jacobi al usar los valores ya actualizados dentro de la misma iteración).
function resolverGaussSeidel(A, b, tolerancia = 1e-9, maxIteraciones = 1000) {
    let n = b.length;
    let x = new Array(n).fill(0);
    for (let it = 0; it < maxIteraciones; it++) {
        let errorMax = 0;
        for (let i = 0; i < n; i++) {
            let suma = 0;
            for (let j = 0; j < n; j++) if (j !== i) suma += A[i][j] * x[j];
            let nuevoValor = (b[i] - suma) / A[i][i];
            errorMax = Math.max(errorMax, Math.abs(nuevoValor - x[i]));
            x[i] = nuevoValor;
        }
        if (errorMax < tolerancia) return x;
    }
    return null;
}

// Estima el número de condición de una matriz mediante normas matriciales
// (norma infinito): cond(A) = ||A||_inf * ||A^-1||_inf.
// Un número de condición elevado (>>1) indica que el sistema es sensible a
// pequeños errores numéricos (matriz "mal condicionada").
function numeroCondicion(A) {
    let Ainv = inversaMatriz(A);
    if (!Ainv) return Infinity;
    const normaInfMatriz = (M) => Math.max(...M.map(fila => fila.reduce((s, v) => s + Math.abs(v), 0)));
    return normaInfMatriz(A) * normaInfMatriz(Ainv);
}


// #############################################################################
// # 3. INTERPOLACIÓN, AJUSTE DE CURVAS Y REGRESIÓN
// #############################################################################

// Interpolación lineal simple entre dos puntos conocidos (x0,y0) y (x1,y1),
// evaluada en el punto x.
function interpolacionLineal(x, x0, y0, x1, y1) {
    if (x1 === x0) return y0;
    return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

// Interpolación polinómica de Lagrange a partir de un conjunto de puntos
// (puntos = [[x0,y0], [x1,y1], ...]), evaluada en x.
function interpolacionLagrange(puntos, x) {
    let resultado = 0;
    for (let i = 0; i < puntos.length; i++) {
        let [xi, yi] = puntos[i];
        let termino = yi;
        for (let j = 0; j < puntos.length; j++) {
            if (j === i) continue;
            let [xj] = puntos[j];
            termino *= (x - xj) / (xi - xj);
        }
        resultado += termino;
    }
    return resultado;
}

// Regresión lineal por mínimos cuadrados: ajusta y = m*x + b a un conjunto de
// puntos [[x0,y0], [x1,y1], ...]. Devuelve la pendiente, ordenada en el
// origen y el coeficiente de determinación R².
function regresionLinealMinimosCuadrados(puntos) {
    let n = puntos.length;
    let sumaX = 0, sumaY = 0, sumaXY = 0, sumaX2 = 0, sumaY2 = 0;
    puntos.forEach(([x, y]) => {
        sumaX += x; sumaY += y; sumaXY += x * y; sumaX2 += x * x; sumaY2 += y * y;
    });
    let m = (n * sumaXY - sumaX * sumaY) / (n * sumaX2 - sumaX * sumaX);
    let b = (sumaY - m * sumaX) / n;
    let mediaY = sumaY / n;
    let ssTot = puntos.reduce((acc, [, y]) => acc + (y - mediaY) ** 2, 0);
    let ssRes = puntos.reduce((acc, [x, y]) => acc + (y - (m * x + b)) ** 2, 0);
    let r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    return { pendiente: m, ordenadaOrigen: b, r2: r2 };
}


// #############################################################################
// # 4. INTEGRACIÓN Y DERIVACIÓN NUMÉRICA
// #############################################################################

// Integración numérica por la regla del trapecio de una función f entre
// los límites a y b, dividiendo el intervalo en n subintervalos.
function integralTrapecio(f, a, b, n = 1000) {
    let h = (b - a) / n;
    let suma = (f(a) + f(b)) / 2;
    for (let i = 1; i < n; i++) suma += f(a + i * h);
    return suma * h;
}

// Integración numérica por la regla de Simpson (más precisa que el trapecio
// para funciones suaves). n debe ser par.
function integralSimpson(f, a, b, n = 1000) {
    if (n % 2 !== 0) n++;
    let h = (b - a) / n;
    let suma = f(a) + f(b);
    for (let i = 1; i < n; i++) {
        suma += f(a + i * h) * (i % 2 === 0 ? 2 : 4);
    }
    return (suma * h) / 3;
}

// Derivada numérica mediante diferencias finitas centradas (más precisa que
// la diferencia hacia adelante/atrás, error de orden O(h²)).
function derivadaNumerica(f, x, h = 1e-6) {
    return (f(x + h) - f(x - h)) / (2 * h);
}

// Derivada segunda numérica mediante diferencias finitas centradas.
function derivadaSegundaNumerica(f, x, h = 1e-4) {
    return (f(x + h) - 2 * f(x) + f(x - h)) / (h * h);
}


// #############################################################################
// # 5. BASE DE DATOS DE PROPIEDADES DE MATERIALES
// #############################################################################
// Valores orientativos de referencia técnica habitual. E y resistencias en
// MPa, densidad en kg/m³. Verificar siempre contra normativa y fabricante.

const BASE_DATOS_MATERIALES = {
    acero_s275: {
        nombre: "Acero estructural S275 (~A36)",
        modeloElasticidad_E: 210000,      // MPa
        moduloCortante_G: 81000,          // MPa
        limiteElastico_fy: 275,           // MPa
        resistenciaUltima_fu: 430,        // MPa
        densidad: 7850,                   // kg/m³
        coefPoisson: 0.30,
        coefDilatacionTermica: 1.2e-5     // 1/°C
    },
    acero_s355: {
        nombre: "Acero estructural S355",
        modeloElasticidad_E: 210000,
        moduloCortante_G: 81000,
        limiteElastico_fy: 355,
        resistenciaUltima_fu: 470,
        densidad: 7850,
        coefPoisson: 0.30,
        coefDilatacionTermica: 1.2e-5
    },
    hormigon_ha25: {
        nombre: "Hormigón armado HA-25 (fck=25 MPa)",
        modeloElasticidad_E: 27000,        // MPa (Ecm aprox., valor medio orientativo)
        limiteElastico_fy: null,
        resistenciaCaracteristica_fck: 25, // MPa
        densidad: 2500,
        coefPoisson: 0.20,
        coefDilatacionTermica: 1.0e-5
    },
    hormigon_ha30: {
        nombre: "Hormigón armado HA-30 (fck=30 MPa)",
        modeloElasticidad_E: 28500,
        resistenciaCaracteristica_fck: 30,
        densidad: 2500,
        coefPoisson: 0.20,
        coefDilatacionTermica: 1.0e-5
    },
    aluminio_6061_t6: {
        nombre: "Aluminio 6061-T6",
        modeloElasticidad_E: 69000,
        moduloCortante_G: 26000,
        limiteElastico_fy: 276,
        resistenciaUltima_fu: 310,
        densidad: 2700,
        coefPoisson: 0.33,
        coefDilatacionTermica: 2.3e-5
    },
    madera_c24: {
        nombre: "Madera aserrada clase resistente C24",
        modeloElasticidad_E: 11000,        // MPa (E0,mean orientativo)
        limiteElastico_fy: 24,             // MPa (resistencia a flexión característica)
        densidad: 420,
        coefPoisson: 0.30,
        coefDilatacionTermica: 5.0e-6
    },
    fundicion_gris: {
        nombre: "Fundición gris (hierro fundido)",
        modeloElasticidad_E: 110000,
        limiteElastico_fy: null,
        resistenciaUltima_fu: 200,
        densidad: 7200,
        coefPoisson: 0.26,
        coefDilatacionTermica: 1.05e-5
    }
};

// Devuelve la ficha de un material de la base de datos por su clave.
function obtenerMaterial(clave) {
    return BASE_DATOS_MATERIALES[clave] || null;
}


// #############################################################################
// # 6. PROPIEDADES GEOMÉTRICAS DE SECCIONES TRANSVERSALES
// #############################################################################
// Todas las funciones devuelven: área (A), momento de inercia respecto al eje
// centroidal fuerte (I), módulo resistente elástico (W = I / y_max) y radio de
// giro (r = sqrt(I/A)). Unidades coherentes con las de entrada (p.ej. si b, h
// están en metros, A sale en m², I en m⁴).

function seccionRectangular(base, altura) {
    let A = base * altura;
    let I = (base * altura ** 3) / 12;
    let W = I / (altura / 2);
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

function seccionCircularMaciza(diametro) {
    let A = (Math.PI * diametro ** 2) / 4;
    let I = (Math.PI * diametro ** 4) / 64;
    let W = I / (diametro / 2);
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

function seccionCircularHueca(diametroExterior, diametroInterior) {
    let A = (Math.PI * (diametroExterior ** 2 - diametroInterior ** 2)) / 4;
    let I = (Math.PI * (diametroExterior ** 4 - diametroInterior ** 4)) / 64;
    let W = I / (diametroExterior / 2);
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

// Sección triangular (base, altura), inercia respecto al eje centroidal
// paralelo a la base.
function seccionTriangular(base, altura) {
    let A = (base * altura) / 2;
    let I = (base * altura ** 3) / 36;
    let yMax = (2 / 3) * altura; // fibra más alejada del centroide
    let W = I / yMax;
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

// Sección tubular rectangular (perfil hueco), dimensiones exteriores B x H
// y espesor de pared t constante.
function seccionTubularRectangular(B, H, t) {
    let b = B - 2 * t, h = H - 2 * t;
    let A = B * H - b * h;
    let I = (B * H ** 3 - b * h ** 3) / 12;
    let W = I / (H / 2);
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

// Perfil doble T (I) simplificado a partir de las dimensiones básicas: ancho
// de ala (b), altura total (h), espesor de ala (tf) y espesor de alma (tw).
// No incluye el efecto de los radios de acuerdo (aproximación habitual y
// conservadora en predimensionamiento).
function seccionPerfilI(b, h, tf, tw) {
    let A = 2 * b * tf + (h - 2 * tf) * tw;
    let I = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12;
    let W = I / (h / 2);
    let r = Math.sqrt(I / A);
    return { area: A, inercia: I, moduloResistente: W, radioGiro: r };
}

// Teorema de Steiner (ejes paralelos): traslada un momento de inercia
// centroidal I0 a un eje paralelo situado a una distancia "d".
function teoremaSteiner(I0, area, distancia) {
    return I0 + area * distancia ** 2;
}


// #############################################################################
// # 7. ESTÁTICA DE VIGAS: REACCIONES, LEYES DE ESFUERZOS Y MOMENTOS DE
// #    EMPOTRAMIENTO PERFECTO
// #############################################################################

// --- 7.1 Viga simplemente apoyada (biapoyada) ---

// Reacciones de una viga biapoyada de luz L sometida a una carga puntual P
// situada a una distancia "a" del apoyo izquierdo (b = L - a).
function reaccionesVigaBiapoyadaCargaPuntual(L, P, a) {
    let b = L - a;
    let R1 = (P * b) / L; // reacción en el apoyo izquierdo
    let R2 = (P * a) / L; // reacción en el apoyo derecho
    let momentoMaximo = (P * a * b) / L; // bajo el punto de aplicación
    return { R1, R2, momentoMaximo, posicionMomentoMaximo: a };
}

// Reacciones de una viga biapoyada de luz L sometida a una carga uniformemente
// distribuida (UDL) de valor q (fuerza/longitud) en toda su longitud.
function reaccionesVigaBiapoyadaCargaUniforme(L, q) {
    let R1 = (q * L) / 2;
    let R2 = (q * L) / 2;
    let momentoMaximo = (q * L * L) / 8; // en el centro de vano
    return { R1, R2, momentoMaximo, posicionMomentoMaximo: L / 2 };
}

// Reacciones de una viga biapoyada con carga trapezoidal (q1 en x=0, q2 en
// x=L), integrando la resultante equivalente y su posición mediante el
// centroide del trapecio de cargas.
function reaccionesVigaBiapoyadaCargaTrapezoidal(L, q1, q2) {
    let resultante = ((q1 + q2) / 2) * L;
    // Distancia del centroide del trapecio de carga medida desde x=0
    let xCentroide = q1 === q2
        ? L / 2
        : (L * (q1 + 2 * q2)) / (3 * (q1 + q2));
    let R2 = (resultante * xCentroide) / L;
    let R1 = resultante - R2;
    return { R1, R2, resultante, posicionResultante: xCentroide };
}

// Reacciones de una viga biapoyada sometida a un momento puntual M0 aplicado
// a una distancia "a" del apoyo izquierdo.
function reaccionesVigaBiapoyadaMomentoPuntual(L, M0, a) {
    let R1 = -M0 / L;
    let R2 = M0 / L;
    return { R1, R2 };
}

// --- 7.2 Viga en voladizo (empotrada en un extremo, libre en el otro) ---

// Reacciones de una viga en voladizo (empotramiento en x=0) con carga
// puntual P en el extremo libre (x = L).
function reaccionesVoladizoCargaPuntualExtremo(L, P) {
    return { reaccionVertical: P, momentoEmpotramiento: P * L };
}

// Reacciones de una viga en voladizo con carga puntual P a una distancia
// "a" del empotramiento (0 <= a <= L).
function reaccionesVoladizoCargaPuntual(P, a) {
    return { reaccionVertical: P, momentoEmpotramiento: P * a };
}

// Reacciones de una viga en voladizo con carga uniformemente distribuida q
// en toda su longitud L.
function reaccionesVoladizoCargaUniforme(L, q) {
    let reaccionVertical = q * L;
    let momentoEmpotramiento = (q * L * L) / 2;
    return { reaccionVertical, momentoEmpotramiento };
}

// --- 7.3 Momentos de empotramiento perfecto (viga biempotrada), usados en el
//         método de la rigidez y en el análisis por el método de Cross ---

// Momentos y cortantes de empotramiento perfecto para una viga biempotrada
// de longitud L con una carga puntual P a distancia "a" del extremo 1
// (b = L - a). Convenio de signos: M1 negativo (hogging) en el extremo 1,
// M2 positivo en el extremo 2, coherente con el resto de esta librería.
function empotramientoPerfectoCargaPuntual(L, P, a) {
    let b = L - a;
    let M1 = -(P * a * b * b) / (L * L);
    let M2 = (P * a * a * b) / (L * L);
    let V1 = (P * b * b * (3 * a + b)) / (L ** 3);
    let V2 = (P * a * a * (a + 3 * b)) / (L ** 3);
    return { M1, M2, V1, V2 };
}

// Momentos y cortantes de empotramiento perfecto para una viga biempotrada
// con carga uniformemente distribuida q en toda su longitud L.
function empotramientoPerfectoCargaUniforme(L, q) {
    let M1 = -(q * L * L) / 12;
    let M2 = (q * L * L) / 12;
    let V1 = (q * L) / 2;
    let V2 = (q * L) / 2;
    return { M1, M2, V1, V2 };
}

// Momentos de empotramiento perfecto para una viga articulada en el extremo 1
// (rótula) y empotrada en el extremo 2, con carga puntual P a distancia "a".
function empotramientoArticuladoExtremo1CargaPuntual(L, P, a) {
    let b = L - a;
    let M2 = (P * a * b * (L + a)) / (2 * L * L);
    let V1 = (P * b * b * (a + 2 * L)) / (2 * L ** 3);
    let V2 = (P * a * (3 * L * L - a * a)) / (2 * L ** 3);
    return { M1: 0, M2, V1, V2 };
}

// Momentos de empotramiento perfecto para una viga empotrada en el extremo 1
// y articulada en el extremo 2 (rótula), con carga puntual P a distancia "a".
function empotramientoArticuladoExtremo2CargaPuntual(L, P, a) {
    let b = L - a;
    let M1 = -(P * a * b * (L + b)) / (2 * L * L);
    let V1 = (P * b * (3 * L * L - b * b)) / (2 * L ** 3);
    let V2 = (P * a * a * (b + 2 * L)) / (2 * L ** 3);
    return { M1, M2: 0, V1, V2 };
}

// --- 7.4 Leyes de esfuerzos (cortante y momento flector) ---

// Genera funciones V(x) y M(x) (cortante y momento flector) para una viga
// biapoyada de luz L, a partir de una lista de cargas puntuales
// [{ posicion, magnitud }] y reparto uniforme opcional {q}. Devuelve
// funciones evaluables en cualquier x, útiles para trazar diagramas.
function generarLeyesEsfuerzosVigaBiapoyada(L, cargasPuntuales = [], cargaUniforme = 0) {
    // Reacciones totales por superposición
    let R1 = (cargaUniforme * L) / 2;
    let R2 = (cargaUniforme * L) / 2;
    cargasPuntuales.forEach(({ posicion, magnitud }) => {
        let b = L - posicion;
        R1 += (magnitud * b) / L;
        R2 += (magnitud * posicion) / L;
    });

    function cortante(x) {
        let V = R1 - cargaUniforme * x;
        cargasPuntuales.forEach(({ posicion, magnitud }) => {
            if (x >= posicion) V -= magnitud;
        });
        return V;
    }

    function momentoFlector(x) {
        let M = R1 * x - (cargaUniforme * x * x) / 2;
        cargasPuntuales.forEach(({ posicion, magnitud }) => {
            if (x >= posicion) M -= magnitud * (x - posicion);
        });
        return M;
    }

    return { R1, R2, cortante, momentoFlector };
}

// Discretiza las leyes de esfuerzos V(x) y M(x) en "nPuntos" a lo largo de
// la longitud L, devolviendo un array de muestras listo para representar en
// un gráfico (p.ej. con un canvas o una librería de gráficos).
function discretizarDiagrama(funcion, L, nPuntos = 100) {
    let puntos = [];
    for (let i = 0; i <= nPuntos; i++) {
        let x = (i / nPuntos) * L;
        puntos.push({ x: x, valor: funcion(x) });
    }
    return puntos;
}


// #############################################################################
// # 8. DEFLEXIONES Y GIROS EN VIGAS (fórmulas clásicas de Resistencia de
// #    Materiales, equivalentes al método de doble integración)
// #############################################################################
// E = módulo de elasticidad del material, I = inercia de la sección. Todas
// las unidades deben ser coherentes (Sistema Internacional recomendado).

// Viga biapoyada, carga puntual P en el centro de vano: flecha máxima (en el
// centro) y giro máximo en los apoyos.
function deflexionVigaBiapoyadaCargaCentrada(L, P, E, I) {
    let flechaMaxima = (P * L ** 3) / (48 * E * I);
    let giroApoyos = (P * L * L) / (16 * E * I);
    return { flechaMaxima, giroApoyos };
}

// Viga biapoyada, carga puntual P a distancia "a" del apoyo 1 (b = L - a):
// flecha bajo el punto de aplicación de la carga.
function deflexionVigaBiapoyadaCargaPuntual(L, P, a, E, I) {
    let b = L - a;
    let flechaEnCarga = (P * a * a * b * b) / (3 * E * I * L);
    return { flechaEnCarga };
}

// Viga biapoyada con carga uniformemente distribuida q: flecha máxima (en
// el centro de vano) y giro máximo en los apoyos.
function deflexionVigaBiapoyadaCargaUniforme(L, q, E, I) {
    let flechaMaxima = (5 * q * L ** 4) / (384 * E * I);
    let giroApoyos = (q * L ** 3) / (24 * E * I);
    return { flechaMaxima, giroApoyos };
}

// Viga en voladizo con carga puntual P en el extremo libre: flecha y giro
// máximos, ambos en el extremo libre.
function deflexionVoladizoCargaPuntualExtremo(L, P, E, I) {
    let flechaMaxima = (P * L ** 3) / (3 * E * I);
    let giroMaximo = (P * L * L) / (2 * E * I);
    return { flechaMaxima, giroMaximo };
}

// Viga en voladizo con carga uniformemente distribuida q: flecha y giro
// máximos, ambos en el extremo libre.
function deflexionVoladizoCargaUniforme(L, q, E, I) {
    let flechaMaxima = (q * L ** 4) / (8 * E * I);
    let giroMaximo = (q * L ** 3) / (6 * E * I);
    return { flechaMaxima, giroMaximo };
}

// Método de la doble integración numérica: dada la ley de momentos M(x) de
// una viga, obtiene giro θ(x) y flecha y(x) integrando dos veces M(x)/(E·I)
// mediante la regla de Simpson, con las condiciones de contorno de una viga
// biapoyada (y(0) = 0, y(L) = 0) resueltas por superposición lineal.
function deflexionPorDobleIntegracion(momentoFlector, L, E, I, nPuntos = 200) {
    let h = L / nPuntos;
    let curvatura = (x) => momentoFlector(x) / (E * I);

    // Integración acumulada (regla del trapecio compuesta) para giro relativo
    let theta = [0];
    for (let i = 1; i <= nPuntos; i++) {
        let x0 = (i - 1) * h, x1 = i * h;
        theta.push(theta[i - 1] + ((curvatura(x0) + curvatura(x1)) / 2) * h);
    }
    // Integración acumulada del giro para obtener la flecha relativa
    let flecha = [0];
    for (let i = 1; i <= nPuntos; i++) {
        flecha.push(flecha[i - 1] + ((theta[i - 1] + theta[i]) / 2) * h);
    }
    // Corrección lineal para imponer flecha nula en ambos apoyos (y(0)=y(L)=0)
    let correccionPendiente = flecha[nPuntos] / L;
    let resultado = [];
    for (let i = 0; i <= nPuntos; i++) {
        let x = i * h;
        resultado.push({
            x: x,
            giro: theta[i] - correccionPendiente,
            flecha: flecha[i] - correccionPendiente * x
        });
    }
    return resultado;
}


// #############################################################################
// # 9. MÉTODO DE LA RIGIDEZ: ELEMENTOS BARRA Y VIGA-COLUMNA 2D
// #############################################################################

// Matriz de rigidez local (4x4) de un elemento barra articulado (solo
// esfuerzo axial), en coordenadas locales del elemento.
function matrizRigidezBarraArticulada(E, A, L) {
    let k = (E * A) / L;
    return [
        [k, -k],
        [-k, k]
    ];
}

// Matriz de rigidez local (6x6) de un elemento viga-columna 2D (axial +
// flexión + cortante), con grados de libertad [u1,v1,θ1,u2,v2,θ2].
// Réplica documentada de la formulación clásica de elementos finitos de
// barra usada en el análisis matricial de estructuras.
function matrizRigidezViga2D(E, A, I, L) {
    let EA_L = (E * A) / L;
    let EI12_L3 = (12 * E * I) / (L ** 3);
    let EI6_L2 = (6 * E * I) / (L ** 2);
    let EI4_L = (4 * E * I) / L;
    let EI2_L = (2 * E * I) / L;

    return [
        [ EA_L,      0,        0,       -EA_L,      0,        0      ],
        [ 0,         EI12_L3,  EI6_L2,   0,        -EI12_L3,  EI6_L2 ],
        [ 0,         EI6_L2,   EI4_L,    0,        -EI6_L2,   EI2_L  ],
        [-EA_L,      0,        0,        EA_L,      0,        0      ],
        [ 0,        -EI12_L3, -EI6_L2,   0,         EI12_L3, -EI6_L2 ],
        [ 0,         EI6_L2,   EI2_L,    0,        -EI6_L2,   EI4_L  ]
    ];
}

// Matriz de transformación de coordenadas locales a globales para un
// elemento 2D orientado según el ángulo cuyo coseno/seno son (c, s).
function matrizTransformacion2D(c, s) {
    return [
        [ c,  s, 0, 0, 0, 0],
        [-s,  c, 0, 0, 0, 0],
        [ 0,  0, 1, 0, 0, 0],
        [ 0,  0, 0, c, s, 0],
        [ 0,  0, 0,-s, c, 0],
        [ 0,  0, 0, 0, 0, 1]
    ];
}

// Transforma una matriz de rigidez local k_local (6x6) a coordenadas
// globales mediante K_global = T^T * k_local * T.
function transformarRigidezAGlobal(kLocal, T) {
    let Tt = transponerMatriz(T);
    return multiplicarMatrices(multiplicarMatrices(Tt, kLocal), T);
}

// Calcula longitud, coseno y seno director de un elemento definido por las
// coordenadas de sus dos nodos extremos (x1,y1) y (x2,y2).
function propiedadesGeometricasElemento(x1, y1, x2, y2) {
    let dx = x2 - x1, dy = y2 - y1;
    let L = Math.sqrt(dx * dx + dy * dy);
    return { longitud: L, cosDirector: L === 0 ? 1 : dx / L, senDirector: L === 0 ? 0 : dy / L };
}

// Matriz de rigidez local (6x6) de un elemento viga-columna 2D que admite
// liberación de giro (rótula) en cualquiera de sus dos extremos. Generaliza
// en una única función las cuatro combinaciones posibles:
//   - Empotrada-Empotrada (ninguna liberación)
//   - Articulada en el extremo 1 (liberarGiroN1 = true)
//   - Articulada en el extremo 2 (liberarGiroN2 = true)
//   - Biarticulada (ambas liberadas -> equivale a una barra de celosía,
//     solo transmite esfuerzo axial)
// Esta es la formulación estándar usada en el método matricial de la
// rigidez para pórticos planos con rótulas internas.
function matrizRigidezPorticoConLiberaciones(E, A, I, L, liberarGiroN1 = false, liberarGiroN2 = false) {
    let EA_L = (E * A) / L;

    if (liberarGiroN1 && liberarGiroN2) {
        return [
            [ EA_L, 0, 0, -EA_L, 0, 0],
            [ 0,    0, 0,  0,    0, 0],
            [ 0,    0, 0,  0,    0, 0],
            [-EA_L, 0, 0,  EA_L, 0, 0],
            [ 0,    0, 0,  0,    0, 0],
            [ 0,    0, 0,  0,    0, 0]
        ];
    }

    if (liberarGiroN1) {
        let EI3_L3 = (3 * E * I) / (L ** 3);
        let EI3_L2 = (3 * E * I) / (L * L);
        let EI3_L  = (3 * E * I) / L;
        return [
            [ EA_L,  0,        0,       -EA_L,  0,        0      ],
            [ 0,     EI3_L3,   0,        0,    -EI3_L3,   EI3_L2 ],
            [ 0,     0,        0,        0,     0,        0      ],
            [-EA_L,  0,        0,        EA_L,  0,        0      ],
            [ 0,    -EI3_L3,   0,        0,     EI3_L3,  -EI3_L2 ],
            [ 0,     EI3_L2,   0,        0,    -EI3_L2,   EI3_L  ]
        ];
    }

    if (liberarGiroN2) {
        let EI3_L3 = (3 * E * I) / (L ** 3);
        let EI3_L2 = (3 * E * I) / (L * L);
        let EI3_L  = (3 * E * I) / L;
        return [
            [ EA_L,  0,        0,        -EA_L,  0,        0     ],
            [ 0,     EI3_L3,   EI3_L2,    0,    -EI3_L3,   0      ],
            [ 0,     EI3_L2,   EI3_L,     0,    -EI3_L2,   0      ],
            [-EA_L,  0,        0,         EA_L,  0,        0      ],
            [ 0,    -EI3_L3,  -EI3_L2,    0,     EI3_L3,   0      ],
            [ 0,     0,        0,         0,     0,        0      ]
        ];
    }

    // Caso general: Empotrada-Empotrada
    let EI12_L3 = (12 * E * I) / (L ** 3);
    let EI6_L2  = (6 * E * I) / (L * L);
    let EI4_L   = (4 * E * I) / L;
    let EI2_L   = (2 * E * I) / L;
    return [
        [ EA_L,  0,         0,        -EA_L,  0,         0      ],
        [ 0,     EI12_L3,   EI6_L2,    0,    -EI12_L3,   EI6_L2 ],
        [ 0,     EI6_L2,    EI4_L,     0,    -EI6_L2,    EI2_L  ],
        [-EA_L,  0,         0,         EA_L,  0,         0      ],
        [ 0,    -EI12_L3,  -EI6_L2,    0,     EI12_L3,  -EI6_L2 ],
        [ 0,     EI6_L2,    EI2_L,     0,    -EI6_L2,    EI4_L  ]
    ];
}

// Matriz de rigidez local (6x6) de un elemento tipo cable en un pórtico
// plano: al igual que una barra biarticulada, solo transmite esfuerzo
// axial (nunca momento ni cortante), con independencia de si sus nodos
// extremos son o no rótulas. Se expresa en el mismo formato 6x6 que
// matrizRigidezPorticoConLiberaciones para poder ensamblarse de forma
// homogénea junto al resto de barras de la estructura.
function matrizRigidezCable2D(E, A, L) {
    let EA_L = (E * A) / L;
    return [
        [ EA_L, 0, 0, -EA_L, 0, 0],
        [ 0,    0, 0,  0,    0, 0],
        [ 0,    0, 0,  0,    0, 0],
        [-EA_L, 0, 0,  EA_L, 0, 0],
        [ 0,    0, 0,  0,    0, 0],
        [ 0,    0, 0,  0,    0, 0]
    ];
}

// Comprobación numérica de equilibrio: dado el sistema global K*u=F ya
// resuelto, calcula el residuo (K*u - F) y su norma. En los grados de
// libertad libres este residuo debe ser prácticamente nulo; un valor
// significativo indica un problema numérico (mal condicionamiento,
// mecanismo parcial no detectado, etc.) y sirve como verificación de
// calidad profesional del cálculo antes de dar los resultados por buenos.
function residualEquilibrio(K, u, F) {
    let Ku = multiplicarMatrizVector(K, u);
    let residuo = Ku.map((v, i) => v - F[i]);
    return { residuo, normaResiduo: normaVector(residuo) };
}


// #############################################################################
// # 10. ANÁLISIS DE CERCHAS (CELOSÍAS) ARTICULADAS
// #############################################################################

// Comprueba la determinación estática de una cerchas plana articulada según
// la fórmula clásica m + r = 2j:
//   - m + r == 2j  -> isostática (estáticamente determinada)
//   - m + r <  2j  -> mecanismo (inestable)
//   - m + r >  2j  -> hiperestática (estáticamente indeterminada)
// donde m = nº de barras, r = nº de reacciones de apoyo, j = nº de nudos.
function verificarEstabilidadCercha(numBarras, numReacciones, numNudos) {
    let gradoIndeterminacion = numBarras + numReacciones - 2 * numNudos;
    let estado;
    if (gradoIndeterminacion === 0) estado = "isostatica";
    else if (gradoIndeterminacion < 0) estado = "mecanismo_inestable";
    else estado = "hiperestatica";
    return { estado, gradoIndeterminacion };
}

// Resuelve una cercha plana articulada mediante el método matricial de
// rigidez directa (equivalente al método de los nudos, pero generalizado a
// cualquier geometría/carga mediante ensamblaje de elementos barra).
//
// Parámetros:
//   nudos:  [{ x, y, restringidoX: bool, restringidoY: bool }, ...]
//   barras: [{ n1: indice, n2: indice, E, A }, ...]
//   cargas: [{ nudo: indice, fx, fy }, ...]
//
// Devuelve: { desplazamientos, fuerzasAxiales, reacciones }
function calcularCerchaMatricial(nudos, barras, cargas) {
    let numGDL = nudos.length * 2; // 2 GDL (x,y) por nudo, sin giro (articulado)
    let K = matrizCeros(numGDL, numGDL);
    let F = new Array(numGDL).fill(0);

    let datosBarras = barras.map(barra => {
        let n1 = nudos[barra.n1], n2 = nudos[barra.n2];
        let { longitud, cosDirector, senDirector } = propiedadesGeometricasElemento(n1.x, n1.y, n2.x, n2.y);
        let k = (barra.E * barra.A) / longitud;
        let c = cosDirector, s = senDirector;

        // Matriz de rigidez global 4x4 del elemento barra en coordenadas x-y
        let kGlobal = [
            [ k*c*c,  k*c*s, -k*c*c, -k*c*s],
            [ k*c*s,  k*s*s, -k*c*s, -k*s*s],
            [-k*c*c, -k*c*s,  k*c*c,  k*c*s],
            [-k*c*s, -k*s*s,  k*c*s,  k*s*s]
        ];

        let indices = [barra.n1 * 2, barra.n1 * 2 + 1, barra.n2 * 2, barra.n2 * 2 + 1];
        for (let i = 0; i < 4; i++)
            for (let j = 0; j < 4; j++)
                K[indices[i]][indices[j]] += kGlobal[i][j];

        return { ...barra, longitud, cosDirector: c, senDirector: s };
    });

    cargas.forEach(carga => {
        F[carga.nudo * 2] += carga.fx || 0;
        F[carga.nudo * 2 + 1] += carga.fy || 0;
    });

    let gdlRestringidos = [];
    nudos.forEach((nudo, i) => {
        if (nudo.restringidoX) gdlRestringidos.push(i * 2);
        if (nudo.restringidoY) gdlRestringidos.push(i * 2 + 1);
    });

    let Kb = clonarMatriz(K).map(fila => Array.from(fila));
    let Fb = [...F];
    gdlRestringidos.forEach(gdl => {
        for (let j = 0; j < numGDL; j++) Kb[gdl][j] = 0;
        Kb[gdl][gdl] = 1;
        Fb[gdl] = 0;
    });

    let u = resolverSistema(Kb, Fb);
    if (!u) return null; // estructura inestable / mecanismo

    // Fuerzas axiales por barra: N = (E*A/L) * elongación proyectada
    let fuerzasAxiales = datosBarras.map(barra => {
        let i1 = barra.n1 * 2, i2 = barra.n2 * 2;
        let elongacion = barra.cosDirector * (u[i2] - u[i1]) + barra.senDirector * (u[i2 + 1] - u[i1 + 1]);
        return (barra.E * barra.A / barra.longitud) * elongacion; // positivo = tracción
    });

    // Reacciones globales: R = K_original * u - F_original
    let reaccionesCompletas = restarMatrices([multiplicarMatrizVector(K, u)], [F])[0];

    return { desplazamientos: u, fuerzasAxiales, reacciones: reaccionesCompletas };
}


// #############################################################################
// # 11. RESISTENCIA DE MATERIALES: ESFUERZOS, CÍRCULO DE MOHR Y VON MISES
// #############################################################################

// Esfuerzo normal axial simple: σ = N / A.
function esfuerzoAxial(N, area) {
    return N / area;
}

// Esfuerzo normal por flexión: σ = M * y / I (y = distancia a la fibra
// considerada desde el eje neutro; usar y = c para la fibra extrema).
function esfuerzoFlexion(momentoFlector, distanciaEjeNeutro, inercia) {
    return (momentoFlector * distanciaEjeNeutro) / inercia;
}

// Esfuerzo cortante medio (aproximación básica): τ = V / A.
function esfuerzoCortanteMedio(cortante, area) {
    return cortante / area;
}

// Esfuerzo cortante máximo en flexión para sección rectangular:
// τ_max = 1.5 * V / A (en la fibra neutra).
function esfuerzoCortanteMaximoRectangular(cortante, area) {
    return 1.5 * (cortante / area);
}

// Esfuerzo cortante por la fórmula general de Jourawski: τ = V*Q / (I*b),
// donde Q es el momento estático del área por encima/debajo del punto
// considerado, I la inercia total de la sección y b el ancho en ese punto.
function esfuerzoCortanteJourawski(cortante, momentoEstatico_Q, inercia, anchoSeccion_b) {
    return (cortante * momentoEstatico_Q) / (inercia * anchoSeccion_b);
}

// Esfuerzo combinado (axial + flexión) en una fibra dada: superposición
// lineal de ambos efectos.
function esfuerzoCombinadoAxialFlexion(N, area, M, distanciaEjeNeutro, inercia) {
    return esfuerzoAxial(N, area) + esfuerzoFlexion(M, distanciaEjeNeutro, inercia);
}

// Círculo de Mohr para un estado plano de tensiones (σx, σy, τxy). Devuelve
// las tensiones principales (σ1, σ2), la tensión cortante máxima en el plano
// y el ángulo (en radianes) del plano principal respecto al eje x.
function circuloDeMohr(sigmaX, sigmaY, tauXY) {
    let centro = (sigmaX + sigmaY) / 2;
    let radio = Math.sqrt(((sigmaX - sigmaY) / 2) ** 2 + tauXY ** 2);
    let sigma1 = centro + radio;
    let sigma2 = centro - radio;
    let tauMaximo = radio;
    let anguloPrincipal = 0.5 * Math.atan2(2 * tauXY, sigmaX - sigmaY);
    return { sigma1, sigma2, tauMaximo, anguloPrincipalRad: anguloPrincipal, centro, radio };
}

// Tensión equivalente de Von Mises para un estado plano de tensiones,
// utilizada habitualmente como criterio de fluencia en materiales dúctiles.
function tensionVonMises2D(sigmaX, sigmaY, tauXY) {
    return Math.sqrt(sigmaX ** 2 - sigmaX * sigmaY + sigmaY ** 2 + 3 * tauXY ** 2);
}

// Tensión equivalente de Von Mises para un estado triaxial de tensiones
// principales (σ1, σ2, σ3).
function tensionVonMises3D(sigma1, sigma2, sigma3) {
    return Math.sqrt(0.5 * ((sigma1 - sigma2) ** 2 + (sigma2 - sigma3) ** 2 + (sigma3 - sigma1) ** 2));
}

// Factor de seguridad frente a fluencia: FS = límite elástico / tensión
// equivalente actuante. Un FS >= 1 indica que, en teoría, no se supera el
// límite elástico del material (sin mayorar según normativa).
function factorSeguridad(limiteElastico, tensionActuante) {
    return limiteElastico / tensionActuante;
}


// #############################################################################
// # 12. PANDEO Y ESTABILIDAD DE ELEMENTOS COMPRIMIDOS
// #############################################################################

// Carga crítica de pandeo de Euler: Pcr = π² * E * I / (K * L)².
// Factores de longitud efectiva K habituales:
//   K = 0.5  -> ambos extremos empotrados
//   K = 0.7  -> un extremo empotrado, el otro articulado
//   K = 1.0  -> ambos extremos articulados (caso fundamental de Euler)
//   K = 2.0  -> un extremo empotrado, el otro libre (voladizo)
function cargaCriticaEuler(E, I, L, K = 1.0) {
    let longitudEfectiva = K * L;
    return (Math.PI ** 2 * E * I) / (longitudEfectiva ** 2);
}

// Esbeltez mecánica de una pieza comprimida: λ = (K*L) / r, donde r es el
// radio de giro de la sección respecto al eje considerado.
function esbeltezMecanica(L, radioGiro, K = 1.0) {
    return (K * L) / radioGiro;
}

// Tensión crítica de pandeo (tensión de Euler): σcr = π² * E / λ².
function tensionCriticaEuler(E, esbeltez) {
    return (Math.PI ** 2 * E) / (esbeltez ** 2);
}

// Coeficiente de pandeo simplificado según la fórmula de Rankine-Gordon,
// utilizado en piezas de esbeltez intermedia donde Euler resulta poco
// conservador: 1/Pcr_R = 1/Pu + 1/Pcr_Euler (Pu = carga de agotamiento por
// aplastamiento simple = fy * A).
function cargaCriticaRankineGordon(fy, area, cargaCriticaEulerValor) {
    let Pu = fy * area;
    return 1 / (1 / Pu + 1 / cargaCriticaEulerValor);
}


// #############################################################################
// # 13. DINÁMICA ESTRUCTURAL BÁSICA (SISTEMAS DE 1 GRADO DE LIBERTAD)
// #############################################################################

// Frecuencia angular natural de un sistema masa-resorte de 1 GDL: ωn = √(k/m).
function frecuenciaAngularNatural(rigidez_k, masa_m) {
    return Math.sqrt(rigidez_k / masa_m);
}

// Frecuencia natural en Hz y periodo natural en segundos, a partir de la
// rigidez y la masa del sistema.
function frecuenciaYPeriodoNatural(rigidez_k, masa_m) {
    let omega = frecuenciaAngularNatural(rigidez_k, masa_m);
    let frecuenciaHz = omega / (2 * Math.PI);
    let periodo = 1 / frecuenciaHz;
    return { frecuenciaHz, periodo, omega };
}

// Factor de amplificación dinámica para una excitación armónica de
// frecuencia ω sobre un sistema de frecuencia natural ωn y amortiguamiento
// relativo ζ (zeta): DAF = 1 / √((1-r²)² + (2ζr)²), con r = ω/ωn.
function factorAmplificacionDinamica(omega, omegaNatural, zeta) {
    let r = omega / omegaNatural;
    return 1 / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2);
}

// Amortiguamiento crítico de un sistema de 1 GDL: c_crit = 2 * √(k*m).
function amortiguamientoCritico(rigidez_k, masa_m) {
    return 2 * Math.sqrt(rigidez_k * masa_m);
}

// Respuesta de vibración libre amortiguada en el tiempo t, para un sistema
// de 1 GDL con desplazamiento inicial x0 y velocidad inicial v0.
function respuestaVibracionLibreAmortiguada(t, masa_m, rigidez_k, amortiguamiento_c, x0, v0) {
    let omegaN = frecuenciaAngularNatural(rigidez_k, masa_m);
    let ccrit = amortiguamientoCritico(rigidez_k, masa_m);
    let zeta = amortiguamiento_c / ccrit;
    if (zeta >= 1) {
        // Sistema sobreamortiguado o críticamente amortiguado: sin oscilación
        return (x0 + (v0 + zeta * omegaN * x0) * t) * Math.exp(-zeta * omegaN * t);
    }
    let omegaD = omegaN * Math.sqrt(1 - zeta * zeta); // frecuencia amortiguada
    let A = x0;
    let B = (v0 + zeta * omegaN * x0) / omegaD;
    return Math.exp(-zeta * omegaN * t) * (A * Math.cos(omegaD * t) + B * Math.sin(omegaD * t));
}


// #############################################################################
// # 14. CONVERSIÓN DE UNIDADES DE INGENIERÍA
// #############################################################################

const FACTORES_CONVERSION = {
    fuerza: { N: 1, kN: 1000, kgf: 9.80665, lbf: 4.4482216153 },
    longitud: { m: 1, cm: 0.01, mm: 0.001, km: 1000, in: 0.0254, ft: 0.3048 },
    presion: { Pa: 1, kPa: 1000, MPa: 1e6, GPa: 1e9, kgf_cm2: 98066.5, psi: 6894.757293168 },
    masa: { kg: 1, g: 0.001, ton: 1000, lb: 0.45359237 }
};

// Convierte un valor de una unidad a otra dentro de una misma magnitud física
// (fuerza, longitud, presion o masa), usando la tabla de factores anterior.
function convertirUnidad(valor, magnitud, unidadOrigen, unidadDestino) {
    let tabla = FACTORES_CONVERSION[magnitud];
    if (!tabla || !(unidadOrigen in tabla) || !(unidadDestino in tabla)) {
        console.error(`Conversión no soportada: ${magnitud} de ${unidadOrigen} a ${unidadDestino}`);
        return null;
    }
    let valorEnBase = valor * tabla[unidadOrigen];
    return valorEnBase / tabla[unidadDestino];
}


// #############################################################################
// # 15. COMBINACIONES DE ACCIONES (ELU / ELS SIMPLIFICADAS)
// #############################################################################
// Combinaciones simplificadas de tipo Eurocódigo/CTE para predimensionamiento
// rápido. En un proyecto real deben emplearse los coeficientes de seguridad
// y simultaneidad exactos de la normativa aplicable en cada caso.

// Combinación ELU (Estado Límite Último) fundamental simplificada:
// 1.35*G + 1.5*Q, siendo G la acción permanente y Q la acción variable
// principal.
function combinacionELU(cargaPermanente_G, cargaVariable_Q) {
    return 1.35 * cargaPermanente_G + 1.5 * cargaVariable_Q;
}

// Combinación ELS (Estado Límite de Servicio) característica simplificada:
// G + Q (sin mayorar), utilizada para comprobaciones de flecha/fisuración.
function combinacionELS(cargaPermanente_G, cargaVariable_Q) {
    return cargaPermanente_G + cargaVariable_Q;
}

// Combinación ELU con varias acciones variables concomitantes, aplicando un
// coeficiente de simultaneidad ψ0 a las acciones variables secundarias:
// 1.35*G + 1.5*Q_principal + 1.5*Σ(ψ0_i * Q_i).
function combinacionELUMultiple(cargaPermanente_G, cargaVariablePrincipal_Q, variablesSecundarias = []) {
    let sumaSecundarias = variablesSecundarias.reduce((acc, v) => acc + v.psi0 * v.valor, 0);
    return 1.35 * cargaPermanente_G + 1.5 * cargaVariablePrincipal_Q + 1.5 * sumaSecundarias;
}


// #############################################################################
// # 16. CARGAS SOBRE ELEMENTOS Y LEYES DE ESFUERZOS N, V, M
// #############################################################################
//
// Convenio de signos usado en toda la app:
//   - Eje local x: del nodo 1 al nodo 2. Eje local y: x girado +90° (CCW).
//   - N positivo a tracción.
//   - V positivo si dM/dx = V.
//   - M positivo cuando comprime la fibra del lado +y local
//     (en una viga horizontal de izquierda a derecha, M positivo es el
//     momento de vano, con tracción abajo).
//   - Una carga distribuida q positiva actúa en dirección -y local
//     (en una viga horizontal, hacia abajo), luego dV/dx = -q.
//
// Una carga sobre el elemento se representa como:
//   { tipo: 'puntual',     t, px, py }          px, py: componentes locales
//   { tipo: 'distribuida', t1, t2, q1, q2 }     t en tanto por uno de L
//
// El vector de cargas nodales equivalentes F_eq es el que se suma al
// segundo miembro del sistema global K·u = F. Las fuerzas que los nudos
// ejercen sobre el elemento son q = k·u - F_eq. Omitir el término F_eq
// (es decir, usar solo k·u) es el error clásico que falsea los diagramas
// cuando hay cargas aplicadas dentro de la barra.

// Vector local de cargas nodales equivalentes de las cargas de un elemento,
// calculado de forma exacta (funciones de forma), sin discretizar la carga
// distribuida en puntuales.
function vectorCargasEquivalentesLocales(L, cargas) {
    const F = [0, 0, 0, 0, 0, 0];
    if (!cargas || L <= 0) return F;

    // Funciones de forma de Hermite para [v1, θ1, v2, θ2] en ξ = x/L.
    const formasFlexion = (xi) => [
        1 - 3 * xi * xi + 2 * xi * xi * xi,
        L * (xi - 2 * xi * xi + xi * xi * xi),
        3 * xi * xi - 2 * xi * xi * xi,
        L * (-xi * xi + xi * xi * xi)
    ];

    cargas.forEach(carga => {
        if (carga.tipo === 'puntual') {
            const t = Math.max(0, Math.min(1, carga.t));
            // Componente axial: reparto lineal entre ambos nudos.
            F[0] += carga.px * (1 - t);
            F[3] += carga.px * t;
            // Componente transversal: funciones de forma de flexión.
            const N = formasFlexion(t);
            F[1] += carga.py * N[0];
            F[2] += carga.py * N[1];
            F[4] += carga.py * N[2];
            F[5] += carga.py * N[3];
        } else if (carga.tipo === 'distribuida') {
            const t1 = Math.max(0, Math.min(1, Math.min(carga.t1, carga.t2)));
            const t2 = Math.max(0, Math.min(1, Math.max(carga.t1, carga.t2)));
            if (t2 - t1 < 1e-12) return;
            const qEn = (t) => carga.q1 + (carga.q2 - carga.q1) * ((t - t1) / (t2 - t1));
            // Cuadratura de Gauss de 3 puntos: exacta para el producto de
            // las funciones de forma (cúbicas) por q lineal.
            const gauss = [
                { xi: 0.5 - Math.sqrt(3 / 5) / 2, peso: 5 / 18 },
                { xi: 0.5, peso: 8 / 18 },
                { xi: 0.5 + Math.sqrt(3 / 5) / 2, peso: 5 / 18 }
            ];
            const qxEn = (t) => (carga.qx1 || 0) + ((carga.qx2 || 0) - (carga.qx1 || 0)) * ((t - t1) / (t2 - t1));
            const qyEn = (t) => carga.qy1 !== undefined
                ? carga.qy1 + (carga.qy2 - carga.qy1) * ((t - t1) / (t2 - t1))
                : -qEn(t); // q positiva actúa en -y local
            gauss.forEach(g => {
                const t = t1 + g.xi * (t2 - t1);
                const N = formasFlexion(t);
                const factorY = qyEn(t) * g.peso * (t2 - t1) * L;
                F[1] += factorY * N[0];
                F[2] += factorY * N[1];
                F[4] += factorY * N[2];
                F[5] += factorY * N[3];
                const factorX = qxEn(t) * g.peso * (t2 - t1) * L;
                F[0] += factorX * (1 - t);
                F[3] += factorX * t;
            });
        }
    });
    return F;
}

// Condensa el vector de cargas equivalentes cuando hay rótulas (liberación
// de giro) en uno o ambos extremos, de modo que el momento en la rótula
// sea nulo:  F* = F_r - K_rh · K_hh⁻¹ · F_h.
function condensarCargasEquivalentes(F, E, A, I, L, liberarGiroN1, liberarGiroN2) {
    const liberados = [];
    if (liberarGiroN1) liberados.push(2);
    if (liberarGiroN2) liberados.push(5);
    if (liberados.length === 0) return [...F];

    const k = matrizRigidezViga2D(E, A, I, L);
    const resultado = [...F];
    liberados.forEach(h => { resultado[h] = 0; });

    // Resolver K_hh · y = F_h (1x1 o 2x2).
    let y;
    if (liberados.length === 1) {
        const h = liberados[0];
        y = [F[h] / k[h][h]];
    } else {
        const [h1, h2] = liberados;
        const det = k[h1][h1] * k[h2][h2] - k[h1][h2] * k[h2][h1];
        y = [
            (F[h1] * k[h2][h2] - F[h2] * k[h1][h2]) / det,
            (k[h1][h1] * F[h2] - k[h2][h1] * F[h1]) / det
        ];
    }
    for (let i = 0; i < 6; i++) {
        if (liberados.includes(i)) continue;
        liberados.forEach((h, j) => { resultado[i] -= k[i][h] * y[j]; });
    }
    return resultado;
}

// Esfuerzos N, V, M en la abscisa local x, partiendo de las fuerzas de
// extremo q = [N1, V1, M1, N2, V2, M2] que los nudos ejercen sobre el
// elemento e integrando las cargas aplicadas sobre la barra.
// `lado` (-1 / +1) decide si una carga puntual situada justo en x ya ha
// producido su salto en V y N (lado +1) o todavía no (lado -1).
function esfuerzosEnBarra(q, L, cargas, x, lado = 1) {
    let N = -q[0];
    let V = q[1];
    let M = -q[2] + q[1] * x;

    (cargas || []).forEach(carga => {
        if (carga.tipo === 'puntual') {
            const a = carga.t * L;
            const incluida = x > a + 1e-9 || (Math.abs(x - a) <= 1e-9 && lado > 0);
            if (incluida) {
                N -= carga.px;
                V += carga.py;
                M += carga.py * (x - a);
            }
        } else if (carga.tipo === 'distribuida') {
            const x1 = carga.t1 * L;
            const x2 = carga.t2 * L;
            if (x <= x1 || x2 - x1 < 1e-12) return;
            const d = x2 - x1;
            const alpha = (carga.q2 - carga.q1) / d;
            const u = Math.min(x, x2) - x1; // longitud cargada hasta x
            const h = x - x1;
            // ∫q ds y ∫q(s)·(x-s) ds sobre la parte cargada ya recorrida.
            // Para x > x2 la carga sigue contando entera: no desaparece.
            const qy1 = carga.qy1 !== undefined ? carga.qy1 : -carga.q1;
            const qy2 = carga.qy2 !== undefined ? carga.qy2 : -carga.q2;
            const alphaY = (qy2 - qy1) / d;
            V += qy1 * u + alphaY * u * u / 2;
            M += qy1 * (h * u - u * u / 2) +
                 alphaY * (h * u * u / 2 - u * u * u / 3);
            const qx1 = carga.qx1 || 0, qx2 = carga.qx2 || 0;
            N -= qx1 * u + (qx2 - qx1) / d * u * u / 2;
        }
    });
    return { x, N, V, M };
}

// Puntos del diagrama de una barra: muestreo regular más los puntos
// críticos exactos (extremos, cargas puntuales por ambos lados, inicio y
// fin de distribuidas y ceros del cortante, donde M es extremo).
function puntosDiagramaBarra(q, L, cargas) {
    const marcas = [];
    const nRegular = 40;
    for (let i = 0; i <= nRegular; i++) marcas.push({ x: (i / nRegular) * L, lado: 1 });

    (cargas || []).forEach(carga => {
        if (carga.tipo === 'puntual') {
            const a = carga.t * L;
            if (a > 1e-9 && a < L - 1e-9) {
                marcas.push({ x: a, lado: -1 });
                marcas.push({ x: a, lado: 1 });
            }
        } else if (carga.tipo === 'distribuida') {
            const x1 = carga.t1 * L;
            const x2 = carga.t2 * L;
            marcas.push({ x: x1, lado: 1 });
            marcas.push({ x: x2, lado: 1 });
            // Cero del cortante dentro del tramo cargado: V(x) = 0.
            const d = x2 - x1;
            if (d > 1e-12) {
                const vInicio = esfuerzosEnBarra(q, L, cargas, x1, 1).V;
                const alpha = (carga.q2 - carga.q1) / d;
                // V(z) = vInicio - q1·z - alpha·z²/2, con z = x - x1.
                const A2 = -alpha / 2, B2 = -carga.q1, C2 = vInicio;
                const raices = [];
                if (Math.abs(A2) < 1e-14) {
                    if (Math.abs(B2) > 1e-14) raices.push(-C2 / B2);
                } else {
                    const disc = B2 * B2 - 4 * A2 * C2;
                    if (disc >= 0) {
                        raices.push((-B2 + Math.sqrt(disc)) / (2 * A2));
                        raices.push((-B2 - Math.sqrt(disc)) / (2 * A2));
                    }
                }
                raices.forEach(z => {
                    if (z > 1e-9 && z < d - 1e-9) marcas.push({ x: x1 + z, lado: 1 });
                });
            }
        }
    });

    marcas.sort((a, b) => (a.x - b.x) || (a.lado - b.lado));
    // Quitar duplicados salvo el par antes/después de una puntual.
    const limpias = [];
    marcas.forEach(m => {
        const ult = limpias[limpias.length - 1];
        if (ult && Math.abs(ult.x - m.x) < 1e-9 && ult.lado === m.lado) return;
        limpias.push(m);
    });
    return limpias.map(m => esfuerzosEnBarra(q, L, cargas, m.x, m.lado));
}
