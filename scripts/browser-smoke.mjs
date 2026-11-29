#!/usr/bin/env node
/**
 * Real-browser smoke test for capture and scan. Needs a local Chrome and a built dist/.
 *
 *   npm run build && node scripts/browser-smoke.mjs
 *   CHROME_PATH="/path/to/chrome" node scripts/browser-smoke.mjs
 *
 * It serves dist/ from a small local server, drives headless Chrome through the DevTools
 * protocol (no dependencies; Node's built-in WebSocket), and checks:
 *   - every request stays on the local server (no CDN)
 *   - a photo and a scanned PDF are read with OCR in the browser
 *   - a PDF with a text layer does not start OCR
 *   - the layout at 375 px: no sideways scrolling, touch targets of at least 44 px
 *   - the camera, with Chrome's fake camera device, stops its tracks when done
 *   - with no camera, the fallback line appears
 * It does NOT test a real phone camera. See docs/CAPTURE_MANUAL_TEST.md for that.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PNG = resolve(root, 'src/capture/__tests__/fixtures/fema_8_tips_page1.png');
const SCANNED_PDF = resolve(root, 'src/capture/__tests__/fixtures/fema_8_tips_page1_scanned.pdf');
const TEXT_PDF = resolve(root, 'docs/samples/fema_8_tips_appealing_decision.pdf');

if (!existsSync(resolve(dist, 'index.html'))) throw new Error('dist/ is missing. Run npm run build first.');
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
const server = createServer(async (req, res) => {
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
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

// --- Chrome + minimal DevTools client ------------------------------------------------------

const DEBUG_PORT = 9333;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function launch(extraArgs = []) {
  const profile = mkdtempSync(resolve(tmpdir(), 'ghost-chrome-'));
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
      throw new Error(`Timed out waiting for ${what}`);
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
      const { nodeId } = await send('DOM.querySelector', { nodeId: doc.nodeId, selector: 'input[type=file]' });
      await send('DOM.setFileInputFiles', { files: [path], nodeId });
    },
    clickButton: label =>
      page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`),
    async close() {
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
  await send('Network.enable');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  return page;
}

const external = urls => urls.filter(u => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:') && u !== 'about:blank');

try {
  // === Run 1: no camera device ===========================================================
  let page = await launch();
  await page.goto(origin + '/');

  // Layout at 375 px.
  const layout = await page.evaluate(`(() => {
    const small = [...document.querySelectorAll('button, select, input:not([type=file]), [role=button]')]
      .filter(e => e.offsetParent !== null)
      .map(e => ({ tag: e.tagName, text: (e.textContent || e.id || '').trim().slice(0, 30), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }))
      .filter(r => r.w < 44 || r.h < 44);
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, small };
  })()`);
  check('375 px: no horizontal scrolling', layout.scrollWidth <= layout.innerWidth, `scrollWidth ${layout.scrollWidth}, width ${layout.innerWidth}`);
  check('375 px: every visible control is at least 44 x 44', layout.small.length === 0, JSON.stringify(layout.small));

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
  check('the local server delivered the OCR worker, core and English data', ['/tesseract/worker.min.js', '/tesseract/tesseract-core-lstm.wasm.js', '/tessdata/eng.traineddata.gz'].every(p => served.includes(p)), served.filter(p => /tess/.test(p)).join(', '));
  check('no request seen by the page left the local server', external(page.requests).length === 0, external(page.requests).join(', '));
  // Control, run after the check above because it makes one deliberate external request:
  // prove the block is real, so the OCR result means something.
  const blocked = await page.evaluate(`fetch('https://cdn.jsdelivr.net/npm/tesseract.js-core/package.json', { mode: 'no-cors' }).then(() => false, () => true)`);
  check('control: an external host (the CDN tesseract.js would use by default) is unreachable in this browser', blocked === true);
  check('OCR worked with every non-local host blocked (no CDN, no network needed)', /appeal/i.test(text) && blocked === true);

  // Use text -> pending item.
  await page.clickButton('Use this text');
  await page.waitFor('!!document.querySelector("#pending-type")', 'pending item');
  const guidance = await page.evaluate('document.body.textContent.includes("This looks like general guidance")');
  check('scanned guidance page shows the guidance notice', guidance);

  // Scanned PDF -> OCR.
  await page.goto(origin + '/');
  await page.chooseFile(SCANNED_PDF);
  const t1 = Date.now();
  await page.waitFor('!!document.querySelector("#review-text")', 'scanned PDF OCR', 180000);
  const pdfText = await page.evaluate('document.querySelector("#review-text").value');
  check('scanned PDF (no text layer) is read with OCR', /appeal/i.test(pdfText), `${Date.now() - t1} ms`);
  check('scanned PDF: the OCR files came from the local server', ['/tesseract/worker.min.js', '/tessdata/eng.traineddata.gz'].every(p => served.includes(p)), served.filter(p => /tess/.test(p)).join(', '));

  // PDF with a text layer -> no OCR.
  await page.goto(origin + '/');
  await page.chooseFile(TEXT_PDF);
  await page.waitFor('!!document.querySelector("#pending-type")', 'text-layer PDF');
  check('PDF with a text layer skips OCR (no OCR file was requested)', !served.some(p => /tessdata|tesseract/.test(p)), served.filter(p => /tess/.test(p)).join(', '));

  // Ukrainian OCR language loads from local data.
  await page.goto(origin + '/');
  await page.evaluate(`(() => { const s = document.querySelector('#scan-lang'); const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'ukr'); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await page.chooseFile(PNG);
  await page.waitFor(`!!([...document.querySelectorAll('h3')].find(h => /^Pages \\(1\\)/.test(h.textContent)))`, 'tray');
  await page.clickButton('Read text from pages');
  await page.waitFor('!!document.querySelector("#review-text")', 'Ukrainian OCR', 180000);
  check('Ukrainian language data is served locally, and English data is not loaded', served.includes('/tessdata/ukr.traineddata.gz') && !served.includes('/tessdata/eng.traineddata.gz'), served.filter(p => /tessdata/.test(p)).join(', '));

  // Camera with no device: fallback line.
  await page.goto(origin + '/');
  await page.clickButton('Take photo');
  await page.waitFor('!!document.querySelector("section[aria-label=Camera]") === false && /camera/i.test(document.body.textContent) && !!([...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Choose or take a photo"))', 'camera fallback', 15000);
  check('no camera: the one-line explanation and a fallback button appear', true);

  check('no JavaScript errors in the page (run 1)', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
  await page.close();

  // === Run 2: fake camera device ==========================================================
  page = await launch(['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']);
  await send0(page);
  await page.goto(origin + '/');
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
} finally {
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
