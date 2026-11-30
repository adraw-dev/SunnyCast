# Guía completa de SunnyCast

Gato 2D sentado detrás de su propio teclado y su ratón. **Pulsa exactamente la misma tecla que
tú** (con la pata del lado correcto: su teclado está girado hacia él), **usa su ratón con una pata
mientras escribe con la otra**, sigue el cursor con la mirada, parpadea, respira, mueve la cola, se
duerme si no haces nada (con la cola apoyada en la mesa) y sacude la cabeza al despertar, y entorna
los ojos y se apoya en tu mano si mantienes pulsada su cabeza. Tiene **4 estilos** (2D, 3D, clásico y chibi),
**8 gatos** —el principal, **Sunny**, basado en una foto real—, **24 accesorios** combinables
(incluidos el **gorrito de Navidad** y el **gorrito de ranita**, cuyos ojos también te miran y parpadean) y una **fuente
transparente para OBS Studio**.

Los estilos 2D y 3D usan un motor de animación de terceros con licencia MIT (`vendor/engine`);
el estilo clásico, el chibi y los accesorios son propios. Ver [docs/ANALISIS.md](ANALISIS.md)
y [LICENSE](../LICENSE).

![Galería](snapshots/galeria.png)

## Estilos

| Estilo | Qué es |
|---|---|
| **2D** (por defecto) | Gato plano y expresivo: pulsa la tecla exacta en su teclado (girado hacia él), usa su ratón, se estira, duerme, se acicala… Lleva tus accesorios (gorrito de ranita, gorrito de Navidad, gafas, collares, lazos…). |
| **3D** | El mismo gato en 3D, con pelaje sombreado, teclado y ratón 3D. Sus accesorios son modelos 3D. |
| **Clásico** | Nuestro dibujo anterior. |
| **Chibi** | Cabezón y redondito. |

* Los estilos 2D y 3D usan el motor de `vendor/engine` (MIT). SunnyCast le pasa los mismos eventos
  (tecla exacta, cursor, clics, rueda, caricias) y convierte cada gato en una "skin" del motor.
* En **Interacción → Estilos 2D y 3D**: modelo de teclado (65 %, 98, 108 o MacBook),
  auriculares, sonidos (apagados por defecto) y la burbuja con la tecla pulsada (apagada por
  defecto: en directo revelaría lo que escribes).
* Accesorios: todos funcionan en todos los estilos. En 3D cada uno es un modelo 3D (el gorrito de
  ranita mira y parpadea igual que en 2D) y el collar con cascabel es el del propio gato 3D.
* El teclado RGB (Interacción → Iluminación RGB) funciona en 2D, 3D y clásico.
* Los estilos 2D y 3D miden 420 × 440 (en OBS: **840 × 880**). Su fondo también es transparente.
* El motor se compila al instalar (`npm install` ejecuta `npm run build:engine`).

## Requisitos

* Windows 10/11 x64
* [Node.js](https://nodejs.org) 20 o superior (probado con 24.14)
* OBS Studio 28+ (probado con 32.2.2) si lo vas a usar en streams

## Instalar y ejecutar

1. Instala [Node.js](https://nodejs.org) (versión LTS). Sólo la primera vez.
2. Haz doble clic en **`Instalar SunnyCast.cmd`**. Instala las dependencias, compila el motor 2D/3D
   y crea el acceso directo **SunnyCast** en el escritorio. Si falta Node.js, abre su web.
3. Abre SunnyCast con ese acceso directo. No vuelve a hacer falta instalar nada.

Para desarrolladores, también puedes usar `npm install` y `npm start`, o doble clic en
**`SunnyCast.cmd`** (no abre consola).

* El gato aparece abajo a la derecha. **Arrástralo** para moverlo; **clic corto** = corazón;
  **mantén pulsada su cabeza** para acariciarlo; **clic derecho** para su menú.
* Las zonas transparentes de la ventana dejan pasar los clics a lo que haya debajo.
* El icono de la **bandeja del sistema** abre la personalización, muestra/oculta el gato,
  activa "atravesar clics" o cierra la app.
* La primera vez se abre el menú de personalización. Todo se guarda solo en
  `%APPDATA%\sunnycast\config.json`.

## Usarlo en OBS Studio

### Opción recomendada: Fuente de navegador (transparencia real)

1. Con SunnyCast abierto, en el menú → pestaña **OBS** copia la URL
   (por defecto `http://127.0.0.1:39271/obs/`).
2. En OBS: **Fuentes → + → Navegador**. Pega la URL. Tamaño **840 × 880** con los estilos 2D y
   3D, **720 × 708** con el clásico o **520 × 644** con el chibi.
3. Deja el CSS personalizado por defecto. El fondo ya es transparente.
4. Colócala y escálala donde quieras.

El gato de OBS recibe en tiempo real tus teclas, clics, el cursor y las caricias, y cambia al
instante si eliges otro gato o accesorio. Puedes **ocultar** el gato del escritorio
(Ventana → Gato visible) y seguir usándolo en OBS. Si cierras SunnyCast, la fuente se queda en
reposo y se reconecta sola al volver a abrirlo.

Consejos:

* Gatos oscuros sobre escenas oscuras: activa **Ventana → Borde tipo sticker**.
* `?teclado=0` al final de la URL oculta el tecladito sólo en OBS.

### Alternativa: Captura de ventana

La captura de ventana de OBS no siempre conserva la transparencia. Si la prefieres: activa
**Mostrar en la barra de tareas**, pon **Fondo de la ventana → Croma verde**, captura la
ventana "SunnyCast" y añade el filtro **Clave cromática** (verde) a esa fuente.

## Personalización

| Pestaña | Qué ajusta |
|---|---|
| Gatos | Estilo (2D / 3D / clásico / chibi) y gato: **Sunny**, Noche, Mandarina, Pingüino, Retazos, Capuchino, Nube, Bollito (cada uno con gestos propios) |
| Accesorios | Sombreros (copa, bombín, gorros de 4 colores, **Navidad**, **ranita**, fiesta, corona, mago, chef), orejas (lazos, flor, diadema de conejo, cuernitos, pinza de estrella), cara (gafas redondas, de sol, de corazón), cuello (cascabel, pajarita, bufanda) |
| Ojos | Color propio o el del gato, y forma (redondos / almendrados) — en la pestaña Gatos |
| Interacción | Teclado, ratón, clics, teclado visible, **mano del ratón (diestro/zurdo)**, **distribución ISO/ANSI**, **modo privacidad**, velocidad de animación, tiempo hasta dormirse |
| Ventana | Tamaño (40 %–300 %), siempre encima, atravesar clics, barra de tareas, visible, posición, borde sticker, fondo croma |
| OBS | Activar servidor, puerto, URL e instrucciones |

Para crear **gatos, animaciones o accesorios nuevos** lee
[docs/PERSONALIZAR.md](PERSONALIZAR.md).

## Teclado y ratón del gato

* Su teclado es un 60 % QWERTY real (distribución **ISO** para español/latinoamericano o **ANSI**)
  y cada tecla se identifica por su **posición física** (`KeyboardEvent.code`), así que funciona
  con cualquier idioma de teclado: la Ñ es la tecla `Semicolon`.
* Está **girado hacia el gato**: la barra espaciadora queda de su lado y la fila de números del
  nuestro; la A está a SU izquierda (a la derecha de la pantalla) y la pulsa su pata izquierda.
* Las teclas que un 60 % no tiene (F1–F12, flechas, teclado numérico…) se iluminan en la más
  cercana. Las teclas siguen hundidas mientras las mantienes pulsadas (Shift + letra, etc.).
* Su ratón está a su derecha (diestro) o a su izquierda (zurdo) y también mira hacia él: su botón
  izquierdo se ve a la derecha de la pantalla.
* **Iluminación RGB** (menú → Interacción), en los estilos 2D, 3D y clásico: *ola arcoíris*,
  *respiración*, *reactiva* (se enciende al pulsar) o *apagada*. En 2D y clásico la luz asoma
  entre las teclas color crema; en 3D las teclas toman color. Una tira LED recorre el frontal y la
  luz se refleja en la mesa. Con el modo privacidad se apaga.

## Privacidad

SunnyCast escucha el teclado globalmente para que el gato pulse la misma tecla que tú. **No guarda ni
registra nada**: cada evento sólo viaja a la ventana del gato y a OBS en `127.0.0.1` (este PC).
Pero en un directo, quien mire el teclado del gato podría deducir lo que escribes. Por eso existe
el **modo privacidad** (menú → Interacción, menú de la bandeja o **Ctrl+Alt+P**): el gato sólo
sabe con qué mano escribes y pulsa teclas al azar de ese lado, y su teclado muestra el letrero
"Modo privacidad · teclas ocultas". Actívalo antes de escribir contraseñas en directo.

## Comprobaciones

```powershell
npm test           # 33 pruebas: distribución QWERTY, orientación, patas, ratón, sueño, caricias, configuración…
npm run snapshot   # exporta capturas y verifica transparencia, ventana real, OBS y menú
```

`npm run snapshot` deja las imágenes y un `report.json` en `docs/snapshots/`. Verifica que:

* las esquinas de todas las capturas y de la **ventana real** del gato tienen alfa 0;
* la página de OBS se sirve, recibe la configuración por SSE, se renderiza transparente y no se
  puede salir de las carpetas permitidas (`/shared/../main` → bloqueado);
* el menú de personalización carga sin errores de consola.

Cierra SunnyCast antes de `npm run snapshot` (usan el mismo puerto de OBS).

## Estructura

```
src/main/       proceso principal: ventanas, bandeja, entradas, OBS, configuración
src/preload/    puentes seguros entre procesos
src/shared/     motor del gato (también lo usa OBS): engine/, cats/, accessories/, assets/
src/renderer/   ventana transparente (pet), menú (settings), galería (snapshot)
src/obs/        página de la fuente de navegador
test/           pruebas (node:test)
docs/           análisis, guía de personalización y capturas
```

## Problemas frecuentes

* **El gato no reacciona al teclado** → en el menú, la barra lateral indica si la captura global
  está activa. Si la carpeta del proyecto tiene una ruta muy larga (>260 caracteres) Windows
  rechaza el gancho; SunnyCast copia el módulo a `%APPDATA%\sunnycast` automáticamente, pero lo ideal es
  guardar el proyecto en una ruta corta como `C:\Proyectos\sunnycast`. En juegos o apps ejecutadas
  como administrador, Windows no deja ver las teclas a programas sin privilegios.
* **"El puerto ya está en uso"** → cambia el puerto en la pestaña OBS y actualiza la URL en OBS.
* **No encuentro el gato** → bandeja → *Recolocar en la esquina*.

## Licencia

MIT. Ver [LICENSE](../LICENSE).
