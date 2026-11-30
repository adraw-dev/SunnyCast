// Punto de entrada de SunnyCast a los motores 2D y 3D (código de terceros, licencia MIT: ver
// LICENSE en esta carpeta). Sólo expone lo que usamos.
export { CatEngine3D } from './src/catEngine3d';
export { CatEngine2D } from './src/catEngine';
export { catAudio } from './src/audio';
// three.js del propio motor, para crear accesorios 3D con la misma instancia.
export * as THREE from 'three';
