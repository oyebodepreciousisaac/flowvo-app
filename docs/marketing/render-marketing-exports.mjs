import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

const MARKETING_DIR = path.resolve(import.meta.dirname);
const SOURCES_DIR = path.join(MARKETING_DIR, 'sources');
const EXPORTS_DIR = path.join(MARKETING_DIR, 'exports');

const jobs = [
  {
    src: '01-hero-keep-every-job-on-track.html',
    out: '01-brand-awareness/01-hero-keep-every-job-on-track-1080x1080.png',
    width: 1080,
    height: 1080,
    format: 'png',
  },
  {
    src: '02-chaos-vs-settlevo.html',
    out: '02-problem-solution/01-chaos-vs-settlevo-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '03-five-step-workflow.html',
    out: '03-product-workflow/01-five-step-workflow-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '04-flexible-payment-options.html',
    out: '03-product-workflow/02-flexible-payment-options-1080x1080.png',
    width: 1080,
    height: 1080,
    format: 'png',
  },
  {
    src: '05-who-uses-settlevo.html',
    out: '04-use-cases-audiences/01-who-uses-settlevo-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '06-whatsapp-status-story.html',
    out: '05-whatsapp-and-stories/01-whatsapp-status-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: '07-linkedin-promo-banner.html',
    out: '01-brand-awareness/02-linkedin-promo-banner-1600x900.jpg',
    width: 1600,
    height: 900,
    format: 'jpeg',
  },
  {
    src: '08-built-for-solo-business.html',
    out: '04-use-cases-audiences/02-built-for-solo-business-1080x1080.jpg',
    width: 1080,
    height: 1080,
    format: 'jpeg',
  },
  {
    src: 'wa-02-dm-graveyard-story.html',
    out: '05-whatsapp-and-stories/02-dm-graveyard-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-03-quote-accept-paid-cards.html',
    out: '05-whatsapp-and-stories/03-quote-accept-paid-cards-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-04-whatsapp-to-settlevo.html',
    out: '05-whatsapp-and-stories/04-whatsapp-to-settlevo-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-05-deposit-split-story.html',
    out: '05-whatsapp-and-stories/05-deposit-split-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-06-maker-spotlight-story.html',
    out: '05-whatsapp-and-stories/06-maker-spotlight-story-1080x1920.jpg',
    width: 1080,
    height: 1920,
    format: 'jpeg',
  },
  {
    src: 'wa-07-bank-transfer-proof-story.html',
    out: '05-whatsapp-and-stories/07-bank-transfer-proof-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-08-your-brand-your-logo-story.html',
    out: '05-whatsapp-and-stories/08-your-brand-your-logo-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'wa-09-paid-and-review-story.html',
    out: '05-whatsapp-and-stories/09-paid-and-review-story-1080x1920.png',
    width: 1080,
    height: 1920,
    format: 'png',
  },
  {
    src: 'ig-c1-01-cover-stop-running-business-in-whatsapp.html',
    out: '07-instagram-carousels/carousel-01-stop-whatsapp-chaos/slide-01-cover-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: 'ig-c1-02-buried-dms.html',
    out: '07-instagram-carousels/carousel-01-stop-whatsapp-chaos/slide-02-buried-dms-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: 'ig-c1-03-plain-text-prices.html',
    out: '07-instagram-carousels/carousel-01-stop-whatsapp-chaos/slide-03-plain-text-prices-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: 'ig-c1-04-hunting-receipts.html',
    out: '07-instagram-carousels/carousel-01-stop-whatsapp-chaos/slide-04-hunting-receipts-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: 'ig-c1-05-the-settlevo-way.html',
    out: '07-instagram-carousels/carousel-01-stop-whatsapp-chaos/slide-05-the-settlevo-way-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '09-three-signs-outgrown-chat.html',
    out: '02-problem-solution/02-three-signs-outgrown-chat-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '10-text-price-vs-settlevo-quote.html',
    out: '02-problem-solution/03-text-price-vs-settlevo-quote-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '11-niche-custom-makers.html',
    out: '04-use-cases-audiences/03-niche-custom-makers-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '12-niche-trades-field-services.html',
    out: '04-use-cases-audiences/04-niche-trades-field-services-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '13-niche-freelancers-creatives.html',
    out: '04-use-cases-audiences/05-niche-freelancers-creatives-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '14-ask-for-deposit-cleanly.html',
    out: '03-product-workflow/03-ask-for-deposit-cleanly-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '15-one-link-in-bio.html',
    out: '03-product-workflow/04-one-link-in-bio-1080x1350.png',
    width: 1080,
    height: 1350,
    format: 'png',
  },
  {
    src: '16-sunday-evening-relief.html',
    out: '02-problem-solution/04-sunday-evening-relief-1080x1080.png',
    width: 1080,
    height: 1080,
    format: 'png',
  },
];

const edgeCandidates = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const browserPath = edgeCandidates.find(p => fs.existsSync(p));
if (!browserPath) {
  throw new Error('Could not find Microsoft Edge or Chrome executable.');
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'settlevo-mkt-'));
const port = 9231;

const browser = spawn(browserPath, [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--allow-file-access-from-files',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  'about:blank',
], { stdio: 'ignore' });

async function waitForCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find(t => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('Headless browser CDP did not start in time.');
}

function createCdpClient(ws) {
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  });

  return {
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    once(method) {
      return new Promise((resolve) => {
        if (!listeners.has(method)) listeners.set(method, []);
        const wrapper = (params) => {
          listeners.set(method, listeners.get(method).filter(f => f !== wrapper));
          resolve(params);
        };
        listeners.get(method).push(wrapper);
      });
    },
  };
}

try {
  const wsUrl = await waitForCdp();
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  const cdp = createCdpClient(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  const filter = process.argv[2];
  for (const job of jobs) {
    if (filter && !job.src.includes(filter) && !job.out.includes(filter)) continue;
    const srcPath = path.join(SOURCES_DIR, job.src);
    const outPath = path.join(EXPORTS_DIR, job.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: job.width,
      height: job.height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const loadDone = cdp.once('Page.loadEventFired');
    await cdp.send('Page.navigate', { url: pathToFileURL(srcPath).href });
    await loadDone;

    await cdp.send('Runtime.evaluate', {
      expression: `(async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        const imgs = Array.from(document.images);
        await Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(r => { img.onload = r; img.onerror = r; })));
        await new Promise(r => setTimeout(r, 150));
      })()`,
      awaitPromise: true,
    });

    const shot = await cdp.send('Page.captureScreenshot', {
      format: job.format,
      ...(job.format === 'jpeg' ? { quality: 95 } : {}),
      clip: { x: 0, y: 0, width: job.width, height: job.height, scale: 1 },
    });

    const buf = Buffer.from(shot.data, 'base64');
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.writeFileSync(outPath, buf);
        break;
      } catch (err) {
        if (attempt === 4) throw err;
        await new Promise(r => setTimeout(r, 150));
      }
    }
    console.log('Exported:', job.out, `(${job.width}x${job.height})`, fs.statSync(outPath).size, 'bytes');
  }

  ws.close();
} finally {
  browser.kill();
  await new Promise(r => setTimeout(r, 400));
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
