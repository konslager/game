// Surenka naršyklinę (be serverio) versiją į dist-browser/ – ji publikuojama kaip artifact.
//   node scripts/build-browser.js
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url).pathname;
const out = `${root}dist-browser/`;
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const copy = (from, to = from) => cpSync(root + from, out + to, { recursive: true });
copy('browser/index.html', 'index.html');
copy('browser/client.js', 'browser/client.js');
copy('browser/db.js', 'browser/db.js');
copy('browser/auth.js', 'browser/auth.js');
copy('public/style.css', 'style.css');
// .sql failų artifact neaptarnauja – schema įdedama kaip JS modulis
writeFileSync(`${out}browser/schema.js`, `// Sugeneruota iš db/schema.sql (scripts/build-browser.js)\nexport default ${JSON.stringify(readFileSync(`${root}db/schema.sql`, 'utf8'))};\n`);
for (const dir of ['engine', 'data', 'game']) copy(`src/${dir}`);
copy('src/web/views.js');
copy('node_modules/sql.js/dist/sql-wasm.js', 'vendor/sql-wasm.js');
copy('node_modules/sql.js/dist/sql-wasm.wasm', 'vendor/sql-wasm.wasm');
console.log('dist-browser/ paruoštas');
