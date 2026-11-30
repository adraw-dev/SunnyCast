// Compila el motor 2D/3D de terceros (vendor/engine, TypeScript + three.js, licencia MIT) a un
// único módulo ES que cargan la ventana del gato, el menú y la página de OBS.
//   npm run build:engine   (también se ejecuta solo tras `npm install`)

import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outdir = path.join(root, 'src/shared/vendor/engine');

// Vite también permite `import.meta.glob('./carpeta/*.mp3', { eager: true, import: 'default',
// query: '?url' })`. Lo expandimos en tiempo de compilación a imports normales de archivo,
// sin tocar el código del motor.
const viteGlob = {
  name: 'vite-import-meta-glob',
  setup(b) {
    b.onLoad({ filter: /[\\/]vendor[\\/]engine[\\/].*\.ts$/ }, (args) => {
      const src = fs.readFileSync(args.path, 'utf8');
      if (!src.includes('import.meta.glob')) return undefined;
      const dir = path.dirname(args.path);
      const imports = [];
      let n = 0;
      const code = src.replace(/import\.meta\.glob(?:<[^>]*>)?\(\s*'([^']+)'\s*,\s*\{[^}]*\}\s*\)/g, (_m, pattern) => {
        const files = fs.globSync(pattern, { cwd: dir }).map((f) => `./${f.replace(/\\/g, '/').replace(/^\.\//, '')}`).sort();
        const entries = files.map((f) => {
          const id = `__glob${n++}`;
          // Los .json también se importan como archivo (URL), igual que hace Vite con ?url.
          imports.push(`import ${id} from ${JSON.stringify(`${f}?url`)};`);
          return `${JSON.stringify(f)}: ${id}`;
        });
        return `({ ${entries.join(', ')} })`;
      });
      return { contents: `${imports.join('\n')}\n${code}`, loader: 'ts', resolveDir: dir };
    });
  },
};

// Los imports con ?url (también los generados arriba) se cargan como archivo, sea cual sea su tipo.
const urlAsFile = {
  name: 'url-as-file',
  setup(b) {
    b.onResolve({ filter: /\?url$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.replace(/\?url$/, '')),
      namespace: 'url-file',
    }));
    b.onLoad({ filter: /.*/, namespace: 'url-file' }, (args) => ({
      contents: fs.readFileSync(args.path),
      loader: 'file',
      resolveDir: path.dirname(args.path),
    }));
  },
};

fs.rmSync(outdir, { recursive: true, force: true });
const result = await build({
  entryPoints: [path.join(root, 'vendor/engine/entry.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'chrome120',
  outfile: path.join(outdir, 'engine.js'),
  minify: true,
  legalComments: 'eof', // conserva los avisos de licencia (MIT del motor y de three.js)
  loader: { '.mp3': 'file', '.webp': 'file', '.png': 'file', '.glb': 'file' },
  assetNames: 'assets/[name]-[hash]',
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' },
  plugins: [viteGlob, urlAsFile],
  logLevel: 'warning',
  metafile: true,
});
const bytes = Object.values(result.metafile.outputs).reduce((n, o) => n + o.bytes, 0);
console.log(`[build:engine] motor compilado en src/shared/vendor/engine (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
