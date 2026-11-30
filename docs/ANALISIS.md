# Fase 1 · Análisis del proyecto original y decisiones

Referencia: el proyecto de referencia indicado al empezar (licencia MIT), revisado el 29/11/2026
(commit `3b7c5ad`).

## Qué es y cómo está hecho

| Aspecto | En el proyecto de referencia |
|---|---|
| Plataforma | **Tauri 2** (Rust) + WebView2, frontend en **TypeScript + Vite** |
| Render | Gato 2D dibujado **por código en Canvas 2D** (`src/catEngine.ts`, ~9 800 líneas) y un modo 3D con **three.js** (`catEngine3d.ts`) |
| Teclado/ratón | Rust, `src-tauri/src/input_hook.rs` (~5 300 líneas): ganchos de Windows `WH_KEYBOARD_LL` / `WH_MOUSE_LL`, con modo alternativo *Raw Input*; envía eventos al frontend con `app.emit(...)` |
| Animación | Máquina de estados dentro de `catEngine.ts`: parpadeo, cola con curvas Bézier, pupilas que siguen al cursor, patas que teclean, bostezos, etc. |
| Gatos | Pieles con parámetros (`catSkins.ts`, `cats.rs`) + algunos recursos `.webp` para la escena de "relevo" |
| Ventana | `transparent: true`, `decorations: false`, `alwaysOnTop`, `skipTaskbar` en `tauri.conf.json` |
| OBS | `src-tauri/src/obs.rs`: servidor HTTP local + **Server-Sent Events** para una *Fuente de navegador* (`obs.html`) |
| Extras | Bandeja, actualizador, MCP para IA, mando, Android, Linux Kylin, i18n, guardia de contraseñas… (~74 000 líneas) |

### Qué reutilizamos (como **ideas**, no como código ni arte)

* Dibujar el gato **por código** en Canvas 2D en vez de con hojas de sprites: animación fluida a cualquier tamaño, y todos los gatos con el mismo estilo.
* La arquitectura de OBS: **servidor local + SSE + página transparente** para la fuente de navegador. Es la forma fiable de tener transparencia real en OBS.
* La idea de mandar al frontend sólo eventos "abstractos" de entrada.

### Qué desarrollamos nosotros

En esta primera fase todo el código y el arte eran nuevos. Más adelante, a petición, se incorporó su motor de animación (licencia MIT) para los estilos 2D y 3D: ver el final de este documento.

## Decisión de tecnología: Electron en lugar de Tauri

El proyecto de referencia usa Tauri, que necesita **Rust + Visual Studio Build Tools** (varios GB). En este PC no estaban instalados; sí lo estaban **Node.js 24**, Git y OBS 32.2.2.

Elegimos **Electron 45** porque:

1. Sólo requiere Node (ya instalado) → `npm install` y listo.
2. Ventanas transparentes, sin bordes, siempre encima y "click-through" vienen de serie.
3. Para el teclado/ratón global usamos **uiohook-napi** (binario precompilado para Windows x64, sin compilar nada).
4. Coste: el ejecutable pesa más que uno de Tauri (~370 MB `node_modules` en desarrollo). A cambio el proyecto es mucho más sencillo de modificar.

Dependencias totales: `electron` (desarrollo) y `uiohook-napi`. Nada más: el servidor de OBS, la configuración y el motor gráfico no usan librerías.

## Arquitectura

```
src/
  main/          Proceso principal (Node)
    main.js        ventanas, bandeja, IPC, bucle del cursor, arranque
    input.js       teclado y clics globales (uiohook-napi) → eventos abstractos
    obsServer.js   HTTP + SSE en 127.0.0.1 para la fuente de navegador de OBS
    config.js      configuración persistente validada (JSON)
    snapshot.js    verificación automática (npm run snapshot)
  preload/       Puentes seguros (contextIsolation + sandbox)
  shared/        Código común a la app y a OBS (ES modules, sin dependencias)
    engine/        animator.js (estados) · renderer.js (dibujo) · petView.js (canvas)
                   geometry.js (medidas y anclajes) · accessoryRenderer.js · color.js
    cats/          catálogo de gatos (sólo datos)
    accessories/   catálogo de accesorios (vectoriales o imagen)
    assets/        imágenes de accesorios
  renderer/      Páginas: pet/ (ventana transparente), settings/ (menú), snapshot/ (galería)
  obs/           Página de la fuente de navegador
```

Flujo de datos:

```
uiohook (teclas/clics) ─┐
cursor (60 Hz)  ────────┼─▶ main.js ──IPC──▶ ventana del gato ─▶ Animator ─▶ Renderer
config (menú)   ────────┘        └──SSE──▶ página de OBS      ─▶ Animator ─▶ Renderer
```

El `Animator` es puro (sin DOM): recibe eventos y produce una *pose* numérica. El `Renderer` dibuja esa pose para el gato elegido y sus accesorios. Así la lógica, la animación, la interfaz y los recursos quedan separados.

## Privacidad

* Nunca se envía qué tecla pulsas: sólo "lado izquierdo/derecho" y si fue espacio, enter o borrar.
* El servidor de OBS escucha sólo en `127.0.0.1` y sólo sirve las carpetas `obs/` y `shared/`.

## Problema encontrado y resuelto: rutas largas en Windows

`SetWindowsHookEx` falla con el error `0x7E` si la ruta del módulo nativo supera ~260 caracteres
(la carpeta de trabajo inicial tenía 296). `input.js` lo detecta y copia el módulo a la carpeta de
datos de la app (`%APPDATA%\sunnycast`) para cargarlo desde una ruta corta. Aun así se recomienda
guardar el proyecto en una ruta corta, p. ej. `C:\Proyectos\sunnycast`.

## Revisión del estilo "cuerpo completo" (29/11/2026)

Referencia estudiada: una mascota de escritorio de terceros, capturando fotogramas de su
demostración al pulsar teclas, mover y pulsar el ratón y mantener pulsada la cabeza. Sólo se
reproduce el comportamiento; la ilustración y el código son propios.

**Diagnóstico de la versión anterior**

* Aspecto geométrico: cada pieza (elipses y trazos gruesos) tenía su propio contorno, así que se
  veían costuras entre cabeza, cuerpo y patas; los brazos eran líneas gruesas sobre el pecho.
* Teclado al revés: estaba dibujado de cara a nosotros (espacio abajo), no de cara al gato.
* Teclas incorrectas: por privacidad sólo se enviaba el lado del teclado y la tecla se elegía al
  azar, por eso nunca coincidía con la pulsada.

**Cambios**

* `deskRig.js` (nuevo): distribución QWERTY real (ISO/ANSI) por `KeyboardEvent.code`, teclado
  girado 180° hacia el gato, ratón diestro/zurdo, esqueleto compartido.
* `fullBodyRenderer.js` (reescrito): siluetas Bézier, contorno de unión, brazos integrados,
  sombreado común, teclado y ratón con el mismo lenguaje visual.
* `animator.js` (reescrito): máquina de estados por pata, interpolación con easing, inclinación
  coordinada del cuerpo, teclas mantenidas, sueño con la cola apoyada, caricia hacia la mano.
* `input.js` + `keymap.js`: el gancho global envía la tecla física al pulsar y al soltar; el modo
  privacidad (Ctrl+Alt+P) la reduce al lado antes de que salga del proceso principal.

## Estilos 2D y 3D con el motor del proyecto de referencia (29/11/2026)

A petición, su motor de animación (licencia MIT) se integra para los estilos **2D** (ahora el
principal) y **3D**, respetando la licencia: su aviso de copyright se conserva en
`vendor/engine/LICENSE`.

* `vendor/engine/` contiene su `src/` con los nombres adaptados a SunnyCast y dos ganchos añadidos
  al motor 2D (`onHeadBack`, `onHeadFront`, `hideEars`) para dibujar nuestros accesorios. Se
  omiten los puntos de entrada de su app Tauri, que no se usan.
* `scripts/build-engine.mjs` lo compila con esbuild (TypeScript + three.js) a
  `src/shared/vendor/engine/`. Dos plugins sustituyen funciones propias de Vite
  (`import.meta.glob` e imports con `?url`).
* `src/shared/engine/engineView.js` es el adaptador: crea el lienzo del motor, traduce
  `KeyboardEvent.code` → código de tecla virtual de Windows, cursor normalizado →
  `onGlobalMouseMove`, clics, rueda, caricias y gatos → skins (`catToSkin`).
* Privacidad: los sonidos y las burbujas con la tecla pulsada están apagados por defecto, y el
  modo privacidad de SunnyCast también activa el del motor.
* La configuración pasa a la versión 3: quien usaba el antiguo "cuerpo completo" pasa al nuevo
  2D (el anterior sigue disponible como "Clásico").
* `npm run snapshot` verifica ambos motores (carga, transparencia, tecla, accesorios en 2D y
  ventana real): `2d-*.png`, `3d-*.png`, `ventana-real-2d.png`, `ventana-real-3d.png`.

### Accesorios 3D y teclado RGB en los estilos del motor (29/11/2026)

* **Accesorios en 3D** (`src/shared/engine/engine3dExtras.js`): 23 de los 24 accesorios tienen
  un modelo three.js (perfiles de revolución, formas extruidas con curvas, tubos y texturas
  pintadas; la pinza de estrella, que es una imagen, va como sprite), montados en la cabeza, la
  oreja o el cuello del gato 3D. Usan el mismo
  modelo de luz que los auriculares del motor. El gorrito de ranita oculta las orejas, sus ojos
  siguen la mirada y parpadean con la pose de nuestro animador. El collar con cascabel sigue
  usando el collar del motor. Las partes translúcidas se dibujan después de los ojos del motor.
* **Teclado RGB en 3D**: cada tecla cambia de color (color por instancia en los laterales y un
  tinte en la cara que se combina con el destello de pulsación del motor), tira LED con
  textura arcoíris en el frontal y resplandor aditivo en la mesa. Se recalcula si cambia el
  modelo de teclado. Todo se actualiza en `scene.onBeforeRender`, sincronizado con el motor.
* **Teclado RGB en 2D**: dos ganchos nuevos en el motor 2D (`onKeyboardBack`,
  `onKeyboardFront`) reciben el lienzo en el espacio del teclado. Detrás: resplandor en la
  mesa. Delante: las teclas se tiñen con un degradado en modo *multiplicar* (conserva letras y
  sombras y no rompe la caché del teclado del motor) y una tira LED en el borde delantero.
* `rgb.js` reúne los modos de luz (ola, respiración, reactiva, apagada) para los tres estilos.
* Otro parche en el motor 3D: el collar calcula su posición aunque esté oculto (los accesorios
  de cuello la siguen). `vendor/engine/entry.ts` exporta además su `THREE`, para crear los
  modelos con la misma instancia de three.js.

### Gorrito de Navidad y textos del motor en español (29/11/2026)

* **Gorrito de Navidad** (`gorro-navidad`), en todos los estilos:
  * 2D, clásico y chibi (`santaHat` en `src/shared/accessories/index.js`): copa de terciopelo
    rojo cuya punta cae hacia la derecha con un pompón, borde de pelo blanco ondulado con rizos y
    una ramita de acebo con bayas.
  * 3D (`santaHat` en `engine3dExtras.js`): cúpula torneada, punta hecha con un tubo que se
    estrecha a lo largo de una curva (`taperedTube`) y cae junto a la cabeza, borde de pelo con
    relieve irregular, pompón y acebo. Oculta las orejas, como los gorros de lana.
* **Modo privacidad**: el letrero que el motor 3D pone sobre el teclado estaba en chino; ahora
  dice "Modo privacidad · teclas ocultas", como en 2D (también para todas las razas del motor).
  Se tradujeron además los resúmenes de estado del gato (`getStateSummary`) y los textos por
  defecto de las burbujas de estado. Los demás textos en chino del motor son comentarios o
  funciones que SunnyCast no usa (golosinas, placas con nombre, nombres en idioma chino).
* `npm run snapshot` guarda `3d-navidad.png`, `2d-navidad.png`, `3d-privacidad.png` y
  `2d-privacidad.png`, y comprueba que el gorrito de Navidad oculta las orejas en 3D.

### Teclado del estilo 2D con el acabado del clásico (29/11/2026)

* Nuevo parche en el motor 2D: `classicKeyboard` (SunnyCast lo activa) dibuja el teclado como el del
  estilo clásico: carcasa oscura con degradado, teclas crema con volumen (laterales más oscuros y
  cara más clara arriba), modificadores algo más grises, Esc y Enter naranjas y sin letras.
  La tecla pulsada se vuelve ámbar o, con la luz RGB encendida, del color de la luz
  (`classicPressColor`, que `EngineView` actualiza en cada fotograma).
* Luz RGB en ese teclado: en vez de teñir las teclas, la luz asoma entre ellas y por sus
  laterales (composición `lighten`, que sólo aclara lo oscuro) con un tinte muy suave en las caras,
  más la tira LED y el reflejo en la mesa, como en el clásico.
