<div align="center">

# ☀️🐱 SunnyCast

**Un gato que escribe contigo.** Mascota de escritorio para streamers: se sienta detrás de su
propio teclado, pulsa las mismas teclas que tú, usa su ratón y aparece en OBS con fondo transparente.

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)
![OBS](https://img.shields.io/badge/OBS-listo-302E31?logo=obsstudio&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

<img src="docs/snapshots/2d-navidad.png" width="420" alt="SunnyCast: el gato Sunny con gorrito de Navidad y teclado RGB">

</div>

## ✨ Qué hace

- ⌨️ **Teclea contigo**: pulsa la tecla exacta que pulsas tú, con la pata del lado correcto.
- 🖱️ **Usa su ratón** mientras escribe con la otra pata, y sigue tu cursor con la mirada.
- 😺 **Está vivo**: parpadea, respira, mueve la cola, bosteza, se acicala y se duerme si no haces nada.
- 🎨 **4 estilos**, **8 gatos** y **24 accesorios** combinables (gorrito de ranita, de Navidad, gafas, lazos…).
- 🌈 **Teclado RGB** con modos ola, respiración y reactivo.
- 🎥 **Fuente para OBS** con transparencia real.
- 🔒 **Modo privacidad** (`Ctrl+Alt+P`): el gato deja de mostrar qué teclas pulsas.

## 🖼️ Estilos

| 2D | 3D | Clásico | Chibi |
|:---:|:---:|:---:|:---:|
| <img src="docs/snapshots/2d-reposo.png" width="190"> | <img src="docs/snapshots/3d-reposo.png" width="190"> | <img src="docs/snapshots/gato-Sunny.png" width="190"> | <img src="docs/snapshots/chibi-Sunny.png" width="190"> |

| Gorrito de ranita | Accesorios en 3D | Teclado RGB | Modo privacidad |
|:---:|:---:|:---:|:---:|
| <img src="docs/snapshots/2d-ranita.png" width="190"> | <img src="docs/snapshots/3d-navidad.png" width="190"> | <img src="docs/snapshots/3d-teclado-rgb.png" width="190"> | <img src="docs/snapshots/2d-privacidad.png" width="190"> |

## 🚀 Instalación

Necesitas Windows 10/11 y [Node.js](https://nodejs.org) 20 o superior (versión LTS).

1. Haz doble clic en **`Instalar SunnyCast.cmd`**. Instala lo necesario y crea el acceso directo **SunnyCast** en tu escritorio.
2. Abre SunnyCast desde ese acceso directo. Solo tienes que instalar una vez.

Si no tienes Node.js, el instalador abre su web para que lo descargues.

<details>
<summary>Para desarrolladores</summary>

```powershell
npm install
npm start
```

También puedes abrirlo con doble clic en **`SunnyCast.cmd`**.

</details>

- **Arrastra** al gato para moverlo y **clic derecho** para abrir su menú.
- **Mantén pulsada su cabeza** para acariciarlo.
- Todo se personaliza desde el menú y se guarda solo.

## 🎥 En OBS

1. Abre SunnyCast y copia la URL de la pestaña **OBS** del menú (`http://127.0.0.1:39271/obs/`).
2. En OBS: **Fuentes → + → Navegador**, pega la URL y usa **840 × 880**.
3. Listo: el fondo ya es transparente y el gato reacciona en directo.

## 📚 Más

- [Guía completa](docs/GUIA.md): opciones, OBS, privacidad y solución de problemas.
- [Personalizar](docs/PERSONALIZAR.md): crea tus propios gatos y accesorios.
- `npm test` y `npm run snapshot` comprueban que todo funciona.

## 📄 Licencia

[MIT](LICENSE). Los estilos 2D y 3D usan un motor de animación de terceros con licencia MIT
([`vendor/engine`](vendor/engine/LICENSE)).
