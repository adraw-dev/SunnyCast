# Motor 2D y 3D (código de terceros)

Motor de animación de terceros con licencia MIT (ver `LICENSE`, que debe conservarse tal cual
porque la licencia lo exige). Lo usan los estilos **2D** y **3D** de SunnyCast.

* `src/`: el motor, con los nombres adaptados a SunnyCast y dos ganchos añadidos en `catEngine.ts`
  para dibujar accesorios sobre la cabeza (`onHeadBack`, `onHeadFront`), ocultar las orejas
  (`hideEars`) y encajar la escena en cualquier tamaño de lienzo (`fitMode = 'contain'`).
* `entry.ts`: lo que expone a SunnyCast.
* Se compila con `npm run build:engine` (esbuild) a `src/shared/vendor/engine/`.
* Los recursos de `src/assets/dafeiyu/` tienen su propia licencia MIT (ver ese directorio).
