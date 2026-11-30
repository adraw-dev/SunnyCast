# Cómo añadir gatos, animaciones y accesorios

Después de cualquier cambio: cierra SunnyCast (bandeja → Salir) y vuelve a abrirlo. Para revisar el
resultado de un vistazo ejecuta `npm run snapshot` y abre `docs/snapshots/galeria.png`.
`npm test` comprueba que los catálogos siguen siendo válidos.

## Estilos

Hay dos estilos de dibujo (`src/shared/engine/styles.js`) que comparten gatos, accesorios y
animador:

* **cuerpo** (`fullBodyRenderer.js`, lienzo 360 × 330): gato sentado detrás de su teclado y su
  ratón. La geometría compartida (esqueleto, distribución QWERTY, teclado girado hacia el gato,
  ratón, posiciones de reposo) está en **`deskRig.js`**: el animador la usa para saber a dónde va
  cada pata y el renderer para dibujar, así lo animado y lo dibujado coinciden.
  Técnica: siluetas Bézier en `Path2D`; contorno de unión (se traza el borde de todas las piezas y
  luego se rellenan encima, sin costuras); brazos como tubos que se estrechan (`tube()`) cuyo
  contorno sólo se ve fuera del cuerpo; el mismo degradado del tronco aplicado a los brazos.
* **chibi** (`renderer.js`, lienzo 260 × 300): el estilo original cabezón.

Para un estilo nuevo crea un renderer con `draw(ctx, escena)` y `hit(x, y)`, regístralo en
`styles.js` y añade su tamaño a `STYLE_SIZES` en `src/main/main.js`.

* **2d** y **3d** (`engineView.js`): el motor de `vendor/engine` (MIT). Cada gato de SunnyCast se
  convierte en una skin del motor con `catToSkin()`; si añades un gato, estos estilos lo toman
  solos. Para ajustar cómo se ven, edita esa función (campos de `CatSkinConfig` en
  `vendor/engine/src/catSkins.ts`). En 2D, el motor llama a `onHeadBack`/`onHeadFront` con el
  lienzo en el espacio de su cabeza y SunnyCast dibuja ahí tus accesorios (`petView.js`,
  `ENGINE_HEAD` ajusta escala y posición), y a `onKeyboardBack`/`onKeyboardFront` en el espacio
  del teclado para la luz RGB (`EngineView.drawRgb2D`). En 3D, accesorios y luz RGB están en
  `engine3dExtras.js` (ver "Accesorios en 3D" más abajo). Tras tocar `vendor/engine`, ejecuta
  `npm run build:engine`.

## Sistema de coordenadas (estilo chibi)

El estilo chibi se dibuja en un lienzo de diseño de **260 × 300** unidades (`src/shared/engine/geometry.js`):

* Cabeza: centro (130, 142), radio 74 × 60.
* Cuerpo: centro (130, 226). Teclado: franja inferior (y = 254…292). Patas en y = 262.
* Los **accesorios** (en ambos estilos) se dibujan en el **espacio de la cabeza**: el origen (0, 0) es el centro de la
  cabeza y ya está girado con ella. `y = -60` es la coronilla.

Anclajes disponibles (`HEAD_ANCHORS`): `top`, `leftEye`, `rightEye`, `nose`, `chin`, `neck`,
`leftEar`, `rightEar` (las orejas incluyen `angle` para seguir sus movimientos).

## 1. Un gato nuevo (sólo datos)

Edita `src/shared/cats/index.js` y añade un objeto a `CATS`:

```js
{
  id: 'canela',                       // único, minúsculas y guiones
  name: 'Canela',
  description: 'Atigrada marrón muy curiosa.',
  colors: {
    fur: '#a8754a',                   // obligatorio
    outline: '#5a3a22',               // opcional (si no, se oscurece el pelaje)
    belly: '#efd9c0', iris: '#7bc96f', innerEar: '#f0a0a8',
    nose: '#e58f99', paw: null, pawPad: '#e58f99',
  },
  pattern: { type: 'tabby', color: '#7a4e2c' },   // solid | tabby | tuxedo | calico | points | patched
  ears: 'pointy',                                  // pointy | round | folded
  tail: { style: 'fluffy', tip: null },            // normal | fluffy | short (+ punta opcional)
  traits: {
    blinkInterval: [2, 5],    // segundos entre parpadeos
    tailSwing: 1.2,           // vaivén de la cola
    sleepiness: 1,            // >1 se duerme antes
    quirks: ['yawn', 'groom', 'headTilt'],   // sus animaciones de reposo
  },
}
```

Patrones:

* `calico` usa `patches: [{ space: 'head'|'body', color, x, y, rx, ry }]` (manchas elípticas;
  `x, y` relativos al centro de la cabeza o del cuerpo).
* `points` (siamés) oscurece cara, orejas y cola con `color`; pon `colors.paw` del mismo tono.
* `tuxedo` pinta morro, pecho con `color`.
* `patched` (como SunnyCast): blanco con gorro y manto atigrados →
  `{ type: 'patched', color, stripes, accent?, haunch? }`; la cola usa `tail.color` y `tail.rings`.

Animaciones de reposo disponibles (`quirks`): `yawn`, `earTwitch`, `headTilt`, `slowBlink`,
`tailFlick`, `lookAround`, `groom`, `daydream`.

## 2. Una animación de reposo nueva

En `src/shared/engine/animator.js`:

1. Añade el nombre a `SPECIALS` y su duración a `SPECIAL_DURATION`.
2. En `update()`, usa `is('miAnimacion')` y el progreso `spP` (0 → 1) para modificar la pose. La
   función `bell(spP)` da una curva que sube y baja, útil para "ir y volver".
3. Si necesitas un rasgo visual nuevo (p. ej. guiño), añade el campo a la pose (y a `restPose`) y
   dibújalo en `src/shared/engine/renderer.js`.
4. Añádela a los `quirks` de los gatos que la usen. `npm test` comprueba que existen.

Reacciones a entradas: `onKey` (con `code` y `down`), `onClick`, `onWheel`, `onBoop`, `onPat`,
`onCursor`. Cada pata tiene una máquina de estados en `desiredPaw()`/`updatePaw()`:
`rest` (sobre el teclado) → `ready` (recogida en el pecho) → `key` (pulsando) → `hover` (tras
soltar) → `mouse`. Las transiciones usan `easeInOutCubic` con un arco, y el tronco se inclina
según la posición de las patas (`lean`): todo el cuerpo se mueve en conjunto. Los tiempos están
en la constante `T` del animador.

## Teclado

`deskRig.js` define las distribuciones `iso` y `ansi` con `KeyboardEvent.code`: cada tecla tiene
fila (0 = números … 4 = espacio), posición `x` y ancho `w` en unidades de tecla (15 por fila).
Para otra distribución añade un `buildLayout('mia')`. `ALIASES` decide dónde se iluminan las
teclas que no existen en un 60 %. La traducción desde el gancho global está en
`src/main/keymap.js`.

## 3. Un accesorio nuevo

Los accesorios viven en `src/shared/accessories/index.js`. Ranuras: `head`, `ears`, `face`,
`neck` (uno activo por ranura; las ranuras se combinan). Nunca modifican al gato.

### a) Con una imagen (sin programar)

1. Guarda un PNG o SVG **con fondo transparente** en `src/shared/assets/accessories/`.
2. Añade a `ACCESSORIES`:

```js
{
  id: 'gafas-pixel', name: 'Gafas pixeladas', slot: 'face',
  image: 'assets/accessories/gafas-pixel.png',
  anchor: 'nose',          // top | leftEye | rightEye | nose | chin | neck | leftEar | rightEar
  width: 120,              // ancho en unidades de diseño (la cabeza mide 148)
  offset: [0, -16],        // desplazamiento desde el anclaje
  rotation: 0,             // grados
}
```

El ejemplo incluido es la **pinza de estrella** (`estrella.svg`).

### b) Vectorial (con código)

Para que encaje con el estilo del gato usa las herramientas de `src/shared/accessories/kit.js`
(el gorrito de ranita, en `frogHat.js`, es el ejemplo más completo):

| Función | Para qué |
|---|---|
| `path(d)` / `smooth(puntos)` | Siluetas con curvas Bézier (texto SVG o puntos suavizados) |
| `union(ctx, [{ path, fill }], contorno)` | Varias piezas con un solo contorno limpio, sin costuras |
| `vgrad` / `hgrad` / `rgrad` | Degradados suaves de tela (vertical), cono/cilindro (horizontal) y volumen (radial) |
| `headShadow(ctx, A, x, y, rx, ry)` | Sombra de contacto sobre la cabeza (usa `A.headPath`): el accesorio "apoya" |
| `sheen` · `line` · `stitches` | Brillos, pliegues y pespuntes |
| `fluffyBall` · `softStar` · `heart` · `blush` | Pompones, estrellas de puntas suaves, corazones y rubor |

Ejemplo mínimo:

```js
import { path, union, vgrad, headShadow, sheen } from './kit.js';

function miSombrero(ctx, A, pose, cat) {
  headShadow(ctx, A, 0, -52, 40, 8);           // sombra sobre la cabeza
  ctx.translate(0, -56);                        // a la coronilla
  const ala = path('M-44 0 C-44 -7 -26 -9 0 -9 C26 -9 44 -7 44 0 C42 7 24 9 0 9 C-24 9 -42 7 -44 0 Z');
  const copa = path('M-24 -2 C-26 -20 -16 -34 0 -34 C16 -34 26 -20 24 -2 C12 1 -12 1 -24 -2 Z');
  union(ctx, [
    { path: ala, fill: vgrad(ctx, -9, 9, '#ff9f43') },
    { path: copa, fill: vgrad(ctx, -34, 0, '#ff9f43') },
  ], '#9a4f10');
  sheen(ctx, 'M-14 -24 C-10 -30 -4 -32 2 -32', 3, 0.35, copa);
}
// …
{ id: 'mi-sombrero', name: 'Mi sombrero', slot: 'head', draw: miSombrero },
```

Opciones:

* `layer: 'back'` lo dibuja detrás de la cabeza (collares, bufandas).
* `hidesEars: true` oculta las orejas del gato (como el gorrito de ranita).
* Para dejar asomar las orejas a través del accesorio usa `A.drawEar(ctx, lado)` (lado -1 o 1):
  dibuja la oreja real del gato, con su color y su animación, en la posición que elijas. El
  gorrito de ranita la usa para sacarlas por dos aberturas con dobladillo (`drawEarThrough`).
  `A.earType` indica la forma ('pointy', 'round', 'folded'); con orejas dobladas el gorro queda
  cerrado.
* `pose` permite animarlo: `pose.t` (tiempo), `pose.lookX/lookY` (mirada), `pose.blink`
  (parpadeo), `pose.breath`… Los ojos de la ranita siguen al cursor y parpadean así.

Si un accesorio falla al dibujarse, se avisa en la consola y se omite: no rompe la animación.

### c) Accesorios en 3D

El estilo 3D no dibuja los accesorios en un lienzo: cada uno tiene un modelo three.js en
`src/shared/engine/engine3dExtras.js` (función `createAccessory3D`, por `id`). Si un accesorio
no tiene modelo 3D, simplemente no aparece en ese estilo.

* Usa `toonMat(THREE, color, { spec, rim, opacity, map })`: el mismo sombreado que el resto de la
  escena 3D (que no usa luces de three.js), para que no parezca pegado.
* Devuelve `{ object, mount, hidesEars?, update?(pose) }`. `mount` es `'head'` (centro de la
  cabeza; ojos en x = ±0.232, y = 0.105; coronilla en y ≈ 0.41; radio de la cabeza ≈ 0.6),
  `'ear'` (la oreja derecha: se mueve con ella) o `'neck'` (sigue al collar del gato).
* La cara está achatada de delante atrás (×0.82): para pegar algo a ella usa
  `env.surfaceZ(x, y)`, que da la profundidad exacta de la superficie en ese punto.
* `update(pose)` se llama justo antes de cada fotograma (el gorrito de ranita mueve ahí las
  pupilas y parpadea).
* Para revisarlo: `renderer/snapshot/3d.html?style=3d&hat=<id>` (también `face`, `ears`,
  `neck` y `light`).
