/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node (CommonJS) script, run by hand */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const REPO = require('path').resolve(__dirname, '../..');
module.exports = async function withRenderer(fn, { sex = 'male' } = {}) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 440 } });
  p.on('console', (m) => { if (m.type() === 'error') console.log('page:', m.text()); }); p.on('pageerror', (e) => console.log('pageerror:', e.message));
  await p.route('http://r.local/**', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/') return route.fulfill({ body: fs.readFileSync(path.join(__dirname, 'page.html')), contentType: 'text/html' });
    if (u.pathname === '/model.glb') return route.fulfill({ body: fs.readFileSync(`${REPO}/public/models/anatomy-${sex}.v2.glb`), contentType: 'model/gltf-binary' });
    if (u.pathname.startsWith('/three/')) return route.fulfill({ body: fs.readFileSync(`${REPO}/node_modules/three/${u.pathname.slice(7)}`), contentType: 'application/javascript' });
    return route.fulfill({ status: 404 });
  });
  const map = fs.readFileSync(`${REPO}/src/components/body/anatomy-map.ts`, 'utf8');
  const grab = (name) => JSON.parse(map.match(new RegExp(`export const ${name}[^=]*= (\\{.*?\\})(?: as const)?;`, 's'))[1]);
  await p.addInitScript(({ P, C, L }) => { window.PALETTE = P; window.CELLS = C; window.LAYERS = L; }, { P: grab('PALETTE'), C: grab(sex === 'male' ? 'MALE_CELLS' : 'FEMALE_CELLS'), L: grab('LAYER_CELLS') });
  await p.goto('http://r.local/');
  await p.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
  const shot = async (spec, file) => { const url = await p.evaluate((s) => window.render(s), spec); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); };
  try { await fn({ page: p, shot }); } finally { await b.close(); }
};
