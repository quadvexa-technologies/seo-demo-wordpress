import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const npmGlobalRoot = spawnSync('npm.cmd', ['root', '-g'], { encoding: 'utf8', shell: true }).stdout.trim();
const { chromium } = require(path.join(npmGlobalRoot, 'playwright', 'index.js'));
const AXE_PATH = path.join(npmGlobalRoot, '@axe-core', 'cli', 'node_modules', 'axe-core', 'axe.min.js');

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ROOT = DEMO_ROOT;
const WP_SITE = path.join(SITE_ROOT, 'wp-site');
const WP_CLI = process.env.WP_PLAYGROUND_CLI || path.join(DEMO_ROOT, 'tools', 'wp-playground', 'wp-playground-localhost.mjs');
const WP_CACHE = process.env.WP_CACHE_DIR || path.join(DEMO_ROOT, 'tools', 'wp-cache');
const RANKX_DIR = process.env.RANKX_DIR || '';
const EVIDENCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const LIGHTHOUSE_CLI = process.env.LIGHTHOUSE_CLI || '';
const CHROME_PATH = process.env.CHROME_PATH || undefined;
const PORT = 9411;
const ORIGIN = `http://127.0.0.1:${PORT}`;

function parseMode() {
  const arg = process.argv.find((a) => a.startsWith('--mode='));
  const mode = arg ? arg.split('=')[1] : 'baseline';
  if (mode !== 'baseline' && mode !== 'post-fix') {
    throw new Error(`Invalid --mode="${mode}". Expected baseline or post-fix.`);
  }
  return mode;
}

function runPs(script) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
  );
}

function tcpConnectCheck(host, port, timeoutMs = 2500) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: timeoutMs });
    let done = false;
    const finish = (reachable, code) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({ host, port, reachable, code });
    };
    socket.on('connect', () => finish(true, 'CONNECTED'));
    socket.on('timeout', () => finish(false, 'ETIMEDOUT'));
    socket.on('error', (err) => finish(false, err.code || 'ERROR'));
  });
}

function directHttpGet(targetUrl, { maxRedirects = 0, timeoutMs = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const u = new URL(targetUrl);
    const req = http.request(
      {
        hostname: u.hostname.replace(/^\[|\]$/g, ''),
        port: Number(u.port || 80),
        path: `${u.pathname}${u.search}`,
        method: 'GET',
        timeout: timeoutMs,
        headers: { Connection: 'close', 'User-Agent': 'Quadvexa-Demo-Auditor/1.0' },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', async () => {
          const body = Buffer.concat(chunks).toString('utf8');
          const elapsedMs = Math.round(performance.now() - t0);
          const status = res.statusCode ?? 0;
          const loc = res.headers.location ?? null;
          if (maxRedirects > 0 && status >= 300 && status < 400 && loc) {
            try {
              const next = new URL(loc, targetUrl).href;
              const hop = await directHttpGet(next, { maxRedirects: maxRedirects - 1, timeoutMs });
              resolve({
                initialStatus: status,
                redirectLocation: loc,
                finalStatus: hop.finalStatus ?? hop.status,
                finalUrl: hop.finalUrl ?? next,
                headers: hop.headers,
                body: hop.body,
                elapsedMs: elapsedMs + hop.elapsedMs,
              });
              return;
            } catch (err) {
              reject(err);
              return;
            }
          }
          resolve({
            initialStatus: status,
            redirectLocation: loc,
            status,
            finalStatus: status,
            finalUrl: targetUrl,
            headers: res.headers,
            body,
            elapsedMs,
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(Object.assign(new Error('HTTP timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', reject);
    req.end();
  });
}

async function stopTree(pid) {
  if (!pid) return;
  try {
    await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  } catch {}
  await new Promise((r) => setTimeout(r, 1200));
}

async function startPlayground(logPath) {
  const { stdout: preListen } = await runPs(`@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`);
  if (Number(preListen.trim()) !== 0) {
    throw new Error(`Port ${PORT} has active listener before start.`);
  }
  const args = [
    WP_CLI,
    'server',
    `--port=${PORT}`,
    '--wp=7.2',
    '--php=8.3',
    '--mount-dir-before-install',
    WP_SITE,
    '/wordpress',
    '--wordpress-install-mode=install-from-existing-files-if-needed',
  ];
  let logs = '';
  const state = { exited: false, code: null };
  const t0 = performance.now();
  const child = spawn(process.execPath, args, {
    cwd: SITE_ROOT,
    env: { ...process.env, USERPROFILE: WP_CACHE },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => {
    logs += d.toString('utf8');
  });
  child.stderr.on('data', (d) => {
    logs += d.toString('utf8');
  });
  child.on('exit', (code) => {
    state.exited = true;
    state.code = code;
  });

  const deadline = Date.now() + 180000;
  let ready = false;
  while (Date.now() < deadline) {
    if (state.exited) {
      throw new Error(`Playground exited early (${state.code}). Logs:\n${logs}`);
    }
    const tcp = await tcpConnectCheck('127.0.0.1', PORT, 1000);
    if (tcp.reachable && /WordPress is running on/i.test(logs)) {
      ready = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 900));
  }
  if (!ready) {
    await stopTree(child.pid);
    throw new Error(`Timed out waiting for Playground. Logs:\n${logs}`);
  }

  const { stdout: listenRaw } = await runPs(
    `@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess) | ConvertTo-Json -Compress`
  );
  const parsedL = JSON.parse(listenRaw.trim() || '[]');
  const listeners = Array.isArray(parsedL) ? parsedL : [parsedL];
  assert.ok(listeners.every((l) => l.LocalAddress === '127.0.0.1'), 'Expected 127.0.0.1-only binding');

  const nonLoopbackProbes = [];
  for (const h of ['192.168.29.28', '172.29.112.1', '::1']) {
    nonLoopbackProbes.push(await tcpConnectCheck(h, PORT, 2500));
  }
  assert.ok(nonLoopbackProbes.every((p) => !p.reachable && p.code === 'ECONNREFUSED'), 'Non-loopback IP reachable!');

  const warm = await directHttpGet(`${ORIGIN}/`, { maxRedirects: 5, timeoutMs: 45000 });
  if (logPath) {
    await fs.writeFile(logPath, logs, 'utf8');
  }
  return {
    child,
    startupElapsedMs: Math.round(performance.now() - t0),
    listeners,
    nonLoopbackProbes,
    warmRoot: { initialStatus: warm.initialStatus, finalStatus: warm.finalStatus, elapsedMs: warm.elapsedMs },
  };
}

function measurePlaygroundMemory(rootPid) {
  return runPs(`
    $os = Get-CimInstance Win32_OperatingSystem
    $procs = Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq ${rootPid} -or $_.ParentProcessId -eq ${rootPid} -or $_.CommandLine -match 'wp-playground' }
    $ws = ($procs | Measure-Object -Property WorkingSetSize -Sum).Sum
    $priv = ($procs | Measure-Object -Property PrivatePageCount -Sum).Sum
    [PSCustomObject]@{
      procCount = @($procs).Count
      workingSetMB = [Math]::Round($ws / 1MB, 2)
      privateMB = [Math]::Round($priv / 1MB, 2)
      hostFreeRamMB = [Math]::Round($os.FreePhysicalMemory / 1KB, 2)
    } | ConvertTo-Json -Compress
  `).then(({ stdout }) => JSON.parse(stdout.trim()));
}

function runRankX(scriptName, args, outPath) {
  const res = spawnSync(process.execPath, [path.join(RANKX_DIR, scriptName), ...args, '--json'], {
    cwd: SITE_ROOT,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 8 * 1024 * 1024,
  });
  let parsed = null;
  try {
    parsed = JSON.parse(res.stdout);
  } catch {
    parsed = { parseError: true, rawStdout: (res.stdout || '').slice(0, 2000) };
  }
  return fs
    .writeFile(outPath, JSON.stringify({ exitCode: res.status, result: parsed, stderr: (res.stderr || '').trim() }, null, 2), 'utf8')
    .then(() => ({ scriptName, args, exitCode: res.status, parsed }));
}

function summarizeRankXPage(p) {
  const facts = p.parsed?.facts || {};
  const findings = p.parsed?.findings || [];
  const counts = { error: 0, warn: 0, info: 0 };
  for (const f of findings) {
    if (f.level && counts[f.level] !== undefined) counts[f.level] += 1;
  }
  return {
    exitCode: p.exitCode,
    url: p.args[0],
    title: facts.title ?? null,
    description: facts.description ?? null,
    canonical: facts.canonical ?? null,
    robots: facts.robotsMeta?.map((m) => m.content).join(', ') || null,
    ogImage: facts.ogImage ?? null,
    words: facts.words ?? null,
    chars: facts.textChars ?? null,
    h1Count: facts.h1Count ?? null,
    jsonLdErrors: findings.filter((f) => f.rule === 'json-ld-parse').length,
    jsonLdCount: facts.jsonLdBlocks ?? 0,
    jsonLdTypes: facts.types ?? [],
    counts,
    findingRules: findings.map((f) => `${f.level}:${f.rule}`),
  };
}

function stripTagsText(html) {
  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i) || [html];
  return mainMatch[0]
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function median(nums) {
  const valid = nums.filter((n) => typeof n === 'number' && !Number.isNaN(n)).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : Number(((valid[mid - 1] + valid[mid]) / 2).toFixed(4));
}

async function runLighthouseSingle(url, outputPath, extraFlags = []) {
  const cleanEnv = { ...process.env, CHROME_PATH };
  delete cleanEnv.http_proxy;
  delete cleanEnv.https_proxy;
  delete cleanEnv.HTTP_PROXY;
  delete cleanEnv.HTTPS_PROXY;

  const args = [
    LIGHTHOUSE_CLI,
    url,
    '--output=json',
    `--output-path=${outputPath}`,
    '--quiet',
    '--chrome-flags=--headless=new',
    '--chrome-flags=--no-proxy-server',
    "--chrome-flags=--host-resolver-rules='MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'",
    ...extraFlags,
  ];
  const t0 = performance.now();
  let exitCode = 0;
  let stderr = '';
  try {
    const res = await execFileAsync(process.execPath, args, { env: cleanEnv, timeout: 180000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
    stderr = res.stderr || '';
  } catch (err) {
    exitCode = err.code ?? 1;
    stderr = err.stderr || err.message || '';
  }
  const lhr = JSON.parse(await fs.readFile(outputPath, 'utf8'));
  const pct = (id) => (typeof lhr.categories?.[id]?.score === 'number' ? Math.round(lhr.categories[id].score * 100) : null);
  return {
    exitCode,
    durationMs: Math.round(performance.now() - t0),
    reportPath: outputPath,
    runtimeError: lhr.runtimeError ?? null,
    runWarnings: lhr.runWarnings ?? [],
    categories: {
      performance: pct('performance'),
      accessibility: pct('accessibility'),
      bestPractices: pct('best-practices'),
      seo: pct('seo'),
    },
    metrics: {
      fcpMs: Math.round(lhr.audits?.['first-contentful-paint']?.numericValue ?? 0),
      lcpMs: Math.round(lhr.audits?.['largest-contentful-paint']?.numericValue ?? 0),
      cls: Number((lhr.audits?.['cumulative-layout-shift']?.numericValue ?? 0).toFixed(4)),
      tbtMs: Math.round(lhr.audits?.['total-blocking-time']?.numericValue ?? 0),
      speedIndexMs: Math.round(lhr.audits?.['speed-index']?.numericValue ?? 0),
      ttfbMs: Math.round(lhr.audits?.['server-response-time']?.numericValue ?? 0),
    },
    robotsTxtAuditScore: lhr.audits?.['robots-txt']?.score ?? null,
    metaDescAuditScore: lhr.audits?.['meta-description']?.score ?? null,
    listAuditScore: lhr.audits?.list?.score ?? null,
    stderrSnippet: stderr.trim().slice(0, 300),
  };
}

async function runPlaywrightAudits(mode, pageUrls, outModeDir, screenshotDir) {
  const axeSource = await fs.readFile(AXE_PATH, 'utf8');
  const browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
    headless: true,
    args: ['--no-proxy-server', '--disable-background-networking'],
  });
  const out = { templates: {}, screenshots: {} };
  try {
    const keyTemplates = [
      { key: 'home', url: pageUrls.home, shot: `${mode}-home` },
      { key: 'services', url: pageUrls.services, shot: `${mode}-services` },
      { key: 'commercial-hvac-amc', url: pageUrls['commercial-hvac-amc'], shot: `${mode}-amc` },
      { key: 'service-areas', url: pageUrls['service-areas'], shot: null },
      { key: 'contact', url: pageUrls.contact, shot: `${mode}-contact` },
      { key: 'monsoon-ac-maintenance-checklist', url: pageUrls['monsoon-ac-maintenance-checklist'], shot: null },
    ];

    for (const item of keyTemplates) {
      const blockedExternal = [];
      const consoleErrors = [];
      const ctxD = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
      const pD = await ctxD.newPage();
      pD.setDefaultTimeout(45000);
      pD.on('console', (m) => {
        if (m.type() === 'error') consoleErrors.push(m.text());
      });
      await ctxD.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.hostname !== '127.0.0.1') {
          blockedExternal.push(u.href);
          return r.abort();
        }
        return r.continue();
      });
      const respD = await pD.goto(item.url, { waitUntil: 'load' });
      await pD.waitForTimeout(700); // Allows delayed baseline CLS script (450ms) to settle cleanly
      await pD.addScriptTag({ content: axeSource });
      const desktopEval = await pD.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
        const jsonLdScripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => {
          try {
            return { valid: true, parsed: JSON.parse(s.textContent || '') };
          } catch (e) {
            return { valid: false, error: String(e), snippet: (s.textContent || '').slice(0, 140) };
          }
        });
        const h1Texts = Array.from(document.querySelectorAll('h1')).map((el) => el.textContent.trim());
        const mainText = (document.querySelector('main')?.innerText || document.body.innerText || '').replace(/\s+/g, ' ').trim();
        return {
          overflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          h1Count: h1Texts.length,
          h1Texts,
          renderedMainChars: mainText.length,
          jsonLdScripts,
          axeViolations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, description: v.description })),
          axePasses: r.passes.length,
        };
      });
      if (item.shot) {
        const dPath = path.join(screenshotDir, `${item.shot}-desktop.png`);
        await pD.screenshot({ path: dPath, fullPage: true });
        out.screenshots[`${item.key}_desktop`] = dPath;
      }
      await ctxD.close();

      // Mobile context (390x844)
      const ctxM = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      const pM = await ctxM.newPage();
      pM.setDefaultTimeout(45000);
      await ctxM.route('**/*', (r) => {
        const u = new URL(r.request().url());
        return u.hostname === '127.0.0.1' ? r.continue() : r.abort();
      });
      await pM.goto(item.url, { waitUntil: 'load' });
      await pM.waitForTimeout(700);
      await pM.addScriptTag({ content: axeSource });
      const mobileEval = await pM.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
        return {
          overflowPx: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          axeViolations: r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, description: v.description })),
          axePasses: r.passes.length,
        };
      });
      if (item.shot) {
        const mPath = path.join(screenshotDir, `${item.shot}-mobile.png`);
        await pM.screenshot({ path: mPath, fullPage: true });
        out.screenshots[`${item.key}_mobile`] = mPath;
      }
      await ctxM.close();

      out.templates[item.key] = {
        url: item.url,
        httpStatus: respD?.status() ?? null,
        desktop: desktopEval,
        mobile: mobileEval,
        blockedExternalRequests: Array.from(new Set(blockedExternal)),
        consoleErrors,
      };
    }

    // Opt-in Consent + Query-Parameter PII Leak Test
    {
      const piiUrl = `${pageUrls.home}${pageUrls.home.includes('?') ? '&' : '?'}utm_source=demo&email=visitor@example.invalid&token=secret123`;
      const cCtx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
      const collectReqs = [];
      const cPage = await cCtx.newPage();
      cPage.setDefaultTimeout(45000);
      await cCtx.route('**/*', (route) => {
        const urlStr = route.request().url();
        const u = new URL(urlStr);
        if (u.hostname !== '127.0.0.1') return route.abort();
        if (urlStr.includes('mock-collect')) {
          collectReqs.push({ phase: currentPhase, postData: route.request().postData() });
        }
        return route.continue();
      });
      let currentPhase = 'pre-consent';
      await cPage.goto(piiUrl, { waitUntil: 'load' });
      await cPage.waitForTimeout(700);
      const preCookies = (await cCtx.cookies()).filter((c) => c.name.startsWith('_ga'));
      const preCount = collectReqs.length;
      const prePayload = collectReqs[0]?.postData || null;

      let acceptResults = null;
      let withdrawResults = null;
      if (mode === 'post-fix') {
        const bannerVisible = await cPage.locator('#kx-consent-banner').isVisible();
        currentPhase = 'post-accept';
        await cPage.click('#kx-consent-accept');
        await cPage.waitForTimeout(700);
        const postCookies = (await cCtx.cookies()).filter((c) => c.name.startsWith('_ga'));
        const acceptReq = collectReqs.find((r) => r.phase === 'post-accept');
        const parsedAccept = acceptReq?.postData ? JSON.parse(acceptReq.postData) : null;
        acceptResults = {
          bannerVisible,
          cookieSet: postCookies.length > 0,
          collectCount: collectReqs.filter((r) => r.phase === 'post-accept').length,
          scrubbedDl: parsedAccept?.dl ?? null,
          leaksEmailOrToken: Boolean(parsedAccept?.dl && (parsedAccept.dl.includes('visitor@example.invalid') || parsedAccept.dl.includes('secret123'))),
          preservesUtm: Boolean(parsedAccept?.dl && parsedAccept.dl.includes('utm_source=demo')),
        };

        currentPhase = 'post-withdraw';
        await cPage.click('#kx-open-consent');
        await cPage.click('#kx-consent-reject');
        await cPage.waitForTimeout(400);
        const afterWithdrawCookies = (await cCtx.cookies()).filter((c) => c.name.startsWith('_ga'));
        withdrawResults = {
          cookiesRemaining: afterWithdrawCookies.length,
          consentStorage: await cPage.evaluate(() => localStorage.getItem('kalinga_consent_state')),
        };
      }
      await cCtx.close();

      out.consentAndPii = {
        testedUrl: piiUrl,
        preConsentCookiesCount: preCookies.length,
        preConsentCollectRequests: preCount,
        preConsentRawPayload: prePayload,
        acceptResults,
        withdrawResults,
      };
    }

    // Contact Form Functional & CRO E2E Test (invalid -> mocked 502 -> rapid double-click)
    {
      const fCtx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
      const fPage = await fCtx.newPage();
      fPage.setDefaultTimeout(45000);
      let enquiryPostCount = 0;
      let leadEventCount = 0;
      let simulate502 = false;

      await fCtx.route('**/*', (route) => {
        const uStr = route.request().url();
        const u = new URL(uStr);
        if (u.hostname !== '127.0.0.1') return route.abort();
        if (uStr.includes('/kalinga/v1/enquiry') && route.request().method() === 'POST') {
          enquiryPostCount += 1;
          if (simulate502) {
            return route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Simulated 502' }) });
          }
        }
        if (uStr.includes('/kalinga/v1/mock-collect') && route.request().method() === 'POST') {
          const pd = route.request().postData() || '';
          if (pd.includes('generate_lead')) leadEventCount += 1;
        }
        return route.continue();
      });

      await fPage.goto(pageUrls.contact, { waitUntil: 'load' });
      if (mode === 'post-fix') {
        await fPage.click('#kx-consent-accept').catch(() => {});
      }

      const requiredInputsCount = await fPage.evaluate(() => {
        if (document.getElementById('kalinga-baseline-form')) {
          return document.querySelectorAll('#kalinga-baseline-form input, #kalinga-baseline-form select').length;
        }
        return document.querySelectorAll('#kalinga-contact-form [required]').length;
      });
      const hasForLabels = await fPage.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('form input, form select, form textarea'));
        return inputs.every((el) => el.id && document.querySelector(`label[for="${el.id}"]`));
      });

      // 1. Invalid empty submission
      await fPage.click('#kalinga-submit-btn');
      await fPage.waitForTimeout(300);
      const invalidEnquiryCount = enquiryPostCount;
      const invalidStatus = (await fPage.textContent('#kalinga-form-status'))?.trim() || '';

      // 2. Fill valid fields + simulate 502 failure
      if (mode === 'baseline') {
        await fPage.fill('input[name="full_name"]', 'Demo Tester');
        await fPage.fill('input[name="email"]', 'tester@kalinga-cooling.invalid');
        await fPage.fill('input[name="phone"]', '+91 00000 00001');
        await fPage.fill('input[name="company"]', 'Synthetic Office');
        await fPage.fill('input[name="city"]', 'Bhubaneswar');
        await fPage.selectOption('select[name="service"]', 'split-ac');
        await fPage.fill('input[name="budget"]', 'Annual');
      } else {
        await fPage.fill('#kx-full-name', 'Demo Tester');
        await fPage.fill('#kx-email', 'tester@kalinga-cooling.invalid');
        await fPage.selectOption('#kx-service', 'split-ac');
        await fPage.fill('#kx-message', 'Need split AC drain check and filter servicing inspection.');
      }

      simulate502 = true;
      enquiryPostCount = 0;
      leadEventCount = 0;
      await fPage.click('#kalinga-submit-btn');
      await fPage.waitForTimeout(800);
      const err502LeadCount = leadEventCount;
      const err502Status = (await fPage.textContent('#kalinga-form-status'))?.trim() || '';

      // 3. Re-fill if needed and rapid double-click (two sequential click dispatches)
      simulate502 = false;
      enquiryPostCount = 0;
      leadEventCount = 0;
      if (mode === 'post-fix') {
        // Post-fix form only clears on 200; still ensure fields are filled
        const curName = await fPage.inputValue('#kx-full-name');
        if (!curName) {
          await fPage.fill('#kx-full-name', 'Demo Tester');
          await fPage.fill('#kx-email', 'tester@kalinga-cooling.invalid');
          await fPage.selectOption('#kx-service', 'split-ac');
          await fPage.fill('#kx-message', 'Need split AC drain check and filter servicing inspection.');
        }
      }
      await fPage.evaluate(() => {
        const b = document.getElementById('kalinga-submit-btn');
        b.click();
        b.click();
      });
      await fPage.waitForTimeout(2500);
      const doubleClickEnquiryPosts = enquiryPostCount;
      const doubleClickLeads = leadEventCount;
      const finalFormStatus = (await fPage.textContent('#kalinga-form-status'))?.trim() || '';

      await fCtx.close();
      out.contactFormE2E = {
        requiredFieldsCount: requiredInputsCount,
        allInputsHaveLabelFor: hasForLabels,
        invalidEnquiryPostCount: invalidEnquiryCount,
        invalidStatus,
        simulated502LeadEvents: err502LeadCount,
        simulated502Status: err502Status,
        doubleClickEnquiryPosts,
        doubleClickLeadEvents: doubleClickLeads,
        finalFormStatus,
      };
    }

    // In post-fix mode, also verify WordPress Admin + Block Editor + TSF SEO Settings regression
    if (mode === 'post-fix') {
      const aCtx = await browser.newContext({ viewport: { width: 1366, height: 800 }, serviceWorkers: 'block' });
      const aPage = await aCtx.newPage();
      aPage.setDefaultTimeout(60000);
      await aCtx.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
      await aPage.goto(`${ORIGIN}/wp-login.php`, { waitUntil: 'domcontentloaded' });
      await aPage.fill('#user_login', 'admin');
      await aPage.fill('#user_pass', 'password');
      await Promise.all([
        aPage.waitForURL((u) => u.pathname.includes('/wp-admin'), { timeout: 60000 }),
        aPage.click('#wp-submit'),
      ]);
      const adminHeading = (await aPage.locator('h1').first().textContent().catch(() => ''))?.trim();

      await aPage.goto(`${ORIGIN}/wp-admin/options-permalink.php`, { waitUntil: 'domcontentloaded' });
      const prettyChecked = await aPage.locator('input[name="selection"][value="/%postname%/"]').isChecked();

      await aPage.goto(`${ORIGIN}/wp-admin/edit.php?post_type=page`, { waitUntil: 'domcontentloaded' });
      const pageCountAdmin = await aPage.locator('#the-list tr').count();
      const adminShot = path.join(screenshotDir, 'post-fix-wp-admin-pages.png');
      await aPage.screenshot({ path: adminShot, fullPage: false });
      out.screenshots.wp_admin_pages = adminShot;

      // Open Split AC page in Block Editor to prove WordPress editor works post-remediation
      const splitEditHref = await aPage
        .locator('#the-list tr', { hasText: 'Split & Inverter AC Repair' })
        .first()
        .locator('a.row-title')
        .getAttribute('href');
      let editorLoaded = false;
      if (splitEditHref) {
        await aPage.goto(new URL(splitEditHref, ORIGIN).href, { waitUntil: 'domcontentloaded' });
        const canvasTitle = aPage.frameLocator('iframe[name="editor-canvas"]').locator('[aria-label="Add title"], h1.editor-post-title__input');
        const directTitle = aPage.locator('[aria-label="Add title"], h1.editor-post-title__input');
        await Promise.race([
          canvasTitle.waitFor({ state: 'visible', timeout: 45000 }).catch(() => {}),
          directTitle.waitFor({ state: 'visible', timeout: 45000 }).catch(() => {}),
        ]);
        editorLoaded = (await canvasTitle.isVisible().catch(() => false)) || (await directTitle.isVisible().catch(() => false));
        const editorShot = path.join(screenshotDir, 'post-fix-wp-block-editor.png');
        await aPage.screenshot({ path: editorShot, fullPage: false });
        out.screenshots.wp_block_editor = editorShot;
      }

      // Open TSF SEO Settings page
      await aPage.goto(`${ORIGIN}/wp-admin/admin.php?page=theseoframework-settings`, { waitUntil: 'domcontentloaded' });
      const tsfHeading = (await aPage.locator('h1, h2').first().textContent().catch(() => ''))?.trim();

      await aCtx.close();
      out.wpAdminRegression = {
        adminLoginPassed: true,
        adminHeading,
        prettyPermalinksChecked: prettyChecked,
        adminPagesListed: pageCountAdmin,
        blockEditorLoaded: editorLoaded,
        tsfAdminHeading: tsfHeading,
      };
    }
  } finally {
    await browser.close();
  }
  return out;
}

async function main() {
  const mode = parseMode();
  const outModeDir = path.join(EVIDENCE_ROOT, mode);
  const screenshotDir = path.join(EVIDENCE_ROOT, 'screenshots');
  await fs.mkdir(outModeDir, { recursive: true });
  await fs.mkdir(screenshotDir, { recursive: true });

  const buildSummary = JSON.parse(
    await fs.readFile(path.join(EVIDENCE_ROOT, 'baseline', 'phase-a-b-build-summary.json'), 'utf8')
  );
  const catalog = JSON.parse(await fs.readFile(path.join(SITE_ROOT, 'custom-assets', 'pages-catalog.json'), 'utf8'));
  const slugToId = buildSummary.seedResult.slugToId;
  const attIds = buildSummary.seedResult.attachmentIds;

  const pageUrls = {};
  for (const p of catalog.pages) {
    if (mode === 'baseline') {
      pageUrls[p.key] = p.key === 'home' ? `${ORIGIN}/` : `${ORIGIN}/?page_id=${slugToId[p.slug]}`;
    } else {
      pageUrls[p.key] = `${ORIGIN}${p.path}`;
    }
  }

  let srv = null;
  const report = { mode, auditedAt: new Date().toISOString(), pageUrls };
  try {
    console.log(`[${mode}] Booting WordPress Playground via loopback-enforced wrapper...`);
    srv = await startPlayground(path.join(outModeDir, `playground-${mode}.log`));
    report.startup = {
      startupElapsedMs: srv.startupElapsedMs,
      listeners: srv.listeners,
      nonLoopbackProbes: srv.nonLoopbackProbes,
      warmRoot: srv.warmRoot,
    };

    // Warm up key templates cleanly in baseline; in post-fix routeChecks captures genuine cold MISS (r1) -> warm HIT (r2) and leaves all 14 routes warm!
    if (mode === 'baseline') {
      for (const u of Object.values(pageUrls)) {
        await directHttpGet(u, { maxRedirects: 2, timeoutMs: 45000 });
      }
    }

    // 1. HTTP Route, Canonical, Trailing-Slash, Soft-404 & Cache Probes
    const routeChecks = {};
    for (const [k, u] of Object.entries(pageUrls)) {
      const r1 = await directHttpGet(u, { maxRedirects: 0 });
      const r2 = await directHttpGet(u, { maxRedirects: 0 });
      const canon = /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i.exec(r2.body)?.[1] ?? null;
      const metaRobots = /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i.exec(r2.body)?.[1] ?? null;
      routeChecks[k] = {
        url: u,
        status: r2.status,
        cacheHeaderFirst: r1.headers['x-kalinga-cache'] ?? null,
        cacheHeaderSecond: r2.headers['x-kalinga-cache'] ?? null,
        xRobotsTag: r2.headers['x-robots-tag'] ?? null,
        canonical: canon,
        metaRobots,
        rawMainChars: stripTagsText(r2.body).length,
        elapsedFirstMs: r1.elapsedMs,
        elapsedSecondMs: r2.elapsedMs,
      };
    }

    const legacyAc = await directHttpGet(`${ORIGIN}/ac-repair-old/`, { maxRedirects: 0 });
    const guideNoPrefix = await directHttpGet(`${ORIGIN}/monsoon-ac-maintenance-checklist/`, { maxRedirects: 0 });
    const noSlashServices = await directHttpGet(`${ORIGIN}/services`, { maxRedirects: 0 });
    const missingProbes = {};
    for (const mp of ['/nonexistent-demo-probe/', '/retired-hvac-offer/', '/random-missing-page-check/']) {
      const mRes = await directHttpGet(`${ORIGIN}${mp}`, { maxRedirects: 0 });
      missingProbes[mp] = {
        status: mRes.status,
        location: mRes.redirectLocation,
        xRobotsTag: mRes.headers['x-robots-tag'] ?? null,
        metaRobots: /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i.exec(mRes.body)?.[1] ?? null,
      };
    }
    const archiveProbes = {
      authorArchive: await directHttpGet(`${ORIGIN}/?author=1`, { maxRedirects: 0 }),
      attachmentPage: await directHttpGet(`${ORIGIN}/?attachment_id=${attIds['hero-hvac-baseline-heavy.png'] || 5}`, { maxRedirects: 0 }),
      tagArchive: await directHttpGet(`${ORIGIN}/tag/ac-tips/`, { maxRedirects: 0 }),
      robotsTxt: await directHttpGet(`${ORIGIN}/robots.txt`, { maxRedirects: 0 }),
    };

    report.httpProbes = {
      routeChecks,
      legacyRedirectCheck: {
        path: '/ac-repair-old/',
        status: legacyAc.status,
        location: legacyAc.redirectLocation,
      },
      guidePrefixRedirectCheck: {
        path: '/monsoon-ac-maintenance-checklist/',
        status: guideNoPrefix.status,
        location: guideNoPrefix.redirectLocation,
      },
      trailingSlashServicesCheck: {
        path: '/services',
        status: noSlashServices.status,
        location: noSlashServices.redirectLocation,
      },
      missingProbes,
      archiveProbes: Object.fromEntries(
        Object.entries(archiveProbes).map(([k, v]) => [
          k,
          {
            status: v.status,
            location: v.redirectLocation,
            xRobotsTag: v.headers['x-robots-tag'] ?? null,
            metaRobots: /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i.exec(v.body)?.[1] ?? null,
            bodySnippet: k === 'robotsTxt' ? v.body : v.body.slice(0, 180),
          },
        ])
      ),
    };

    // 2. RankX CLI Suite
    console.log(`[${mode}] Running RankX page audits, crawl, sitemap, and crawler checks...`);
    const rankxKeys = [
      'home',
      'services',
      'split-ac-repair-servicing',
      'commercial-hvac-amc',
      'khordha',
      'bhubaneswar',
      'cuttack',
      'monsoon-ac-maintenance-checklist',
      'contact',
    ];
    const rankxPages = {};
    for (const k of rankxKeys) {
      const r = await runRankX('audit-page.mjs', [pageUrls[k]], path.join(outModeDir, `rankx-audit-${k}.json`));
      rankxPages[k] = summarizeRankXPage(r);
    }
    const crawl = await runRankX('crawl-site.mjs', [`${ORIGIN}/`, '--max', '60'], path.join(outModeDir, 'rankx-crawl-site.json'));
    const sitemapWp = await runRankX('check-sitemap.mjs', [`${ORIGIN}/wp-sitemap.xml`], path.join(outModeDir, 'rankx-check-wp-sitemap.json'));
    let sitemapTsf = null;
    if (mode === 'post-fix') {
      sitemapTsf = await runRankX('check-sitemap.mjs', [`${ORIGIN}/sitemap.xml`], path.join(outModeDir, 'rankx-check-tsf-sitemap.json'));
    }
    const crawlers = await runRankX('check-crawlers.mjs', [`${ORIGIN}/`, '--live'], path.join(outModeDir, 'rankx-check-crawlers.json'));
    let gscAnalysis = null;
    if (mode === 'baseline') {
      gscAnalysis = await runRankX(
        'analyze-gsc.mjs',
        [path.join(outModeDir, 'gsc-csv'), '--min-impressions', '50'],
        path.join(outModeDir, 'rankx-analyze-gsc.json')
      );
    }
    report.rankx = {
      pages: rankxPages,
      crawlSite: {
        exitCode: crawl.exitCode,
        summary: crawl.parsed?.summary ?? null,
        findings: crawl.parsed?.findings ?? [],
      },
      wpSitemap: { exitCode: sitemapWp.exitCode, summary: sitemapWp.parsed?.summary ?? null, findings: sitemapWp.parsed?.findings ?? [] },
      tsfSitemap: sitemapTsf ? { exitCode: sitemapTsf.exitCode, summary: sitemapTsf.parsed?.summary ?? null, findings: sitemapTsf.parsed?.findings ?? [] } : null,
      crawlersLive: { exitCode: crawlers.exitCode, summary: crawlers.parsed?.summary ?? null, findings: crawlers.parsed?.findings ?? [] },
      gscAnalysisExitCode: gscAnalysis ? gscAnalysis.exitCode : null,
    };

    // 3. Playwright + axe-core + Raw-vs-DOM + Consent + Contact Form + Admin Regression
    console.log(`[${mode}] Running Playwright + axe-core + Consent + CRO E2E checks...`);
    report.playwright = await runPlaywrightAudits(mode, pageUrls, outModeDir, screenshotDir);
    const rawAmcChars = routeChecks['commercial-hvac-amc'].rawMainChars;
    const domAmcChars = report.playwright.templates['commercial-hvac-amc']?.desktop?.renderedMainChars ?? 0;
    report.rawVsDomAmc = { rawMainChars: rawAmcChars, renderedMainChars: domAmcChars, jsOnlyHiddenDelta: domAmcChars - rawAmcChars };

    // 4. 3x Matched Lighthouse Mobile + Desktop Runs on / (sequential!)
    console.log(`[${mode}] Running 3x Mobile + 3x Desktop sequential Lighthouse audits on /...`);
    // Ensure Homepage cache / PHP workers are warmed immediately before Lighthouse sequence
    await directHttpGet(`${ORIGIN}/`, { maxRedirects: 2, timeoutMs: 45000 });
    const mobRuns = [];
    const deskRuns = [];
    for (let i = 1; i <= 3; i += 1) {
      mobRuns.push(await runLighthouseSingle(`${ORIGIN}/`, path.join(outModeDir, `lighthouse-${mode}-mobile-${i}.json`), []));
    }
    for (let i = 1; i <= 3; i += 1) {
      deskRuns.push(
        await runLighthouseSingle(`${ORIGIN}/`, path.join(outModeDir, `lighthouse-${mode}-desktop-${i}.json`), ['--preset=desktop'])
      );
    }
    let moneyPageLh = null;
    if (mode === 'post-fix') {
      await directHttpGet(pageUrls['split-ac-repair-servicing'], { maxRedirects: 2, timeoutMs: 45000 });
      moneyPageLh = await runLighthouseSingle(
        pageUrls['split-ac-repair-servicing'],
        path.join(outModeDir, 'lighthouse-post-split-ac-mobile.json'),
        []
      );
    }

    const summarizeRuns = (runs) => ({
      runs,
      medians: {
        performance: median(runs.map((r) => r.categories.performance)),
        accessibility: median(runs.map((r) => r.categories.accessibility)),
        bestPractices: median(runs.map((r) => r.categories.bestPractices)),
        seo: median(runs.map((r) => r.categories.seo)),
        fcpMs: median(runs.map((r) => r.metrics.fcpMs)),
        lcpMs: median(runs.map((r) => r.metrics.lcpMs)),
        cls: median(runs.map((r) => r.metrics.cls)),
        tbtMs: median(runs.map((r) => r.metrics.tbtMs)),
        speedIndexMs: median(runs.map((r) => r.metrics.speedIndexMs)),
        ttfbMs: median(runs.map((r) => r.metrics.ttfbMs)),
      },
    });
    report.lighthouse = {
      mobileHome: summarizeRuns(mobRuns),
      desktopHome: summarizeRuns(deskRuns),
      mobileSplitAcSpotCheck: moneyPageLh,
    };

    report.peakMemory = await measurePlaygroundMemory(srv.child.pid);
  } finally {
    if (srv?.child?.pid) {
      await stopTree(srv.child.pid);
    }
    const { stdout: postL } = await runPs(`@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`);
    const { stdout: postP } = await runPs(
      `@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'wp-playground' }).Count`
    );
    report.cleanup = { port9411ListenersAfter: Number(postL.trim()), playgroundProcsAfter: Number(postP.trim()) };
  }

  const summaryPath = path.join(outModeDir, `${mode}-audit-summary.json`);
  await fs.writeFile(summaryPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(
    JSON.stringify(
      {
        mode,
        summaryPath,
        lighthouseMobileMedian: report.lighthouse?.mobileHome?.medians,
        lighthouseDesktopMedian: report.lighthouse?.desktopHome?.medians,
        crawlFindings: report.rankx?.crawlSite?.findings?.length,
        wpSitemapFindings: report.rankx?.wpSitemap?.findings?.length,
        tsfSitemapFindings: report.rankx?.tsfSitemap?.findings?.length,
        crawlersFindings: report.rankx?.crawlersLive?.findings?.length,
        cleanup: report.cleanup,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
