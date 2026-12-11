import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', 'occt-import-js', 'dist');
const dstDir = path.join(rootDir, 'public', 'occt');

fs.mkdirSync(dstDir, { recursive: true });

for (const file of ['occt-import-js.js', 'occt-import-js.wasm']) {
  const from = path.join(srcDir, file);
  const to = path.join(dstDir, file);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, to);
  }
}
