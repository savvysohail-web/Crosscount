import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

/**
 * CROSSCOUNT BUG HUNTER
 * Opens the app, visits every tab, taps every safe button on every screen, and after each
 * step looks for: console errors, failed requests, sideways scrolling, content cut off the
 * screen, clipped or truncated text, buttons hidden under other things, tiny tap targets,
 * tiny text, broken images, content hidden behind the bottom dock, and blank screens.
 * It repeats everything with extra-large text (like a phone with big fonts).
 *
 * Output: a readable report in test-results/bug-report-<device>.md plus annotated
 * screenshots in test-results/issues/ (problems are outlined in red).
 * The test FAILS only for "error" level problems. "warn" problems are listed but allowed.
 */

type Issue = {
  level: 'error' | 'warn';
  kind: string;
  where: string;
  detail: string;
};

const SKIP_CLICK = /reset|delete|erase|clear|wipe|remove|restore|import|export|backup|sign out|log out|quit/i;
const MAX_CLICKS_PER_SCREEN = 30;
const SHOTS_DIR = 'test-results/issues';

// ---------- the in-page auditor (runs inside the browser) ----------
async function audit(page: Page): Promise<Omit<Issue, 'where'>[]> {
  return page.evaluate(() => {
    const out: { level: 'error' | 'warn'; kind: string; detail: string }[] = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const add = (level: 'error' | 'warn', kind: string, el: Element | null, extra = '', noText = false) => {
      let desc = '';
      if (el) {
        const e = el as HTMLElement;
        const txt = (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        const cls = (typeof e.className === 'string' ? e.className : '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
        desc = `<${e.tagName.toLowerCase()}${cls ? '.' + cls : ''}>${txt && !noText ? ` "${txt}"` : ''}`;
        e.setAttribute('data-bug', '1');
      }
      const key = kind + desc + extra;
      if (out.some((o) => o.kind + o.detail === key)) return;
      out.push({ level, kind, detail: `${desc} ${extra}`.trim() });
    };
    const visible = (el: Element) => {
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    };
    const inScroller = (el: Element) => {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const s = getComputedStyle(p);
        if (/(auto|scroll)/.test(s.overflowX) && p.scrollWidth > p.clientWidth) return true;
        p = p.parentElement;
      }
      return false;
    };
    const inHiddenOverflow = (el: Element) => {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const s = getComputedStyle(p);
        if (/(hidden|clip)/.test(s.overflowX)) {
          const pr = p.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          if (r.right > pr.right + 1 || r.left < pr.left - 1) return true;
        }
        p = p.parentElement;
      }
      return false;
    };
    const all = Array.from(document.body.querySelectorAll('*')).filter(visible);

    // 1. page scrolls sideways
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) {
      add('error', 'SIDEWAYS SCROLL', null, `page is ${de.scrollWidth}px wide on a ${de.clientWidth}px screen`);
    }

    // 2. elements poking out of the screen (left/right)
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if ((r.right > vw + 2 || r.left < -2) && !inScroller(el) && getComputedStyle(el).position !== 'fixed') {
        // ignore things that are clipped on purpose by an ancestor
        if (el.closest('[aria-hidden="true"]')) continue;
        add('error', 'CUT OFF SCREEN EDGE', el, `x ${Math.round(r.left)}→${Math.round(r.right)} (screen ${vw})`);
      }
    }

    // 3. text/content clipped inside its own box
    for (const el of all) {
      const h = el as HTMLElement;
      const s = getComputedStyle(h);
      const hasText = Array.from(h.childNodes).some((n) => n.nodeType === 3 && (n.textContent || '').trim());
      if (!hasText) continue;
      const clipX = /(hidden|clip)/.test(s.overflowX) && h.scrollWidth > h.clientWidth + 1;
      const clipY = /(hidden|clip)/.test(s.overflowY) && h.scrollHeight > h.clientHeight + 2;
      if (clipX) {
        const ell = s.textOverflow === 'ellipsis';
        add(ell ? 'warn' : 'error', ell ? 'TEXT TRUNCATED (...)' : 'TEXT CLIPPED', h, `${h.scrollWidth}px of text in ${h.clientWidth}px`);
      } else if (clipY && s.webkitLineClamp === 'none') {
        add('error', 'TEXT CUT OFF VERTICALLY', h, `${h.scrollHeight}px of text in ${h.clientHeight}px`);
      }
      // 4. tiny text
      const fs = parseFloat(s.fontSize);
      if (fs < 10 && (h.innerText || '').trim().length > 1) add('warn', 'TINY TEXT', h, `${fs}px`);
    }

    // 5. children hidden by an overflow:hidden parent
    for (const el of all) {
      if (inHiddenOverflow(el) && !inScroller(el) && !el.closest('[aria-hidden="true"]')) {
        const t = ((el as HTMLElement).innerText || '').trim();
        if (t) add('error', 'CONTENT CUT BY PARENT', el, 'sticks out of a clipped container');
      }
    }

    // 6. interactive elements: tap size + covered by something else
    const interactive = all.filter((e) => e.matches('button, a[href], input, select, textarea, [role="button"], [role="tab"]'));
    for (const el of interactive) {
      const r = el.getBoundingClientRect();
      if (vw < 768 && (r.width < 40 || r.height < 40) && !(el as HTMLInputElement).disabled) {
        add(Math.min(r.width, r.height) < 24 ? 'error' : 'warn', 'TAP TARGET TOO SMALL', el, `${Math.round(r.width)}x${Math.round(r.height)}px (want 44)`, true);
      }
      // is its center visible and not covered?
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx >= 0 && cx <= vw && cy >= 0 && cy <= vh) {
        const top = document.elementFromPoint(cx, cy);
        const chrome = (n: Element | null) => {
          for (let p: Element | null = n; p && p !== document.body; p = p.parentElement) {
            const pos = getComputedStyle(p).position;
            if (pos === 'fixed' || pos === 'sticky') return true;
          }
          return false;
        };
        if (top && top !== el && !el.contains(top) && !top.contains(el) && !chrome(top)) {
          add('error', 'BUTTON COVERED BY ANOTHER ELEMENT', el, `covered by ${(top as HTMLElement).tagName.toLowerCase()} "${((top as HTMLElement).innerText || '').slice(0, 20).replace(/\s+/g, ' ')}"`);
        }
      }
    }

    // 7. broken images
    for (const img of Array.from(document.images)) {
      if (visible(img) && img.complete && img.naturalWidth === 0) add('error', 'BROKEN IMAGE', img, img.currentSrc.slice(-50));
    }

    // 8. blank screen
    if ((document.body.innerText || '').trim().length < 15) add('warn', 'BLANK OR NEARLY EMPTY SCREEN', null, 'almost no text on screen');

    // 9. error text shown to the user
    if (/something went wrong|unexpected error|undefined|NaN|\[object Object\]/i.test(document.body.innerText || '')) {
      const m = (document.body.innerText.match(/something went wrong|unexpected error|undefined|NaN|\[object Object\]/i) || [''])[0];
      add('error', 'ERROR OR BAD VALUE SHOWN ON SCREEN', null, `"${m}"`);
    }
    return out;
  });
}

// last item scrolled all the way down must not hide behind the fixed bottom dock
async function auditBottomClearance(page: Page): Promise<Omit<Issue, 'where'>[]> {
  return page.evaluate(async () => {
    const res: { level: 'error' | 'warn'; kind: string; detail: string }[] = [];
    const nav = document.querySelector('nav[aria-label="Mobile navigation"]') as HTMLElement | null;
    if (!nav || getComputedStyle(nav).display === 'none') return res;
    const els = Array.from(document.querySelectorAll('main *')).filter((e) => {
      const r = e.getBoundingClientRect();
      return r.height > 8 && r.width > 8 && getComputedStyle(e).visibility !== 'hidden' && !nav.contains(e);
    });
    if (!els.length) return res;
    // the element that ends lowest on the page (in page coordinates)
    let last = els[0];
    let lastBottom = -1;
    for (const e of els) {
      const b = e.getBoundingClientRect().bottom + window.scrollY;
      if (b > lastBottom) { lastBottom = b; last = e; }
    }
    last.scrollIntoView({ block: 'end' });
    await new Promise((r) => setTimeout(r, 200));
    const navTop = nav.querySelector('div')!.getBoundingClientRect().top;
    const lowest = last.getBoundingClientRect().bottom;
    if (lowest > navTop + 2) {
      res.push({ level: 'error', kind: 'LAST CONTENT HIDDEN BEHIND BOTTOM DOCK', detail: `content ends at ${Math.round(lowest)}px but dock starts at ${Math.round(navTop)}px` });
    }
    window.scrollTo(0, 0);
    return res;
  });
}

// ---------- test plumbing ----------
function slug(s: string) {
  return s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50);
}

test('bug hunter: every screen, every button, normal and big text', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const device = testInfo.project.name;
  const issues: Issue[] = [];
  const seen = new Set<string>();
  let shotCount = 0;
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  // safety net: some build tools inject a helper called __name into the in-page code
  await page.addInitScript('window.__name = window.__name || function (f) { return f; };');

  const record = (where: string, list: Omit<Issue, 'where'>[]) => {
    for (const i of list) {
      // list each bug once (the first screen where it appeared); repeats are counted
      const key = `${i.kind}|${i.detail}`;
      if (seen.has(key)) {
        const first = issues.find((x) => `${x.kind}|${x.detail}` === key);
        if (first && !first.where.includes('(+')) first.where += ' (+more screens)';
        continue;
      }
      seen.add(key);
      issues.push({ ...i, where });
    }
  };

  // runtime problems
  page.on('pageerror', (e) => record('runtime', [{ level: 'error', kind: 'JAVASCRIPT CRASH', detail: e.message.slice(0, 200) }]));
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/favicon|ERR_BLOCKED|net::ERR_/i.test(t)) {
      record('runtime', [{ level: 'error', kind: 'CONSOLE ERROR', detail: t.slice(0, 200) }]);
    }
    if (m.type() === 'warning' && /key|each child|act\(|hydrat|Maximum update/i.test(t)) {
      record('runtime', [{ level: 'warn', kind: 'REACT WARNING', detail: t.slice(0, 200) }]);
    }
  });
  page.on('requestfailed', (r) => {
    if (!/favicon/.test(r.url())) record('runtime', [{ level: 'error', kind: 'REQUEST FAILED', detail: r.url().slice(-80) }]);
  });
  page.on('response', (r) => {
    if (r.status() >= 400) record('runtime', [{ level: 'error', kind: `HTTP ${r.status()}`, detail: r.url().slice(-80) }]);
  });

  const check = async (where: string, withShot = true) => {
    await page.waitForTimeout(250);
    let found = await audit(page);
    found = found.concat(await auditBottomClearance(page));
    if (where.startsWith('bigtext')) {
      // extra-large text is a stress test: report but do not fail on it
      found = found.map((f) => ({ ...f, level: 'warn' as const, kind: 'BIG TEXT: ' + f.kind }));
    }
    record(where, found);
    if (found.some((f) => f.level === 'error') && withShot && shotCount < 25) {
      shotCount++;
      await page
        .addStyleTag({ content: '[data-bug="1"]{outline:3px solid red !important;outline-offset:-1px}' })
        .catch(() => {});
      await page
        .screenshot({ path: `${SHOTS_DIR}/${device}-${slug(where)}.png`, fullPage: true })
        .catch(() => {});
    }
    await page.evaluate(() => document.querySelectorAll('[data-bug]').forEach((e) => e.removeAttribute('data-bug'))).catch(() => {});
  };

  const navButtons = () => page.locator('nav[aria-label$="navigation"] button:visible');

  async function sweep(mode: 'normal' | 'bigtext') {
    if (mode === 'bigtext') {
      await page.addStyleTag({ content: 'html{font-size:21px !important}' });
    }
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await check(`${mode}: first screen`);

    // dismiss any welcome/onboarding/modal by tapping its primary button a few times
    for (let i = 0; i < 4; i++) {
      if (await navButtons().count()) break;
      const b = page.locator('button:visible').filter({ hasNotText: SKIP_CLICK }).last();
      if (!(await b.count())) break;
      await b.click({ timeout: 2000 }).catch(() => {});
      await check(`${mode}: onboarding step ${i + 1}`);
    }

    const tabs = await navButtons().count();
    expect(tabs, 'navigation tabs should exist').toBeGreaterThan(0);

    for (let t = 0; t < tabs; t++) {
      const tabBtn = () => navButtons().nth(t);
      const tabName = ((await tabBtn().innerText().catch(() => '')) || `tab${t}`).trim().split('\n')[0];
      await tabBtn().click({ timeout: 3000 }).catch(() => {});
      await check(`${mode}: tab ${tabName}`);

      // tap every safe button on this screen
      const labels = await page.locator('main button:visible, main [role="button"]:visible, main [role="tab"]:visible').evaluateAll((els) =>
        els.map((e) => ((e as HTMLElement).innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()),
      );
      const uniq = Array.from(new Set(labels)).filter((l) => l && !SKIP_CLICK.test(l)).slice(0, MAX_CLICKS_PER_SCREEN);

      for (const label of uniq) {
        const target = page
          .locator('main button:visible, main [role="button"]:visible, main [role="tab"]:visible')
          .filter({ hasText: label.length > 1 ? label.slice(0, 40) : label })
          .first();
        if (!(await target.count())) continue;
        await target.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {});
        await target.click({ timeout: 2500 }).catch(() => {});
        await check(`${mode}: ${tabName} › tapped "${label.slice(0, 28)}"`);

        // if we landed in a game board, poke the number pad a little
        const pad = page.locator('[data-testid="number-pad-wrap"] button:visible');
        if (await pad.count()) {
          for (const k of [0, 3, 5]) {
            await pad.nth(Math.min(k, (await pad.count()) - 1)).click({ timeout: 1000 }).catch(() => {});
          }
          await check(`${mode}: ${tabName} › after typing on the pad`);
        }

        // get back to a known state: close dialogs, return to this tab, or reload
        await page.keyboard.press('Escape').catch(() => {});
        if (!(await navButtons().count())) {
          await page.goBack().catch(() => {});
          if (!(await navButtons().count())) {
            await page.goto('/', { waitUntil: 'networkidle' });
            if (mode === 'bigtext') await page.addStyleTag({ content: 'html{font-size:21px !important}' });
          }
        }
        await tabBtn().click({ timeout: 3000 }).catch(() => {});
      }
    }
  }

  await sweep('normal');
  await sweep('bigtext');

  // ---------- report ----------
  const errors = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warn');
  const lines = [
    `# Bug report: ${device}`,
    ``,
    `${errors.length} errors, ${warns.length} warnings`,
    ``,
    `## Errors (fix these first)`,
    ...(errors.length ? errors.map((i) => `- [${i.kind}] ${i.where}: ${i.detail}`) : ['- none']),
    ``,
    `## Warnings`,
    ...(warns.length ? warns.map((i) => `- [${i.kind}] ${i.where}: ${i.detail}`) : ['- none']),
  ];
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync(`test-results/bug-report-${device}.md`, lines.join('\n'));
  await testInfo.attach('bug-report', { body: lines.join('\n'), contentType: 'text/markdown' });
  console.log('\n' + lines.join('\n') + '\n');

  expect(errors.map((i) => `[${i.kind}] ${i.where}: ${i.detail}`), 'errors found, see bug-report').toEqual([]);
});
