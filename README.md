# Calculadora de Estructuras

App web para estudiar estructuras planas: dibujas nodos, barras, cables,
apoyos (fijo, móvil —también inclinado— y empotrado), rótulas en extremos
de barra y cargas puntuales o distribuidas (uniformes, parciales y
trapezoidales), y obtienes las reacciones y los diagramas de axil (N),
cortante (V) y flector (M), con un informe paso a paso imprimible.

## Uso

Abre `index.html` en el navegador o entra en la versión publicada con
GitHub Pages. Desde Chrome o Edge puedes instalarla como app de escritorio
(menú ⋮ → *Guardar y compartir* → *Instalar página como aplicación*, o el
icono de instalación de la barra de direcciones) y usarla sin conexión.

La rejilla es de 1 m y el ajuste al dibujar es de 0,5 m. Las cargas se
aplican sobre las barras: la puntual, con magnitud y ángulo respecto a la
normal a la barra; la distribuida, marcando su inicio y su fin sobre la
barra, con valores q1 y q2 en los extremos del tramo cargado.

La herramienta **Rótula en extremo** libera el giro en el extremo de barra
más cercano al clic (momento cero ahí). La herramienta **Separador de
tramo** no es estructural: solo marca por dónde partir la estructura en
tramos en el informe.

## Convenio de signos

- N positivo a tracción.
- V positivo según dM/dx = V.
- M positivo con tracción en la fibra inferior de una viga horizontal
  (momento de vano); el diagrama se dibuja del lado traccionado.
- q positiva hacia abajo en una viga horizontal (en general, en la
  dirección normal a la barra que indica la flecha de la carga).

## Cómo calcula

Método matricial de la rigidez para pórticos planos (3 GDL por nudo),
con E, A e I iguales en todas las barras. Las cargas sobre las barras se
convierten en cargas nodales equivalentes exactas (funciones de forma,
sin discretizar la distribuida) y los diagramas se recuperan como
q = k·u − F_eq integrando las cargas a lo largo de cada barra, incluidos
los saltos de cortante en las cargas puntuales y los ceros del cortante
donde el flector es extremo. Los cables solo trabajan a tracción: si uno
quedaría a compresión, se desactiva (queda flojo) y se recalcula.

Es una herramienta de estudio, no de proyecto: no comprueba secciones,
pandeo ni normativa.

## Pruebas

```sh
node tests/casos.test.js
```

Comprueba reacciones y diagramas contra resultados conocidos: biapoyada
con carga centrada, uniforme, parcial y triangular, voladizo,
biempotrada, rótulas, pórtico, cable y apoyo móvil inclinado.
