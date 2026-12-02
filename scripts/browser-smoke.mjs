#!/usr/bin/env node
/**
 * Real-browser smoke test for capture and scan. Needs a local Chrome and a built dist/.
 *
 *   npm run build && node scripts/browser-smoke.mjs
 *   CHROME_PATH="/path/to/chrome" node scripts/browser-smoke.mjs
 *
 * It serves dist/ from a small local server (the landing page at /, the app at /app/), drives headless Chrome through the DevTools
 * protocol (no dependencies; Node's built-in WebSocket), and checks:
 *   - every request stays on the local server (no CDN)
 *   - a photo and a scanned PDF are read with OCR in the browser
 *   - a PDF with a text layer does not start OCR
 *   - the layout at 375 px: no sideways scrolling, touch targets of at least 44 px
 *   - the camera, with Chrome's fake camera device, stops its tracks when done
 *   - with no camera, the fallback line appears
 *   - save and restore on this device, export, and "delete everything"
 *   - the report and the appeal sheet under print rules: only the print area shows, text is
 *     7:1 or better on white, and Chrome's own PDF output (read back with pdf.js) holds the
 *     report and the stamps and none of the screen controls
 * It does NOT test a real phone camera or a real printer. See docs/MANUAL_TEST.md for that.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makeValidationImages } from './make-validation-images.mjs';
import { makeRealDocImages } from './make-real-doc-images.mjs';
import { LETTERS } from './validation-letters.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
pdfjs.GlobalWorkerOptions.workerSrc = resolve(root, 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs');

/** Text and page count of a PDF, read back with pdf.js. */
async function readPdf(bytes) {
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    useSystemFonts: true,
    standardFontDataUrl: resolve(root, 'node_modules/pdfjs-dist/standard_fonts') + '/',
  });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map(item => item.str ?? '').join(' ').replace(/\s+/g, ' '));
  }
  await task.destroy();
  return { text: pages.join(' '), pages: doc.numPages };
}
// DIST_DIR points the server at another build, for the before/after screenshots (run 7 only).
const dist = process.env.DIST_DIR ? resolve(process.env.DIST_DIR) : resolve(root, 'dist');
// The landing page is at the root of dist/ and the app is at /app/. APP_PATH=/ points the script at an
// older build that still had the app at the root (for example with DIST_DIR for run 7).
const APP = process.env.APP_PATH ?? '/app/';
/** A path inside the app, for example at('/sw.js') is '/app/sw.js'. */
const at = p => APP.replace(/\/$/, '') + p;
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PNG = resolve(root, 'src/capture/__tests__/fixtures/fema_8_tips_page1.png');
const SCANNED_PDF = resolve(root, 'src/capture/__tests__/fixtures/fema_8_tips_page1_scanned.pdf');
const TEXT_PDF = resolve(root, 'docs/samples/fema_8_tips_appealing_decision.pdf');

if (!existsSync(resolve(dist, '.' + at('/index.html')))) throw new Error(`dist${APP}index.html is missing. Run npm run build first.`);
if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}. Set CHROME_PATH.`);

// --- tiny static server -------------------------------------------------------------------

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.gz': 'application/gzip', '.md': 'text/plain',
  '.txt': 'text/plain', '.wasm': 'application/wasm',
};
// Every path the browser (page or worker) asked this server for. The page's own network log
// does not see requests made inside web workers, so the server is the reliable record.
const served = [];
const handler = async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    served.push(path);
    const file = resolve(dist, '.' + path);
    if (file !== dist && !file.startsWith(dist + sep)) throw new Error('outside dist');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
};
async function startServer() {
  const s = createServer(handler);
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  return { server: s, origin: `http://127.0.0.1:${s.address().port}` };
}
const { server, origin } = await startServer();

// --- Chrome + minimal DevTools client ------------------------------------------------------

const results = [];
/** Every browser this script opened and has not closed yet, so a failed check cannot leave one running. */
const openPages = new Set();
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Runs 1 to 3 measure what the app itself asks the server for, so the service worker (whose
// install step fetches every file on purpose) is switched off there. Run 4 uses it for real.
async function launch(extraArgs = [], { serviceWorker = false } = {}) {
  const profile = mkdtempSync(resolve(tmpdir(), 'ghost-chrome-'));
  // A random port per browser, and a refusal to use one that already answers: otherwise a
  // browser left over from an earlier run (started without this run's flags) could be
  // attached to by mistake, and every check after that would test the wrong browser.
  const DEBUG_PORT = 9300 + Math.floor(Math.random() * 600);
  const alreadyThere = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`).then(() => true, () => false);
  if (alreadyThere) throw new Error(`Port ${DEBUG_PORT} is already in use by another browser. Run again.`);
  const chrome = spawn(
    CHROME,
    ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-gpu',
      // Every host except localhost fails to resolve, in pages AND workers. If OCR still
      // works, it needs no CDN and no network at all.
      '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
      ...extraArgs, 'about:blank'],
    { stdio: 'ignore' },
  );
  for (let i = 0; i < 80; i++) {
    try {
      await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      break;
    } catch {
      await sleep(250);
    }
  }
  const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
  const target = targets.find(t => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });

  let nextId = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(`${msg.error.message}`)) : ok(msg.result);
    } else if (msg.method) {
      for (const l of listeners) l(msg);
    }
  };
  const send = (method, params = {}) =>
    new Promise((ok, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve: ok, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const page = {
    send,
    requests: [],
    errors: [],
    on: l => listeners.push(l),
    async evaluate(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'evaluate failed');
      return r.result.value;
    },
    async waitFor(expression, what, timeoutMs = 60000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await page.evaluate(expression)) return Date.now() - start;
        await sleep(200);
      }
      const seen = await page.evaluate('document.body.innerText.replace(/\\\\s+/g, " ").slice(0, 1500)').catch(() => '');
      throw new Error(`Timed out waiting for ${what}. Page errors: ${page.errors.slice(0, 3).join(' | ') || 'none'}. Page text: ${seen}`);
    },
    async goto(url) {
      page.requests.length = 0;
      served.length = 0;
      await send('Page.navigate', { url });
      await sleep(300);
      await page.waitFor('document.readyState === "complete" && !!document.querySelector("h2")', 'page load');
    },
    async chooseFile(path) {
      const { root: doc } = await send('DOM.getDocument', {});
      // The documents panel's input (it accepts PDFs); the file bar's input only accepts .json.
      const { nodeId } = await send('DOM.querySelector', { nodeId: doc.nodeId, selector: 'input[type=file][accept*=".pdf"]' });
      await send('DOM.setFileInputFiles', { files: [path], nodeId });
    },
    clickButton: label =>
      page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`),
    async close() {
      openPages.delete(page);
      try { ws.close(); } catch { /* already closed */ }
      chrome.kill('SIGKILL');
      await sleep(300);
    },
  };

  page.on(msg => {
    if (msg.method === 'Network.requestWillBeSent') page.requests.push(msg.params.request.url);
    if (msg.method === 'Runtime.exceptionThrown') page.errors.push(msg.params.exceptionDetails.exception?.description ?? 'exception');
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      page.errors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
    }
  });
  openPages.add(page);
  await send('Network.enable');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');
  if (!serviceWorker) {
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `navigator.serviceWorker && (navigator.serviceWorker.register = () => new Promise(() => {}));`,
    });
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  return page;
}

const external = urls => urls.filter(u => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:') && u !== 'about:blank');

// SMOKE_RUNS=2 node scripts/browser-smoke.mjs runs only that part (1, 2 or 3; default all).
const RUNS = (process.env.SMOKE_RUNS ?? '1,2,3,4,5,6').split(',').map(s => s.trim());

let page;
try {
  // === Run 1: no camera device ===========================================================
  if (RUNS.includes('1')) {
  page = await launch();
  await page.goto(origin + APP);

  // Layout at 375 px.
  const layout = await page.evaluate(`(() => {
    // A checkbox is operated through its label, which is the touch target, so the label is measured.
    const target = e => (e.type === 'checkbox' && e.closest('label') ? e.closest('label') : e);
    const small = [...document.querySelectorAll('button, select, input:not([type=file]), [role=button]')]
      .filter(e => e.offsetParent !== null)
      .map(e => ({ tag: e.tagName, text: (e.textContent || e.id || '').trim().slice(0, 30), w: Math.round(target(e).getBoundingClientRect().width), h: Math.round(target(e).getBoundingClientRect().height) }))
      .filter(r => r.w < 44 || r.h < 44);
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, small };
  })()`);
  // Midnight theme and ghost motif, read from the real page.
  const theme = await page.evaluate(`(() => {
    const body = getComputedStyle(document.body);
    const ghosts = [...document.querySelectorAll('[data-ghost="true"]')];
    const first = ghosts[0];
    const cs = first && getComputedStyle(first);
    return {
      bodyBg: body.backgroundColor, bodyColor: body.color, scheme: getComputedStyle(document.documentElement).colorScheme,
      ghosts: ghosts.length,
      dashed: ghosts.every(g => getComputedStyle(g).borderTopStyle === 'dashed'),
      glyphsHidden: ghosts.every(g => { const s = g.querySelector('svg'); return s && s.getAttribute('aria-hidden') === 'true'; }),
      labelled: ghosts.every(g => /Missing|Stale|Conflict/i.test(g.textContent)),
      transition: cs ? cs.transitionDuration : '',
    };
  })()`);
  check('theme: the page is midnight navy with off-white text, and the browser is told it is dark',
    theme.bodyBg === 'rgb(13, 18, 38)' && theme.bodyColor === 'rgb(236, 238, 248)' && theme.scheme === 'dark', `${theme.bodyBg} on ${theme.bodyColor}, ${theme.scheme}`);
  check('theme: missing items are dashed ghost outlines with a hidden glyph and a text label',
    theme.ghosts > 0 && theme.dashed && theme.glyphsHidden && theme.labelled, `${theme.ghosts} ghost cards`);
  check('theme: the fade is 0.3 s or less', parseFloat(theme.transition) <= 0.3, theme.transition);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const reduced = await page.evaluate(`(() => { const g = document.querySelector('[data-ghost="true"]'); return getComputedStyle(g).transitionDuration; })()`);
  check('theme: with reduced motion asked for, the fade is switched off', parseFloat(reduced) < 0.01, reduced);
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  check('375 px: no horizontal scrolling', layout.scrollWidth <= layout.innerWidth, `scrollWidth ${layout.scrollWidth}, width ${layout.innerWidth}`);
  check('375 px: every visible control is at least 44 x 44', layout.small.length === 0, JSON.stringify(layout.small));
  // Task 11: the primary phone actions are at least 48 x 48.
  const primary = await page.evaluate(`(() => {
    const byText = t => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t);
    const els = { takePhoto: byText('Take photo'), chooseFile: byText('Choose file'), scanLang: document.querySelector('#scan-lang') };
    return Object.fromEntries(Object.entries(els).map(([k, e]) => [k, e ? [Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)] : null]));
  })()`);
  check('375 px: Take photo, Choose file and the scan language are at least 48 x 48', Object.values(primary).every(v => v && v[0] >= 48 && v[1] >= 48), JSON.stringify(primary));

  // Photo (PNG of a real FEMA page) -> tray -> OCR in the browser.
  await page.chooseFile(PNG);
  await page.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'page tray');
  check('photo appears in the page tray', true);

  const trayLayout = await page.evaluate(`(() => {
    const small = [...document.querySelectorAll('button, select')].filter(e => e.offsetParent !== null)
      .map(e => ({ text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))
      .filter(r => r.w < 44 || r.h < 44);
    return { scrollWidth: document.documentElement.scrollWidth, small };
  })()`);
  check('375 px with a page in the tray: no horizontal scrolling and 44 px controls', trayLayout.scrollWidth <= 375 && trayLayout.small.length === 0, JSON.stringify(trayLayout));

  const t0 = Date.now();
  await page.clickButton('Read text from pages');
  await page.waitFor('!!document.querySelector("#review-text")', 'OCR review box', 180000);
  const text = await page.evaluate('document.querySelector("#review-text").value');
  check('OCR in the browser reads the photo ("appeal", "deadline")', /appeal/i.test(text) && /deadline/i.test(text), `${Date.now() - t0} ms, ${text.length} chars`);
  check('the "scanned text can contain mistakes" line is shown', await page.evaluate('document.body.textContent.includes("Scanned text can contain mistakes. Check dates and names.")'));
  const warned = await page.evaluate('document.activeElement && document.activeElement.id === "review-text"');
  check('focus moves to the scanned text', warned);

  // The server's log covers the page and the OCR web worker.
  check('the local server delivered the OCR worker, core and English data', [at('/tesseract/worker.min.js'), at('/tesseract/tesseract-core-lstm.wasm.js'), at('/tessdata/eng.traineddata.gz')].every(p => served.includes(p)), served.filter(p => /tess/.test(p)).join(', '));
  check('no request seen by the page left the local server', external(page.requests).length === 0, external(page.requests).join(', '));
  // Control, run after the check above because it makes one deliberate external request:
  // prove the block is real, so the OCR result means something.
  const blocked = await page.evaluate(`fetch('https://cdn.jsdelivr.net/npm/tesseract.js-core/package.json', { mode: 'no-cors' }).then(() => false, () => true)`);
  check('control: an external host (the CDN tesseract.js would use by default) is unreachable in this browser', blocked === true);
  check('OCR worked with every non-local host blocked (no CDN, no network needed)', /appeal/i.test(text) && blocked === true);

  // Use text -> pending item.
  await page.clickButton('Use this text');
  await page.waitFor('!!document.querySelector("#pending-type")', 'pending item');
  const fixLayout = await page.evaluate(`(() => {
    const ids = ['#pending-type', '#pending-date'];
    const els = [...ids.map(s => document.querySelector(s)), ...[...document.querySelectorAll('button')].filter(b => /^Mark as checked|^Confirm$/.test(b.textContent.trim()))];
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, small: els.filter(e => e && (e.getBoundingClientRect().height < 48 || e.getBoundingClientRect().width < 48)).map(e => e.id || e.textContent.trim().slice(0, 30)), count: els.length };
  })()`);
  check('375 px, a scanned item to fix: no horizontal overflow, and the type, date, Mark as checked and Confirm controls are at least 48 px',
    fixLayout.scrollWidth <= fixLayout.innerWidth && fixLayout.small.length === 0 && fixLayout.count >= 4, JSON.stringify(fixLayout));
  const guidance = await page.evaluate('document.body.textContent.includes("This looks like general guidance")');
  check('scanned guidance page shows the guidance notice', guidance);

  // Scanned PDF -> OCR.
  await page.goto(origin + APP);
  await page.chooseFile(SCANNED_PDF);
  const t1 = Date.now();
  await page.waitFor('!!document.querySelector("#review-text")', 'scanned PDF OCR', 180000);
  const pdfText = await page.evaluate('document.querySelector("#review-text").value');
  check('scanned PDF (no text layer) is read with OCR', /appeal/i.test(pdfText), `${Date.now() - t1} ms`);
  check('scanned PDF: the OCR files came from the local server', [at('/tesseract/worker.min.js'), at('/tessdata/eng.traineddata.gz')].every(p => served.includes(p)), served.filter(p => /tess/.test(p)).join(', '));

  // PDF with a text layer -> no OCR.
  await page.goto(origin + APP);
  await page.chooseFile(TEXT_PDF);
  await page.waitFor('!!document.querySelector("#pending-type")', 'text-layer PDF');
  check('PDF with a text layer skips OCR (no OCR file was requested)', !served.some(p => /tessdata|tesseract/.test(p)), served.filter(p => /tess/.test(p)).join(', '));

  // Ukrainian OCR language loads from local data.
  await page.goto(origin + APP);
  await page.evaluate(`(() => { const s = document.querySelector('#scan-lang'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'ukr'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await page.chooseFile(PNG);
  await page.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'tray');
  await page.clickButton('Read text from pages');
  await page.waitFor('!!document.querySelector("#review-text")', 'Ukrainian OCR', 180000);
  check('Ukrainian language data is served locally, and English data is not loaded', served.includes(at('/tessdata/ukr.traineddata.gz')) && !served.includes(at('/tessdata/eng.traineddata.gz')), served.filter(p => /tessdata/.test(p)).join(', '));

  // Camera with no device: fallback line.
  await page.goto(origin + APP);
  await page.clickButton('Take photo');
  await page.waitFor('!!document.querySelector("section[aria-label=Camera]") === false && /camera/i.test(document.body.textContent) && !!([...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Choose or take a photo"))', 'camera fallback', 15000);
  check('no camera: the one-line explanation and a fallback button appear', true);

  check('no JavaScript errors in the page (run 1)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
  }

  // === Run 2: fake camera device ==========================================================
  if (RUNS.includes('2')) {
  page = await launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
  await send0(page);
  await page.goto(origin + APP);
  // Probe the browser itself first, so a browser problem is told apart from an app problem.
  const probe = await page.evaluate(`navigator.mediaDevices.getUserMedia({ video: true }).then(
    s => { const n = s.getTracks().length; s.getTracks().forEach(t => t.stop()); return 'ok, ' + n + ' track(s)'; },
    e => e.name + ': ' + e.message)`);
  check('the fake camera device works in this browser (before the app asks)', probe.startsWith('ok'), probe);
  await page.evaluate('window.__gum.tracks.length = 0');
  await page.clickButton('Take photo');
  await page.waitFor('!!document.querySelector("section[aria-label=Camera] video")', 'camera view', 15000);
  await page.waitFor('(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Capture page"); return b && !b.disabled; })()', 'capture button', 15000);
  const constraints = await page.evaluate('JSON.stringify(window.__gum.constraints)');
  check('camera asks for the rear camera and no microphone', /"environment"/.test(constraints) && /"audio":false/.test(constraints), constraints);

  await page.waitFor('document.querySelector("section[aria-label=Camera] video").videoWidth > 0', 'video frames', 15000);
  await page.clickButton('Capture page');
  await page.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'captured page');
  check('a captured frame becomes a page in the tray', true);
  const live = await page.evaluate('window.__gum.tracks.filter(t => t.readyState === "live").length');
  check('camera tracks are live while the camera is open', live > 0, `${live} live`);

  await page.clickButton('Done');
  await sleep(300);
  const after = await page.evaluate('window.__gum.tracks.map(t => t.readyState).join(",")');
  check('camera tracks are stopped after Done', after.length > 0 && !after.includes('live'), after);
  check('no JavaScript errors in the page (run 2)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
  }

  // === Run 3: save, report, print, appeal sheet, export, delete ===========================
  if (RUNS.includes('3')) {
  page = await launch();
  // Record every file the page offers for download, so the export can be read back.
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__exports = [];
      const real = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => { window.__exports.push(blob); return real(blob); };
    })();`,
  });
  const setValue = (selector, value) =>
    page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  const STATE_KEY = 'evidence-ghost:v1:state';

  await page.goto(origin + APP);
  check('first visit writes nothing to the device', (await page.evaluate(`localStorage.getItem('${STATE_KEY}')`)) === null);

  // Add the real FEMA fact sheet (it has a text layer, so no OCR).
  await page.chooseFile(TEXT_PDF);
  await page.waitFor('!!document.querySelector("#pending-type")', 'pending item');
  await page.clickButton('Confirm');
  await page.waitFor(`!!localStorage.getItem('${STATE_KEY}')`, 'autosave');
  const saved = await page.evaluate(`localStorage.getItem('${STATE_KEY}')`);
  const savedFile = JSON.parse(saved);
  const item = savedFile.claimFile.evidence[0];
  check('work is saved on the device as text, with the real page count and the guidance flag',
    item.source === 'fema_8_tips_appealing_decision.pdf' && item.pageCount === 3 && item.guidance === true,
    JSON.stringify(item));
  check('the saved copy holds no image data', !/data:|blob:|base64/.test(saved) && saved.length < 5000, `${saved.length} chars`);
  check('the page says it is saved on this device only', await page.evaluate('document.body.textContent.includes("Saved on this device only")'));

  // Reload: restored.
  await page.goto(origin + APP);
  await page.waitFor('document.body.textContent.includes("Your saved work was restored.")', 'restore');
  check('saved work is restored after a reload', await page.evaluate('document.body.textContent.includes("fema_8_tips_appealing_decision.pdf")'));

  // Report view.
  await page.clickButton('Report');
  await page.waitFor('!!document.querySelector("article h2")', 'report');
  check('focus moves to the report heading', await page.evaluate('document.activeElement && document.activeElement.tagName === "H2" && document.activeElement.textContent === "Evidence readiness report"'));
  const reportText = await page.evaluate('document.querySelector("article").textContent');
  check('the report shows the not-official label, the document, its pages and the public sources',
    ['Example rules, not official.', 'fema_8_tips_appealing_decision.pdf', '3 pages', 'general guidance, not a case document', 'https://www.fema.gov/print/pdf/node/696902'].every(s => reportText.includes(s)));

  // A value that was not checked is never shown as confirmed: the saved item says which one.
  const unchecked = Array.isArray(item.unverified) && item.unverified.length > 0;
  check('an unchecked date or subject shows "Needs your eye" in the report (and only then)',
    reportText.includes('Needs your eye') === unchecked, `unverified: ${JSON.stringify(item.unverified ?? [])}`);

  // Print rules: only the print area, black on white, 7:1 or better.
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.send('Emulation.setEmulatedMedia', { media: 'print' });
  const print = await page.evaluate(`(() => {
    const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const rgb = s => s.match(/[\\d.]+/g).slice(0, 3).map(Number);
    const area = document.querySelector('[data-print-area]');
    let min = 21, worst = '';
    for (const el of area.querySelectorAll('*')) {
      if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const ratio = 1.05 / (lum(rgb(cs.color)) + 0.05);
      if (ratio < min) { min = ratio; worst = el.tagName + ': ' + el.textContent.slice(0, 40); }
    }
    return {
      screenOnlyStillShown: [...document.querySelectorAll('[data-screen-only]')].filter(e => getComputedStyle(e).display !== 'none').length,
      areaDisplay: getComputedStyle(area).display,
      areaBackground: getComputedStyle(area).backgroundColor,
      min, worst,
    };
  })()`);
  check('print: nothing marked screen-only is shown', print.screenOnlyStillShown === 0, `${print.screenOnlyStillShown} shown`);
  check('print: the report is displayed on a white page', print.areaDisplay !== 'none' && /255, 255, 255/.test(print.areaBackground), `${print.areaDisplay}, ${print.areaBackground}`);
  check('print: every text colour is at least 7:1 on white', print.min >= 7, `lowest ${print.min.toFixed(2)} at ${print.worst}`);

  const reportPdf = Buffer.from((await page.send('Page.printToPDF', { printBackground: false })).data, 'base64');
  const reportRead = await readPdf(reportPdf);
  check('Chrome made a PDF of the report', reportPdf.subarray(0, 5).toString() === '%PDF-' && reportRead.pages >= 1, `${reportPdf.length} bytes, ${reportRead.pages} page(s)`);
  check('the PDF holds the report text', ['Evidence readiness report', 'Example rules, not official.', 'FEMA Individual Assistance', 'fema_8_tips_appealing_decision.pdf', '3 pages'].every(s => reportRead.text.includes(s)));
  check('the printed report says "Example rules, not official." once, not twice',
    reportRead.text.split('Example rules, not official.').length - 1 === 1, `${reportRead.text.split('Example rules, not official.').length - 1} time(s)`);
  check('the PDF lists what the pack does not check, and the helpful-not-required section',
    ['What this pack does not check', 'Helpful, not required', 'Check whether this applies to you'].every(s => reportRead.text.includes(s)));
  // Task 11: the FEMA sources were read on 2026-12-01, so every rule row now carries that date. This
  // replaces the Task 05 check that no date appeared (FEMA had none then). It is stricter: the exact
  // date, once per rule (7), and no other "last read" date.
  check('the PDF shows the real source date for every FEMA rule (2026-12-01) and no other date',
    reportRead.text.split('source last read 2026-12-01').length - 1 === 7 && (reportRead.text.match(/last read \d{4}-\d{2}-\d{2}/g) ?? []).every(s => s.endsWith('2026-12-01')),
    `${reportRead.text.split('source last read 2026-12-01').length - 1} rule rows`);
  check('the PDF holds none of the screen controls', ['Export file', 'Delete everything on this device', 'Print / Save as PDF', 'Back to documents', 'Saved on this device only'].every(s => !reportRead.text.includes(s)));
  await page.send('Emulation.setEmulatedMedia', { media: '' });

  // Appeal helper and its printable sheet.
  await page.clickButton('Appeal helper');
  await page.waitFor('!!document.querySelector("#appeal-application")', 'appeal helper');
  check('focus moves to the appeal helper heading', await page.evaluate('document.activeElement && document.activeElement.tagName === "H2"'));
  // TEST INPUT, not real numbers.
  await setValue('#appeal-application', 'TEST-APP-0001');
  await setValue('#appeal-disaster', 'TEST-DR-0001');
  await setValue('#appeal-letter-date', '2026-01-01');
  await setValue('#appeal-pages', '3');
  await page.waitFor('document.body.textContent.includes("page 3 of 3")', 'stamps');
  check('the appeal window comes from the rule pack: 60 days from 2026-01-01 is 2026-03-02, with "check your letter"',
    await page.evaluate('document.body.textContent.includes("The 60-day window in this rule pack ends on 2026-03-02. Check your letter: the date on it controls.")'));

  await page.send('Emulation.setEmulatedMedia', { media: 'print' });
  const sheetPdf = Buffer.from((await page.send('Page.printToPDF', { printBackground: false })).data, 'base64');
  const sheetRead = await readPdf(sheetPdf);
  check('the appeal PDF repeats the numbers on every page, 1 to 3',
    [1, 2, 3].every(n => sheetRead.text.includes(`Application no. TEST-APP-0001, Disaster no. TEST-DR-0001, page ${n} of 3`)) && !sheetRead.text.includes('page 4 of'),
    `${sheetRead.pages} page(s)`);
  check('the appeal PDF says "A helper, not an official form." and shows the window', sheetRead.text.includes('A helper, not an official form.') && sheetRead.text.includes('ends on 2026-03-02'));
  // The real fact sheet is typed "appeal support", a recommended item in the real pack, with a date that was not found.
  check('the appeal PDF lists the supplied optional document in its own group, with "Needs your eye"',
    sheetRead.text.includes('Also attached (not required by this pack)') && sheetRead.text.includes('fema_8_tips_appealing_decision.pdf') && sheetRead.text.includes('Needs your eye'));
  check('the appeal PDF holds no form fields or buttons', ['Print the sheet', 'Your numbers', 'Export file'].every(s => !sheetRead.text.includes(s)));
  await page.send('Emulation.setEmulatedMedia', { media: '' });

  // Export.
  await page.clickButton('Export file');
  await sleep(300);
  const exportedText = await page.evaluate('window.__exports.length ? window.__exports[window.__exports.length - 1].text() : ""');
  let exported = null;
  try { exported = JSON.parse(exportedText); } catch { /* checked below */ }
  check('export offers a JSON file with the claim, the appeal fields and a results snapshot',
    exported && exported.format === 'evidence-ghost-export' && exported.claimFile.evidence.length === 1 &&
      exported.appeal.applicationNumber === 'TEST-APP-0001' && exported.results && exported.results.ready === false,
    exported ? `v${exported.version}, ${exportedText.length} chars` : 'no file');

  // Delete everything, with a confirm step.
  await page.clickButton('Delete everything on this device');
  await page.waitFor('!!document.querySelector("[role=group]")', 'confirm step');
  check('delete asks first, and the safe choice has focus', await page.evaluate('document.activeElement && document.activeElement.textContent === "Keep my work"'));
  await page.clickButton('Yes, delete everything');
  await page.waitFor('document.body.textContent.includes("Everything was deleted from this device.")', 'deleted');
  const left = await page.evaluate(`Object.keys(localStorage).filter(k => k.startsWith('evidence-ghost:')).length`);
  check('delete removes everything the app saved', left === 0, `${left} keys left`);
  await page.goto(origin + APP);
  check('after a reload there is nothing to restore', await page.evaluate('!document.body.textContent.includes("Your saved work was restored.") && !document.body.textContent.includes("fema_8_tips_appealing_decision.pdf")'));

  check('no JavaScript errors in the page (run 3)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
  }

  // === Run 4: install, then work with the server switched off =============================
  if (RUNS.includes('4')) {
  const own = await startServer();
  try {
    page = await launch([], { serviceWorker: true });
    await page.goto(own.origin + APP);
    const state = () => page.evaluate(`document.querySelector('[data-offline-state]')?.dataset.offlineState ?? 'missing'`);
    check('the page registers a service worker', await page.evaluate(`navigator.serviceWorker.getRegistration().then(r => !!r || navigator.serviceWorker.ready.then(() => true))`));
    await page.waitFor(`document.querySelector('[data-offline-state]')?.dataset.offlineState === 'ready'`, 'ready to work offline', 120000);
    check('the status line says "Ready to work offline" only after the worker reports everything cached',
      (await state()) === 'ready' && (await page.evaluate('document.body.textContent.includes("Ready to work offline")')));
    const cacheInfo = await page.evaluate(`(async () => {
      const names = (await caches.keys()).filter(n => n.startsWith('evidence-ghost-'));
      const keys = names.length ? await (await caches.open(names[0])).keys() : [];
      return { names, urls: keys.map(r => new URL(r.url).pathname) };
    })()`);
    check('there is one versioned cache holding the app, the OCR files and the PDF worker',
      cacheInfo.names.length === 1 && [at('/index.html'), at('/tesseract/worker.min.js'), at('/tesseract/tesseract-core-lstm.wasm.js'), at('/tessdata/eng.traineddata.gz'), at('/tessdata/ukr.traineddata.gz')]
        .every(p => cacheInfo.urls.includes(p)) && cacheInfo.urls.some(p => /pdf\.worker/.test(p)),
      `${cacheInfo.names.join(',')}, ${cacheInfo.urls.length} files`);
    check('the service worker, manifest and icons are served', [at('/sw.js'), at('/manifest.webmanifest'), at('/icons/icon-192.png')].every(p => served.includes(p)));

    // Switch the server off. From here on any request to the network fails.
    own.server.closeAllConnections();
    await new Promise(ok => own.server.close(ok));
    const networkGone = await fetch(own.origin + at('/index.html')).then(() => false, () => true);
    check('the local server is really off', networkGone);

    await page.goto(own.origin + APP);
    check('the app opens again with the server off (served by the service worker)',
      await page.evaluate('!!document.querySelector("h2")'));
    await page.waitFor(`document.querySelector('[data-offline-state]')?.dataset.offlineState === 'ready'`, 'ready again offline', 30000);
    check('the status line still says "Ready to work offline" with the server off', await page.evaluate('document.body.textContent.includes("Ready to work offline")'));

    // A text-based sample still produces a report.
    await page.chooseFile(TEXT_PDF);
    await page.waitFor('!!document.querySelector("#pending-type")', 'pending item (offline)');
    await page.clickButton('Confirm');
    await page.clickButton('Report');
    await page.waitFor('!!document.querySelector("article h2")', 'report (offline)');
    const offlineReport = await page.evaluate('document.querySelector("article").textContent');
    check('offline: a text-based PDF still produces a report', ['Evidence readiness report', 'fema_8_tips_appealing_decision.pdf', '3 pages'].every(s => offlineReport.includes(s)));

    // A scan is read with OCR from the cached files.
    await page.clickButton('Documents');
    await page.waitFor('!!document.querySelector("input[type=file][accept*=\\".pdf\\"]")', 'documents view');
    await page.chooseFile(SCANNED_PDF);
    await page.waitFor('!!document.querySelector("#review-text")', 'offline OCR', 180000);
    const offlineOcr = await page.evaluate('document.querySelector("#review-text").value');
    check('offline: a scanned PDF is read with OCR from the cached files', /appeal/i.test(offlineOcr));
    check('no JavaScript errors in the page (run 4)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
    await page.close();
  } finally {
    own.server.closeAllConnections?.();
    own.server.close();
  }
  }

  // === Run 5: the sample story, and keyboard-only use =====================================
  if (RUNS.includes('5')) {
  page = await launch();
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__exports = [];
      const real = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => { window.__exports.push(blob); return real(blob); };
    })();`,
  });
  // Real key presses through the DevTools protocol: no mouse and no element.click().
  const press = async (key, code = key, vk = 0) => {
    const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined;
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, text });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
  };
  const tab = () => press('Tab', 'Tab', 9);
  const enter = () => press('Enter', 'Enter', 13);
  const focusedName = () => page.evaluate(`(() => { const e = document.activeElement; return e ? (e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].textContent.trim()) || e.textContent.trim()) : ''; })()`);
  const tabTo = async name => {
    for (let i = 0; i < 60; i++) {
      await tab();
      if ((await focusedName()) === name) return true;
    }
    return false;
  };
  const STATE_KEY = 'evidence-ghost:v1:state';

  await page.goto(origin + APP);
  await page.evaluate('document.body.focus()');
  check('keyboard: Tab reaches "Try the sample story"', await tabTo('Try the sample story'));
  const t0 = Date.now();
  await enter();
  await page.waitFor('document.body.textContent.includes("Sample story: the case is invented.")', 'sample loaded', 60000);
  check('keyboard: Enter loads the sample (the real public PDF is read in the browser)', true, `${Date.now() - t0} ms`);
  const listText = await page.evaluate('document.body.textContent');
  check('the sample is labelled and lists the invented documents and the real public PDF',
    ['SAMPLE - decision-letter.txt', 'SAMPLE - utility-bill.txt', 'SAMPLE - insurance-letter.txt', 'SAMPLE - fema_8_tips_appealing_decision.pdf', 'Sample story: nothing from it is saved on this device'].every(s => listText.includes(s)));
  check('the sample is never written to the device', (await page.evaluate(`localStorage.getItem('${STATE_KEY}')`)) === null);

  check('keyboard: Tab reaches "See the check"', await tabTo('See the check'));
  await enter();
  check('keyboard: the check view has focus', await page.evaluate('document.activeElement && document.activeElement.tagName === "MAIN"'));

  check('keyboard: Tab reaches "Open the report"', await tabTo('Open the report'));
  await enter();
  await page.waitFor('!!document.querySelector("article h2")', 'report');
  check('keyboard: the report opens and its heading has focus', await page.evaluate('document.activeElement && document.activeElement.textContent === "Evidence readiness report"'));
  check('the report says it is a sample', await page.evaluate('document.querySelector("article").textContent.includes("Sample story: invented example, not a real case.")'));
  await page.waitFor('(document.querySelector("[data-testid=announcer]")?.textContent ?? "") !== ""', 'announcement', 5000).catch(() => {});
  const liveText = await page.evaluate('document.querySelector("[aria-live=polite][data-testid=announcer]")?.textContent ?? ""');
  check('the report summary is announced in a polite live region', /^Out of \d+ requirements:/.test(liveText), liveText);

  // The printed report carries the sample label.
  await page.send('Emulation.clearDeviceMetricsOverride');
  await page.send('Emulation.setEmulatedMedia', { media: 'print' });
  const sampleReportPdf = await readPdf(Buffer.from((await page.send('Page.printToPDF', { printBackground: false })).data, 'base64'));
  check('the printed report says it is a sample', sampleReportPdf.text.includes('Sample story: invented example, not a real case.'));
  await page.send('Emulation.setEmulatedMedia', { media: '' });

  check('keyboard: Tab reaches "Open the appeal sheet"', await tabTo('Open the appeal sheet'));
  await enter();
  await page.waitFor('!!document.querySelector("#appeal-application")', 'appeal helper');
  check('the appeal sheet is filled with invented numbers', await page.evaluate('document.querySelector("#appeal-application").value === "SAMPLE-0001" && document.querySelector("#appeal-disaster").value === "SAMPLE-DR-0001"'));
  await page.send('Emulation.setEmulatedMedia', { media: 'print' });
  const sampleSheet = await readPdf(Buffer.from((await page.send('Page.printToPDF', { printBackground: false })).data, 'base64'));
  check('the printed appeal sheet carries the sample label and the stamps on every page',
    sampleSheet.text.includes('Sample story: invented example, not a real case.') && sampleSheet.text.includes('Application no. SAMPLE-0001, Disaster no. SAMPLE-DR-0001, page 1 of'), `${sampleSheet.pages} page(s)`);
  await page.send('Emulation.setEmulatedMedia', { media: '' });

  check('keyboard: Tab reaches "Export the sample file"', await tabTo('Export the sample file'));
  await enter();
  await sleep(300);
  const sampleExport = JSON.parse(await page.evaluate('window.__exports.length ? window.__exports[window.__exports.length - 1].text() : "{}"'));
  check('the exported file says it is a sample and holds the four sample documents',
    sampleExport.sample === true && sampleExport.claimFile.evidence.length === 4 && sampleExport.claimFile.evidence.every(e => e.source.startsWith('SAMPLE - ')) && sampleExport.appeal.applicationNumber === 'SAMPLE-0001',
    `${sampleExport.claimFile?.evidence?.length} documents`);

  check('keyboard: Tab reaches "Save my work on this device" and Space turns it off', await (async () => {
    // Start again from the top of the page: the checkbox comes before the sample steps.
    await page.evaluate('document.activeElement.blur(); document.body.focus()');
    await page.send('Page.reload');
    await page.waitFor('document.readyState === "complete" && !!document.querySelector("h2")', 'reload');
    if (!(await tabTo('Save my work on this device'))) return false;
    await press(' ', 'Space', 32);
    return page.evaluate('document.body.textContent.includes("Not saved.")');
  })());

  check('no JavaScript errors in the page (run 5)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();
  }

  // === Run 6: validation harness, synthetic degraded images through the app's own OCR path =====
  if (RUNS.includes('6')) {
  const imageDir = resolve(root, '.ocr-cache/validation-images');
  const images = makeValidationImages(imageDir);
  check('the harness made at least 12 synthetic images', images.length >= 12, `${images.length} images`);
  const rows = [];
  const norm = s => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  for (const img of images) {
    const letter = LETTERS[img.letter];
    page = await launch();
    const row = { id: img.id, letter: img.letter, degradation: img.degradation, size: `${img.width}x${img.height}` };
    try {
      await page.goto(origin + APP);
      await page.evaluate(`(() => { const s = document.querySelector('#scan-lang'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, ${JSON.stringify(letter.ocrLang)}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await page.chooseFile(img.file);
      await page.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'page tray', 30000);
      const t0 = Date.now();
      await page.clickButton('Read text from pages');
      await page.waitFor('!!document.querySelector("#review-text")', 'OCR review box', 240000);
      row.ms = Date.now() - t0;
      row.ocrText = await page.evaluate('document.querySelector("#review-text").value');
      await page.clickButton('Use this text');
      await page.waitFor('!!document.querySelector("#pending-type")', 'pending item', 30000);
      const read = await page.evaluate(`(() => {
        const tagAfter = el => !!el && [...el.querySelectorAll('span')].some(s => s.textContent.trim() === 'Needs your eye');
        const dateEl = document.querySelector('#pending-date');
        const typeEl = document.querySelector('#pending-type');
        const label = [...document.querySelectorAll('span')].find(s => s.textContent === 'Subject: ');
        return {
          type: typeEl.value,
          typeFlag: tagAfter(typeEl.nextElementSibling),
          incomplete: !!document.querySelector('[data-scan-incomplete]'),
          date: dateEl.value,
          dateFlag: tagAfter(dateEl.nextElementSibling),
          subject: label ? label.nextElementSibling.textContent : '',
          subjectFlag: label ? tagAfter(label.parentElement) : false,
          lowNote: document.body.textContent.includes('Low scan quality: check the date and subject.'),
        };
      })()`);
      Object.assign(row, read);
      // With no subject read, the panel shows the file name that will be recorded. That is "not read".
      if (row.subject === `${img.id}.png`) row.subject = '';
      row.status = 'read';
    } catch (e) {
      row.status = 'no result';
      row.error = String(e.message).slice(0, 120);
    }
    row.jsErrors = page.errors.length;
    rows.push(row);
    // Fields: type (English letters only), date, subject. Right = same as what a person reads in the letter.
    const want = letter.expected;
    const fields = [];
    if (want.type !== null) fields.push(['type', row.type === want.type, row.type]);
    fields.push(['date', row.date === want.date, row.date || '(empty)']);
    fields.push(['subject', norm(row.subject) === norm(want.subject), row.subject || '(empty)']);
    row.right = fields.filter(f => f[1]).map(f => f[0]);
    row.wrong = fields.filter(f => !f[1]).map(f => ({ field: f[0], read: f[2] }));
    row.flagged = [row.typeFlag ? 'type' : null, row.dateFlag ? 'date' : null, row.subjectFlag ? 'subject' : null].filter(Boolean);
    row.silentWrong = row.wrong.filter(w => !row.flagged.includes(w.field)).map(w => w.field);
    console.log(`     ${img.id}: right [${row.right}] wrong [${row.wrong.map(w => `${w.field}=${w.read}`)}] flagged [${row.flagged}] ${row.ms ?? '-'} ms`);
    await page.close();
  }
  const { writeFileSync: writeJson } = await import('node:fs');
  writeJson(resolve(root, process.env.VALIDATION_OUT ?? '.ocr-cache/validation-results.json'), JSON.stringify(rows, null, 2));
  check('every image went through the app\'s own OCR path and produced a result or a recorded failure', rows.length === images.length && rows.every(r => r.status));
  check('no JavaScript errors while reading the images', rows.every(r => r.jsErrors === 0), rows.filter(r => r.jsErrors).map(r => r.id).join(', '));
  const base = rows.filter(r => /-clean$/.test(r.id));
  check('the clean baselines are read correctly (so the harness itself works)', base.length === 2 && base.every(r => r.wrong.length === 0), base.map(r => `${r.id}: wrong ${JSON.stringify(r.wrong)}`).join(' | '));
  }

  // === Run 8 (not in the default list, it takes a long time): real public documents, phone-like variants =====
  //   SMOKE_RUNS=8 node scripts/browser-smoke.mjs
  //   REAL_OUT=<file> REAL_FILTER=<text in the image name> REAL_VARIANTS=clean150,blur  narrow or rename a run
  if (RUNS.includes('8')) {
  const { basename } = await import('node:path');
  const { writeFileSync: writeJson8 } = await import('node:fs');
  const all = await makeRealDocImages(resolve(root, '.ocr-cache/real-doc-images'));
  const filters = process.env.REAL_FILTER?.split(',');
  const only = process.env.REAL_VARIANTS?.split(',');
  const list = all.filter(i => (!filters || filters.some(f => `${i.page}__${i.variant}`.includes(f))) && (!only || only.includes(i.variant)));
  const outFile = resolve(root, process.env.REAL_OUT ?? '.ocr-cache/real-docs-results.json');
  const norm8 = s => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  check('the real-document harness has at least 12 pages and 11 variants of each', new Set(all.map(i => i.page)).size >= 12 && new Set(all.map(i => i.variant)).size >= 11, `${all.length} images, running ${list.length}`);
  const rows8 = [];
  let browser8 = null;
  for (let n = 0; n < list.length; n++) {
    const img = list[n];
    if (!browser8 || n % 40 === 0) {
      if (browser8) await browser8.close();
      browser8 = await launch();
    }
    const row = { page: img.page, variant: img.variant, group: img.group, ocrLang: img.ocrLang, truth: img.truth, textLayerReading: img.textLayerReading };
    try {
      await browser8.goto(origin + APP);
      await browser8.evaluate(`(() => { const s = document.querySelector('#scan-lang'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, ${JSON.stringify(img.ocrLang)}); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await browser8.chooseFile(img.file);
      await browser8.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'page tray', 30000);
      const t0 = Date.now();
      await browser8.clickButton('Read text from pages');
      await browser8.waitFor('!!document.querySelector("#review-text")', 'OCR review box', 300000);
      row.ms = Date.now() - t0;
      row.ocrChars = await browser8.evaluate('(document.querySelector("#review-text").value.match(/[\\p{L}\\p{N}]/gu) || []).length');
      await browser8.clickButton('Use this text');
      await browser8.waitFor('!!document.querySelector("#pending-type")', 'pending item', 30000);
      Object.assign(row, await browser8.evaluate(`(() => {
        const tagAfter = el => !!el && [...el.querySelectorAll('span')].some(s => s.textContent.trim() === 'Needs your eye');
        const dateEl = document.querySelector('#pending-date');
        const typeEl = document.querySelector('#pending-type');
        const label = [...document.querySelectorAll('span')].find(s => s.textContent === 'Subject: ');
        return {
          type: typeEl.value, typeFlag: tagAfter(typeEl.nextElementSibling),
          date: dateEl.value, dateFlag: tagAfter(dateEl.nextElementSibling),
          subject: label ? label.nextElementSibling.textContent : '', subjectFlag: label ? tagAfter(label.parentElement) : false,
          lowNote: document.body.textContent.includes('Low scan quality: check the date and subject.'),
          incomplete: !!document.querySelector('[data-scan-incomplete]'),
        };
      })()`));
      if (row.subject === basename(img.file)) row.subject = '';
      row.status = 'read';
    } catch (e) {
      row.status = 'no result';
      row.error = String(e.message).slice(0, 160);
    }
    row.jsErrors = browser8.errors.length;
    browser8.errors.length = 0;
    rows8.push(row);
    if (n % 10 === 0 || n === list.length - 1) {
      console.log(`     ${n + 1}/${list.length} ${img.page}__${img.variant}: type=${row.type} date=${row.date || '-'} subject=${(row.subject || '-').slice(0, 20)} ${row.ms ?? '-'} ms`);
      writeJson8(outFile, JSON.stringify(rows8));
    }
  }
  if (browser8) await browser8.close();
  writeJson8(outFile, JSON.stringify(rows8, null, 1));
  check('every real-document image went through the scan path and has a recorded result or failure', rows8.length === list.length && rows8.every(r => r.status), `${rows8.filter(r => r.status === 'no result').length} without a result`);
  check('no JavaScript errors while reading the real-document images', rows8.every(r => r.jsErrors === 0), rows8.filter(r => r.jsErrors).map(r => `${r.page}__${r.variant}`).slice(0, 5).join(', '));
  }

  // === Run 7 (not in the default list): screenshots of the sample story, synthetic data only ====
  //   DIST_DIR=<build> SCREENS_PREFIX=before SMOKE_RUNS=7 node scripts/browser-smoke.mjs
  if (RUNS.includes('7')) {
  const prefix = process.env.SCREENS_PREFIX ?? 'after';
  const outDir = resolve(root, 'docs/screens');
  const { mkdirSync, writeFileSync: writePng } = await import('node:fs');
  mkdirSync(outDir, { recursive: true });
  page = await launch();
  const shot = async name => {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writePng(resolve(outDir, `${prefix}-${name}.png`), Buffer.from(data, 'base64'));
    console.log(`     wrote docs/screens/${prefix}-${name}.png`);
  };
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.goto(origin + APP);
  await shot('empty');
  await page.clickButton('Try the sample story');
  await page.waitFor('document.body.textContent.includes("Sample story: the case is invented.")', 'sample loaded', 60000);
  await sleep(600);
  await shot('sample-work');
  await page.clickButton('Open the report');
  await page.waitFor('!!document.querySelector("article h2")', 'report');
  await sleep(300);
  await shot('sample-report');
  await page.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await page.clickButton('Documents');
  await sleep(400);
  await shot('phone-work');
  check('screenshots written for the sample story (synthetic data only)', true, `docs/screens/${prefix}-*.png`);
  await page.close();
  }
} finally {
  for (const open of [...openPages]) await open.close();
  server.close();
}

// Installed before the page scripts run, so the camera request and its tracks can be inspected.
async function send0(page) {
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__gum = { constraints: null, tracks: [] };
      const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async c => {
        window.__gum.constraints = c;
        const s = await real(c);
        window.__gum.tracks.push(...s.getTracks());
        return s;
      };
    })();`,
  });
}

const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
