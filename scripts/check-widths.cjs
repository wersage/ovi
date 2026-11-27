// Opens every published page at many screen widths in a real browser (Chrome or Edge, headless) and looks for the
// things that break a responsive page: sideways scrolling, elements sticking out of the screen, columns that do
// not stand one under another on a tablet and a phone, and headings that change size in jumps.
//
//   npm run check:widths                      checks http://127.0.0.1:4202 (the project must be running: npm start)
//   --stacked-below 992 is the width under which columns must stand one under another (the desktop step of the ladder).
//   npm run check:widths -- --url http://127.0.0.1:4202 --page project-e58bc835 --widths 375,768,1440
//
// Chrome is found in its usual place; set CHROME_PATH to use another browser. The exit code is 1 when a check fails.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf('--' + name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const BASE = option('url', 'http://127.0.0.1:4202').replace(/\/$/, '');
// Both sides of every step of the ladder in src/app/breakpoints.ts, and a few widths in between.
const WIDTHS = option(
  'widths',
  '320,374,375,500,576,577,700,767,768,900,991,992,1100,1199,1200,1279,1280,1399,1400,1440,1920'
)
  .split(',')
  .map(Number)
  .sort((a, b) => a - b);
const STACKED_BELOW = Number(option('stacked-below', 992));
const HEIGHT = 900;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  return candidates.find(file => file && fs.existsSync(file));
}

// A minimal client of the Chrome DevTools protocol.
class Page {
  constructor(socket) {
    this.socket = socket;
    this.id = 0;
    this.waiting = new Map();
    this.loaded = [];
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id && this.waiting.has(message.id)) {
        const { resolve, reject } = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      } else if (message.method === 'Page.loadEventFired') this.loaded.splice(0).forEach(done => done());
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.waiting.set(id, { resolve, reject }));
  }
  async open(url, width) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false
    });
    const loaded = new Promise(resolve => this.loaded.push(resolve));
    await this.send('Page.navigate', { url });
    await Promise.race([loaded, sleep(15000)]);
    await sleep(2500);
  }
  async evaluate(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
}

// Runs inside the page: what it looks like at the width it is opened at.
function measure(stackedBelow) {
  const width = window.innerWidth;
  const rect = element => element.getBoundingClientRect();
  const clipped = element => {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (/hidden|clip|auto|scroll/.test(style.overflowX) && rect(parent).right <= width + 1) return true;
    }
    return false;
  };
  const sticking = [...document.body.querySelectorAll('*')].filter(element => {
    const box = rect(element),
      style = getComputedStyle(element);
    return (
      box.width > 0 &&
      box.right > width + 1 &&
      style.position !== 'fixed' &&
      style.visibility !== 'hidden' &&
      !clipped(element)
    );
  });
  const outermost = sticking.filter(element => !sticking.includes(element.parentElement));
  const describe = element =>
    element.tagName.toLowerCase() +
    (element.className && typeof element.className === 'string'
      ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.')
      : '') +
    ' (right edge ' +
    Math.round(rect(element).right) +
    ')';

  const stacked = [];
  const below = width < stackedBelow;
  for (const copy of document.querySelectorAll('heading-description .feature__copy')) {
    const heading = copy.querySelector('h1,h2,h3'),
      text = copy.querySelector('p');
    if (heading && text) stacked.push({ kind: 'heading above description', ok: rect(text).top >= rect(heading).bottom - 1 });
  }
  for (const row of document.querySelectorAll('.inline-row-group, .inline-row')) {
    const images = [...row.querySelectorAll('img')].filter(image => rect(image).width > 0);
    if (images.length < 2) continue;
    const boxes = images.map(rect);
    stacked.push({
      kind: 'pictures one under another',
      ok: boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom - 1)
    });
    // pictures that stand right against each other (a gap may be left out on purpose, so this is only a note)
    stacked.push({
      kind: 'pictures one under another have a gap between them',
      ok: boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom + 4),
      note: true
    });
  }

  // columns that have to stand one under another below the desktop width
  const columns = [
    ['.brief', ':scope > article'],
    ['.text-image__row', ':scope > .text-image__text, :scope > .text-image__media'],
    ['.structure-showcase__notes', ':scope > *:not(internal-divider)'],
    ['.lead--horizontal', ':scope > .lead__primary, :scope > .lead__secondary'],
    ['.results', ':scope > *:not(internal-divider)']
  ];
  for (const [container, children] of columns)
    for (const element of document.querySelectorAll(container)) {
      const boxes = [...element.querySelectorAll(children)].map(rect).filter(box => box.width > 0 && box.height > 0);
      if (boxes.length > 1)
        stacked.push({
          kind: container + ' columns stand one under another',
          ok: boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom - 1)
        });
    }

  // the grid of the page: the frame of the content, and where the left and the right parts of the text start
  const clientWidth = document.documentElement.clientWidth;
  const frame = document.querySelector('heading-description .feature__copy');
  const grid = { clientWidth, frame: null, items: [], cover: null };
  const heroBox = document.querySelector('.hero'),
    heroCopy = document.querySelector('.hero .hero-copy');
  if (heroBox && heroCopy) {
    const h = rect(heroBox);
    grid.cover = { left: h.left, right: clientWidth - h.right, copyLeft: rect(heroCopy).left };
  }
  if (frame) {
    const box = rect(frame);
    grid.frame = { left: box.left, width: box.width };
    const left = (selector, kind) => {
      for (const element of [...document.querySelectorAll(selector)].slice(0, 4)) {
        const b = rect(element);
        if (b.width > 0) grid.items.push({ kind, left: b.left, width: b.width });
      }
    };
    left('heading-description .feature__copy :is(h1, h2, h3)', 'left:heading');
    left('.hero .hero-copy', 'left:cover');
    left('.inline-row--stack > .inline-row-cell .standalone-text', 'first:text');
    left('heading-description .feature__copy p', 'right:description');
    left('section.brief:not(.brief--vertical) > article:first-of-type', 'left:brief');
    left('section.brief:not(.brief--vertical) > article:last-of-type', 'right:brief');
    left('section.brief--vertical > article', 'wide:brief');
    left('section.results > project-heading :is(h1, h2, h3)', 'left:results');
    left('section.results > .results__content', 'right:results');
  }

  const sizes = selector =>
    [...document.querySelectorAll(selector)].map(element => ({
      text: (element.textContent || '').trim().slice(0, 30),
      size: parseFloat(getComputedStyle(element).fontSize)
    }));
  return {
    width,
    grid,
    scrollWidth: document.documentElement.scrollWidth,
    sticking: outermost.slice(0, 5).map(describe),
    stackedExpected: below,
    stacked,
    headings: sizes('h1, h2, h3'),
    paragraphs: sizes('p')
  };
}

async function main() {
  const browser = findBrowser();
  if (!browser) {
    console.error('Chrome or Edge was not found. Set CHROME_PATH to the browser file.');
    process.exit(2);
  }
  let pages;
  const only = option('page', '');
  try {
    const list = await (await fetch(BASE + '/api/projects')).json();
    pages = (list.projects || list).filter(item => item.slug && (!only || item.slug === only));
  } catch {
    console.error(`${BASE} does not answer. Start the project first (npm start).`);
    process.exit(2);
  }
  if (!pages.length) {
    console.error('No published pages to check.');
    process.exit(2);
  }

  const port = 9300 + Math.floor(Math.random() * 500);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'check-widths-'));
  const chrome = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      'about:blank'
    ],
    { stdio: 'ignore' }
  );
  const failures = [];
  const notes = [];
  try {
    let target;
    for (let attempt = 0; attempt < 60 && !target; attempt++) {
      await sleep(250);
      try {
        const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        target = targets.find(item => item.type === 'page');
      } catch {}
    }
    if (!target) throw new Error('The browser did not start.');
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve);
      socket.addEventListener('error', () => reject(new Error('Cannot connect to the browser.')));
    });
    const page = new Page(socket);
    await page.send('Page.enable');

    for (const { slug } of pages) {
      const results = [];
      for (const width of WIDTHS) {
        await page.open(`${BASE}/projects/${slug}`, width);
        results.push(await page.evaluate(`(${measure})(${STACKED_BELOW})`));
        process.stdout.write('.');
      }
      for (const result of results) {
        const at = `${slug} @ ${result.width}px`;
        if (result.scrollWidth > result.width + 1)
          failures.push(`${at}: the page scrolls sideways (${result.scrollWidth}px wide)`);
        for (const element of result.sticking) failures.push(`${at}: sticks out of the screen: ${element}`);
        if (result.stackedExpected)
          for (const item of result.stacked)
            if (!item.ok && item.note) notes.push(`${at}: ${item.kind}: no`);
            else if (!item.ok) failures.push(`${at}: ${item.kind} is not stacked`);
      }
      // the content stands on the grid of its width (see GRID_DEFAULTS in src/app/visual/editor-grid.ts)
      for (const { width, grid } of results) {
        if (!grid.frame) continue;
        const at = `${slug} @ ${width}px`;
        const margin = width < 768 ? 20 : width < 1200 ? 40 : Math.max(80, (grid.clientWidth - 1280) / 2);
        const frameMargin = grid.frame.left;
        if (Math.abs(frameMargin - margin) > 1.5)
          failures.push(`${at}: the side margin is ${Math.round(frameMargin)}px, the grid says ${Math.round(margin)}px`);
        // a tablet and a phone: the cover is as wide as the screen, its text starts at the first column
        if (width < 992 && grid.cover) {
          if (Math.abs(grid.cover.left) > 1.5 || grid.cover.right > 1.5)
            failures.push(`${at}: the cover has side margins (${Math.round(grid.cover.left)}|${Math.round(grid.cover.right)}px), it has to fill the width`);
          if (Math.abs(grid.cover.copyLeft - margin) > 1.5)
            failures.push(`${at}: the text of the cover starts at ${Math.round(grid.cover.copyLeft)}px, the first column is at ${Math.round(margin)}px`);
        }
        if (width < STACKED_BELOW) continue;
        const column = (grid.frame.width - 11 * 24) / 12,
          pitch = column + 24;
        for (const item of grid.items) {
          // from 1200 the text starts at the second column (columns 2-6 and 8-11); on a small computer at the first
          // (columns 1-6 and 7-12)
          // only on a small computer: from 1200 a text of a "Блок" may be placed by hand
          if (item.kind.startsWith('first') && width >= 992) continue;
          const small = width < 992,
            left = item.kind.startsWith('left'),
            first = item.kind.startsWith('first'),
            wide = item.kind.startsWith('wide'),
            start = first ? 0 : wide ? (small ? 0 : 1) : left ? (small ? 0 : 1) : small ? 6 : 7,
            span = wide ? (small ? 8 : 7) : left ? (small ? 6 : 5) : small ? 6 : 4;
          const expectedLeft = grid.frame.left + start * pitch,
            expectedWidth = span * column + (span - 1) * 24;
          if (Math.abs(item.left - expectedLeft) > 1.5 || (!first && Math.abs(item.width - expectedWidth) > 2))
            failures.push(
              `${at}: ${item.kind} is at ${Math.round(item.left)}+${Math.round(item.width)}, the grid says ${Math.round(expectedLeft)}+${Math.round(expectedWidth)}`
            );
        }
      }
      // sizes of the same text at neighbouring widths
      for (const [group, strict] of [['headings', true], ['paragraphs', false]]) {
        for (let index = 0; index < results[0][group].length; index++) {
          for (let step = 1; step < results.length; step++) {
            const before = results[step - 1],
              after = results[step];
            const a = before[group][index],
              b = after[group][index];
            if (!a || !b || a.text !== b.text) continue;
            const wider = after.width - before.width;
            const text = `${slug}: "${b.text}" is ${a.size}px at ${before.width}px and ${b.size}px at ${after.width}px`;
            if (b.size < a.size - 0.5 && strict) failures.push(`${text}: a heading gets smaller on a wider screen`);
            else if (wider <= 2 && Math.abs(b.size - a.size) > 1)
              (strict ? failures : notes).push(`${text}: the size jumps at this width`);
          }
        }
      }
    }
    socket.close();
  } finally {
    chrome.kill();
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {}
  }

  console.log(`\n${pages.length} page(s) x ${WIDTHS.length} widths`);
  const unique = list => [...new Set(list)];
  if (notes.length) {
    console.log(`\nNotes (not errors)\n`);
    unique(notes)
      .slice(0, 15)
      .forEach(line => console.log('  ' + line));
    if (unique(notes).length > 15) console.log(`  ... and ${unique(notes).length - 15} more`);
  }
  if (failures.length) {
    console.log(`\n${unique(failures).length} problem(s):\n`);
    unique(failures).forEach(line => console.log('  ' + line));
    process.exit(1);
  }
  console.log('\nNo problems found.');
}

main().catch(error => {
  console.error(error.message);
  process.exit(2);
});
