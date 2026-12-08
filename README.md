<div align="center">

<img src="src/assets/icon.png" alt="Logo de SunnyCast" width="128" />

# SunnyCast

**Un gato que escribe contigo.**

Mascota de escritorio para streamers: se sienta detrás de su propio teclado, pulsa las mismas teclas que tú, usa su ratón y aparece en OBS con fondo transparente.

<br />

![Windows](https://img.shields.io/badge/Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![esbuild](https://img.shields.io/badge/esbuild-FFCF00?style=flat-square&logo=esbuild&logoColor=black)
![OBS Studio](https://img.shields.io/badge/OBS_Studio-302E31?style=flat-square&logo=obsstudio&logoColor=white)

</div>

---

## Qué es

SunnyCast es un gato de escritorio que escribe al mismo ritmo que tú: pulsa la tecla exacta que pulsas, con la pata del lado correcto. Aparece en OBS con fondo transparente y tiene un modo privacidad para ocultar lo que escribes en directo.

## Módulos

| | Módulo | Qué hace |
|:-:|---|---|
| ⌨️ | **Teclea contigo** | Pulsa la tecla exacta que pulsas tú, con la pata del lado correcto. |
| 🖱️ | **Usa su ratón** | Maneja el ratón con una pata mientras escribe con la otra, y sigue tu cursor con la mirada. |
| 🎨 | **Gatos y accesorios** | 4 estilos (2D, 3D, clásico y chibi), 8 gatos y 24 accesorios combinables. |
| 🌈 | **Teclado RGB** | Modos ola, respiración y reactivo. |
| 🎥 | **Fuente para OBS** | Página local con transparencia real, lista para una fuente de navegador. |
| 🔒 | **Modo privacidad** | `Ctrl+Alt+P`: el gato deja de mostrar qué teclas pulsas. |

Además: vive en la bandeja del sistema, se duerme si no haces nada, se acaricia manteniendo pulsada su cabeza y guarda tu configuración sola.

## Stack

| Capa | Herramientas |
|---|---|
| Aplicación | Electron 45 · JavaScript · Node.js 20 o superior |
| Gráficos | Three.js 0.187 (estilo 3D) · motor 2D/3D de terceros en `vendor/engine` (MIT, TypeScript) |
| Sistema | uiohook-napi (teclado y ratón globales) · servidor HTTP local con SSE para OBS |
| Compilación y pruebas | esbuild (motor) · node:test |

Electron da una ventana transparente que deja pasar los clics, y el motor del gato se compila una vez con esbuild para que la app y la fuente de OBS usen el mismo código.

## Correr en desarrollo

Requisitos: Windows 10 u 11 y [Node.js](https://nodejs.org) 20 o superior (versión LTS).

Para usarlo sin programar, haz doble clic en `Instalar SunnyCast.cmd`. Instala lo necesario y crea el acceso directo **SunnyCast** en el escritorio.

```bash
npm install
```

Instala las dependencias y compila el motor 2D/3D automáticamente.

```bash
npm start
```

Abre SunnyCast. Si el gato no reacciona al teclado, guarda el proyecto en una ruta corta (por ejemplo `C:\Proyectos\sunnycast`): con rutas de más de 260 caracteres Windows rechaza el gancho de teclado. Las apps que se ejecutan como administrador no dejan ver sus teclas a SunnyCast.

```bash
npm test
```

Comprueba las 33 pruebas del proyecto.

## Estructura

```
src/
├── main/        proceso principal: ventanas, bandeja, teclado, OBS y configuración
├── preload/     puentes seguros entre procesos
├── renderer/    ventanas: pet/ (el gato), settings/ (menú), snapshot/ (capturas)
├── obs/         página de la fuente de navegador para OBS
├── shared/      motor, gatos, accesorios y recursos (también los usa OBS)
└── assets/      icono de la aplicación
vendor/engine/   motor 2D/3D de terceros (MIT), en TypeScript
scripts/         compila el motor y crea el acceso directo
test/            pruebas con node:test
docs/            guía, personalización, análisis y capturas
```

## Documentación

- [`docs/GUIA.md`](docs/GUIA.md): instalación, uso, OBS, personalización del menú y privacidad.
- [`docs/PERSONALIZAR.md`](docs/PERSONALIZAR.md): cómo añadir gatos, animaciones y accesorios.
- [`docs/ANALISIS.md`](docs/ANALISIS.md): análisis del proyecto de referencia y decisiones de diseño.
- [`docs/snapshots/`](docs/snapshots/): capturas de los gatos, estilos y accesorios.
- [`LICENSE`](LICENSE): licencia MIT. El motor de [`vendor/engine`](vendor/engine/LICENSE) también es MIT.
