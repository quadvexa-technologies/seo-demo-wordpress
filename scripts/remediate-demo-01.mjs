import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ROOT = DEMO_ROOT;
const WP_SITE = path.join(SITE_ROOT, 'wp-site');
const EVIDENCE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const WP_CLI = process.env.WP_PLAYGROUND_CLI || path.join(DEMO_ROOT, 'tools', 'wp-playground', 'wp-playground-localhost.mjs');
const WP_CACHE_DIR = process.env.WP_CACHE_DIR || path.join(DEMO_ROOT, 'tools', 'wp-cache');
const PORT = 9411;
const ORIGIN = `http://127.0.0.1:${PORT}`;

function runPs(script) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded],
    { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
  );
}

function tcpConnectCheck(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: timeoutMs });
    let done = false;
    const finish = (ok, code) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve({ host, port, ok, code });
    };
    socket.on('connect', () => finish(true, 'CONNECTED'));
    socket.on('timeout', () => finish(false, 'ETIMEDOUT'));
    socket.on('error', (err) => finish(false, err.code || 'ERROR'));
  });
}

function directHttpGet(url, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname,
        port: Number(u.port || 80),
        path: `${u.pathname}${u.search}`,
        method: 'GET',
        timeout: timeoutMs,
        headers: { Connection: 'close', 'User-Agent': 'Quadvexa-Demo-Remediator/1.0' },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        );
      }
    );
    req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function assertCleanPreStart() {
  const { stdout } = await runPs(`
    @(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count
  `);
  if (Number(stdout.trim()) !== 0) {
    throw new Error(`Port ${PORT} already listening before start!`);
  }
}

async function stopTree(pid) {
  if (!pid) return;
  try {
    await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  } catch {}
  await new Promise((r) => setTimeout(r, 1200));
}

async function startPlayground({ installMode, blueprintPath, logPath }) {
  await assertCleanPreStart();
  const args = [
    WP_CLI,
    'server',
    `--port=${PORT}`,
    '--wp=7.2',
    '--php=8.3',
    '--mount-dir-before-install',
    WP_SITE,
    '/wordpress',
    `--wordpress-install-mode=${installMode}`,
  ];
  if (blueprintPath) {
    args.push(`--blueprint=${blueprintPath}`);
  }

  let logs = '';
  const state = { exited: false, code: null };
  const child = spawn(process.execPath, args, {
    cwd: SITE_ROOT,
    env: { ...process.env, USERPROFILE: WP_CACHE_DIR },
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
    const tcp = await tcpConnectCheck('127.0.0.1', PORT, 800);
    if (tcp.ok && /WordPress is running on/i.test(logs)) {
      ready = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 900));
  }
  if (!ready) {
    await stopTree(child.pid);
    throw new Error(`Timed out waiting for Playground. Logs:\n${logs}`);
  }

  const { stdout: listenJson } = await runPs(`
    @(Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess) | ConvertTo-Json -Compress
  `);
  const parsedListeners = JSON.parse(listenJson.trim() || '[]');
  const listeners = Array.isArray(parsedListeners) ? parsedListeners : [parsedListeners];
  assert.ok(listeners.length >= 1, 'Expected active 9411 listener');
  assert.ok(
    listeners.every((l) => l.LocalAddress === '127.0.0.1'),
    `Non-loopback listener detected: ${JSON.stringify(listeners)}`
  );

  let warm = await directHttpGet(`${ORIGIN}/`, 45000);
  if (warm.status >= 300 && warm.status < 400 && warm.headers.location) {
    warm = await directHttpGet(new URL(warm.headers.location, ORIGIN).href, 45000);
  }
  if (logPath) {
    await fs.writeFile(logPath, logs, 'utf8');
  }
  return { child, listeners, warmStatus: warm.status };
}

async function enableWpCacheInConfig() {
  const cfgPath = path.join(WP_SITE, 'wp-config.php');
  let cfg = await fs.readFile(cfgPath, 'utf8');
  if (/define\s*\(\s*['"]WP_CACHE['"]\s*,\s*true\s*\)/i.test(cfg)) {
    return 'already-enabled';
  }
  const marker = "/* That's all, stop editing! Happy publishing. */";
  const cacheSnippet = "\nif ( ! defined( 'WP_CACHE' ) ) {\n\tdefine( 'WP_CACHE', true );\n}\n";
  if (cfg.includes(marker)) {
    cfg = cfg.replace(marker, `${cacheSnippet}\n${marker}`);
  } else {
    cfg = cfg.replace("require_once ABSPATH . 'wp-settings.php';", `${cacheSnippet}\nrequire_once ABSPATH . 'wp-settings.php';`);
  }
  await fs.writeFile(cfgPath, cfg, 'utf8');
  return 'inserted';
}

async function main() {
  await assertCleanPreStart();
  const wpContent = path.join(WP_SITE, 'wp-content');
  const postFixDir = path.join(EVIDENCE_DIR, 'post-fix');
  await fs.mkdir(postFixDir, { recursive: true });

  console.log('[Phase D.1] Replacing baseline child theme & plugin with Remediated v2 sources (zero leftover files)...');
  await fs.rm(path.join(wpContent, 'themes', 'kalinga-cooling-child'), { recursive: true, force: true });
  await fs.rm(path.join(wpContent, 'plugins', 'kalinga-demo-core'), { recursive: true, force: true });
  await fs.rm(path.join(wpContent, 'cache', 'kalinga-html'), { recursive: true, force: true });
  await fs.rm(path.join(wpContent, 'uploads', 'kalinga-demo-seed'), { recursive: true, force: true });

  execFileSync(
    'python',
    [
      '-c',
      `import shutil, os
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'theme')}', r'${path.join(wpContent, 'themes', 'kalinga-cooling-child')}')
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'plugin', 'kalinga-demo-core')}', r'${path.join(wpContent, 'plugins', 'kalinga-demo-core')}')
shutil.copy2(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'advanced-cache.php')}', r'${path.join(wpContent, 'advanced-cache.php')}')
os.makedirs(r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed')}', exist_ok=True)
shutil.copy2(r'${path.join(SITE_ROOT, 'scripts', 'wp-seed-runner.php')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'wp-seed-runner.php')}')
shutil.copy2(r'${path.join(SITE_ROOT, 'custom-assets', 'pages-catalog.json')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'pages-catalog.json')}')
`,
    ],
    { timeout: 60000 }
  );

  const wpCacheCfgStatus = await enableWpCacheInConfig();

  const remBlueprintPath = path.join(SITE_ROOT, 'scripts', 'tmp-blueprint-remediate-v2.json');
  const remPhpCode = `<?php
require_once '/wordpress/wp-content/uploads/kalinga-demo-seed/wp-seed-runner.php';
$res = kalinga_apply_demo_state('remediated', '/wordpress/wp-content/uploads/kalinga-demo-seed/pages-catalog.json');
file_put_contents('/wordpress/wp-content/uploads/kalinga-demo-seed/remediate-result.json', json_encode($res, JSON_PRETTY_PRINT));
`;
  await fs.writeFile(
    remBlueprintPath,
    JSON.stringify(
      {
        preferredVersions: { php: '8.3', wp: '7.2' },
        features: { networking: false },
        steps: [
          { step: 'activatePlugin', pluginPath: 'autodescription/autodescription.php' },
          { step: 'activatePlugin', pluginPath: 'kalinga-demo-core/kalinga-demo-core.php' },
          { step: 'activateTheme', themeFolderName: 'kalinga-cooling-child' },
          { step: 'runPHP', code: remPhpCode },
        ],
      },
      null,
      2
    ),
    'utf8'
  );

  let srv = null;
  try {
    console.log('[Phase D.2] Booting Playground on 127.0.0.1:9411 to apply Remediated v2 WP state & flush permalinks...');
    srv = await startPlayground({
      installMode: 'install-from-existing-files-if-needed',
      blueprintPath: remBlueprintPath,
      logPath: path.join(postFixDir, 'playground-remediate-v2.log'),
    });

    const remRaw = await fs.readFile(path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'remediate-result.json'), 'utf8');
    const remResult = JSON.parse(remRaw);
    assert.equal(remResult.ok, true, `Remediation failed: ${remRaw}`);
    assert.equal(remResult.pagesSeededCount, 14);
    assert.equal(remResult.permalink, '/%postname%/');

    await stopTree(srv.child.pid);
    srv = null;

    await fs.rm(remBlueprintPath, { force: true });
    await fs.rm(path.join(wpContent, 'uploads', 'kalinga-demo-seed'), { recursive: true, force: true });
    await fs.rm(path.join(wpContent, 'cache', 'kalinga-html'), { recursive: true, force: true });

    console.log('[Phase D.3] Clean cold reboot to verify saved TSF options, sitemaps, robots.txt & HTML cache...');
    srv = await startPlayground({
      installMode: 'do-not-attempt-installing',
      blueprintPath: null,
      logPath: path.join(postFixDir, 'playground-remediate-verify.log'),
    });

    // Quick sanity probes on fresh boot (mirrors exact post-fix startup state)
    const homeMissRes = await directHttpGet(`${ORIGIN}/`);
    const homeHitRes = await directHttpGet(`${ORIGIN}/`);
    const robotsRes = await directHttpGet(`${ORIGIN}/robots.txt`);
    const sitemapRes = await directHttpGet(`${ORIGIN}/sitemap.xml`);
    const wpSitemapRes = await directHttpGet(`${ORIGIN}/wp-sitemap.xml`);
    const wpPagesSitemapRes = await directHttpGet(`${ORIGIN}/wp-sitemap-posts-page-1.xml`);
    const oldRedirectRes = await directHttpGet(`${ORIGIN}/ac-repair-old/`);
    const notFoundRes = await directHttpGet(`${ORIGIN}/nonexistent-demo-probe/`);
    const cuttackRes = await directHttpGet(`${ORIGIN}/service-areas/cuttack/`);

    const smokeSummary = {
      remediatedAt: new Date().toISOString(),
      wpCacheConfig: wpCacheCfgStatus,
      strictLoopbackListeners: srv.listeners,
      remediateResult: remResult,
      sanityChecks: {
        homeCacheMissHeader: homeMissRes.headers['x-kalinga-cache'] ?? null,
        homeCacheHitHeader: homeHitRes.headers['x-kalinga-cache'] ?? null,
        robotsStatus: robotsRes.status,
        robotsLocation: robotsRes.headers.location ?? null,
        robotsSnippet: robotsRes.body,
        tsfSitemapStatus: sitemapRes.status,
        tsfSitemapLocation: sitemapRes.headers.location ?? null,
        wpSitemapStatus: wpSitemapRes.status,
        wpSitemapHasIndex: wpSitemapRes.body.includes('<sitemapindex'),
        wpPagesSitemapStatus: wpPagesSitemapRes.status,
        wpPagesSitemapLocCount: (wpPagesSitemapRes.body.match(/<loc>/g) || []).length,
        legacyRedirectStatus: oldRedirectRes.status,
        legacyRedirectLocation: oldRedirectRes.headers.location ?? null,
        notFoundStatus: notFoundRes.status,
        cuttackStatus: cuttackRes.status,
      },
    };

    await stopTree(srv.child.pid);
    srv = null;

    // Clear warm HTML cache once so Step 5 audit cleanly measures cold MISS -> warm HIT!
    await fs.rm(path.join(wpContent, 'cache', 'kalinga-html'), { recursive: true, force: true });

    const { stdout: postL } = await runPs(`@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`);
    assert.equal(Number(postL.trim()), 0, 'Port 9411 must be closed cleanly');
    smokeSummary.port9411ListenersAfter = 0;

    await fs.writeFile(path.join(postFixDir, 'phase-d-remediation-summary.json'), JSON.stringify(smokeSummary, null, 2), 'utf8');
    console.log(JSON.stringify(smokeSummary, null, 2));
  } finally {
    if (srv?.child?.pid) {
      await stopTree(srv.child.pid);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
