// Dev-server-only endpoint that lets level_editor.html save rooms straight
// into src/world/rooms/ and list them in rooms/index.js. Never part of a build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EDITOR_MARKER = '// Made in the level creator (level_editor.html).';
const ROOMS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/world/rooms');
const INDEX = path.join(ROOMS_DIR, 'index.js');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 2e6) reject(new Error('too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

// Which file (if any) already claims this grid key
function fileWithKey(key) {
  for (const f of fs.readdirSync(ROOMS_DIR)) {
    if (!f.endsWith('.js') || f === 'index.js') continue;
    const src = fs.readFileSync(path.join(ROOMS_DIR, f), 'utf8');
    if (src.includes(`export const key = '${key}';`)) return f;
  }
  return null;
}

function addToIndex(slug) {
  const src = fs.readFileSync(INDEX, 'utf8');
  const imp = `import * as ${slug} from './${slug}.js';`;
  if (src.includes(imp)) return false;
  const lines = src.split('\n');
  const lastImport = lines.map(l => l.startsWith('import ')).lastIndexOf(true);
  const close = lines.lastIndexOf('];');
  if (lastImport < 0 || close < 0) throw new Error('rooms/index.js has an unexpected shape');
  lines.splice(close, 0, `  ${slug},`);
  lines.splice(lastImport + 1, 0, imp);
  fs.writeFileSync(INDEX, lines.join('\n'));
  return true;
}

export function roomWriter() {
  const justWrote = new Map();   // abs path → time we wrote it
  let lastReload = 0;
  return {
    name: 'hive-queen-room-writer',
    apply: 'serve',
    // Our own writes would normally full-reload every open page, wiping the
    // editor mid-session. Reload just the game page instead.
    hotUpdate({ file }) {
      const at = justWrote.get(path.resolve(file));
      if (!at || Date.now() - at > 5000) return;
      if (this.environment.name === 'client' && Date.now() - lastReload > 1000) {
        lastReload = Date.now();
        this.environment.hot.send({ type: 'full-reload', path: '/hive_queen.html' });
      }
      return [];
    },
    configureServer(server) {
      server.middlewares.use('/__editor/save-room', async (req, res) => {
        const reply = (status, body) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        try {
          const { slug, key, code } = JSON.parse(await readBody(req));
          if (!/^[a-z][A-Za-z0-9]{0,40}$/.test(slug || '')) return reply(400, { error: 'Bad file name.' });
          if (slug === 'index') return reply(400, { error: '"index" is reserved — rename the room.' });
          if (!/^-?\d{1,3},-?\d{1,3}$/.test(key || '')) return reply(400, { error: "Key must look like '6,0'." });
          if (typeof code !== 'string' || !code.startsWith(EDITOR_MARKER) ||
              !code.includes(`export const key = '${key}';`)) return reply(400, { error: 'Unexpected room code.' });

          const file = path.join(ROOMS_DIR, slug + '.js');
          const exists = fs.existsSync(file);
          if (exists && !fs.readFileSync(file, 'utf8').startsWith(EDITOR_MARKER))
            return reply(409, { error: `${slug}.js was written by hand, so the editor won't overwrite it. Rename the room to save it as a new file.` });
          const owner = fileWithKey(key);
          if (owner && owner !== slug + '.js')
            return reply(409, { error: `Key '${key}' is already used by ${owner}. Pick another key.` });

          justWrote.set(file, Date.now());
          justWrote.set(INDEX, Date.now());
          fs.writeFileSync(file, code);
          const listed = addToIndex(slug);
          // Drop Vite's cached transforms now rather than when the file watcher
          // catches up, so an immediate re-import from the editor sees the save
          const graph = server.environments.client.moduleGraph;
          for (const f of [file, INDEX])
            for (const m of graph.getModulesByFile(f) || []) graph.invalidateModule(m, new Set(), Date.now(), true);
          reply(200, { file: `src/world/rooms/${slug}.js`, created: !exists, listed });
        } catch (e) {
          reply(500, { error: String(e.message || e) });
        }
      });
    },
  };
}
