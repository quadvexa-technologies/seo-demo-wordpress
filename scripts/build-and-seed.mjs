import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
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
const BACKUPS_DIR = path.join(DEMO_ROOT, 'backups', 'demo-01-wordpress');
const EVIDENCE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const WP_CLI = process.env.WP_PLAYGROUND_CLI || path.join(DEMO_ROOT, 'tools', 'wp-playground', 'wp-playground-localhost.mjs');
const WP_CACHE = process.env.WP_CACHE_DIR || path.join(DEMO_ROOT, 'tools', 'wp-cache');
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
        headers: { Connection: 'close' },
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

  // Verify strict loopback isolation at startup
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

  // Warm up Playground one-time initial request (handles synthetic 302 -> 200)
  let warm = await directHttpGet(`${ORIGIN}/`, 45000);
  if (warm.status >= 300 && warm.status < 400 && warm.headers.location) {
    warm = await directHttpGet(new URL(warm.headers.location, ORIGIN).href, 45000);
  }
  if (logPath) {
    await fs.writeFile(logPath, logs, 'utf8');
  }
  return { child, listeners, warmStatus: warm.status };
}

async function createBackupZip(destZip, shaManifestPath) {
  await fs.mkdir(BACKUPS_DIR, { recursive: true });
  await fs.rm(destZip, { force: true });
  execFileSync(
    'python',
    [
      '-c',
      `import os, hashlib, zipfile
site = r'${WP_SITE}'
dst = r'${destZip}'
entries = []
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as zf:
  for root, dirs, files in os.walk(os.path.join(site, 'wp-content')):
    if 'kalinga-html' in root or 'kalinga-demo-seed' in root:
      continue
    for fn in sorted(files):
      fp = os.path.join(root, fn)
      arc = os.path.relpath(fp, site).replace('\\\\', '/')
      zf.write(fp, arc)
      h = hashlib.sha256(open(fp, 'rb').read()).hexdigest()
      entries.append(f'{h}  {arc}')
  cfg = os.path.join(site, 'wp-config.php')
  if os.path.exists(cfg):
    zf.write(cfg, 'wp-config.php')
    entries.append(f"{hashlib.sha256(open(cfg, 'rb').read()).hexdigest()}  wp-config.php")
with open(r'${shaManifestPath}', 'w', encoding='utf-8') as mf:
  mf.write('\\n'.join(entries) + '\\n')
`,
    ],
    { timeout: 120000 }
  );
  const data = await fs.readFile(destZip);
  const sha = createHash('sha256').update(data).digest('hex');
  return { zipPath: destZip, bytes: data.length, mb: Number((data.length / 1048576).toFixed(2)), sha256: sha };
}

async function main() {
  await fs.mkdir(EVIDENCE_DIR, { recursive: true });
  await fs.mkdir(path.join(EVIDENCE_DIR, 'baseline'), { recursive: true });
  await fs.mkdir(path.join(EVIDENCE_DIR, 'post-fix'), { recursive: true });
  await fs.mkdir(path.join(EVIDENCE_DIR, 'screenshots'), { recursive: true });
  await fs.mkdir(path.join(EVIDENCE_DIR, 'client-deliverables'), { recursive: true });

  console.log('[Phase A.1] Preparing fresh WP 7.2 site directory...');
  await fs.rm(WP_SITE, { recursive: true, force: true });
  await fs.mkdir(WP_SITE, { recursive: true });

  let srv = null;
  try {
    const coldLog = path.join(EVIDENCE_DIR, 'baseline', 'playground-cold-install.log');
    srv = await startPlayground({
      installMode: 'download-and-install',
      blueprintPath: path.join(SITE_ROOT, 'blueprint.json'),
      logPath: coldLog,
    });
    console.log('[Phase A.1] WP 7.2 core installed strictly on 127.0.0.1. Stopping to stage theme/plugin/media...');
    await stopTree(srv.child.pid);
    srv = null;

    console.log('[Phase A.2] Installing pinned TSF 5.2.3, Baseline Child Theme, Plugin & Local Media...');
    const wpContent = path.join(WP_SITE, 'wp-content');
    execFileSync(
      'python',
      [
        '-c',
        `import zipfile, shutil, os
with zipfile.ZipFile(r'${path.join(SITE_ROOT, 'vendor-pins', 'autodescription.5.2.3.zip')}', 'r') as zf:
  zf.extractall(r'${path.join(wpContent, 'plugins')}')
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'baseline-src', 'theme')}', r'${path.join(wpContent, 'themes', 'kalinga-cooling-child')}', dirs_exist_ok=True)
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'baseline-src', 'plugin', 'kalinga-demo-core')}', r'${path.join(wpContent, 'plugins', 'kalinga-demo-core')}', dirs_exist_ok=True)
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'images')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo')}', dirs_exist_ok=True)
os.makedirs(r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed')}', exist_ok=True)
shutil.copy2(r'${path.join(SITE_ROOT, 'scripts', 'wp-seed-runner.php')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'wp-seed-runner.php')}')
shutil.copy2(r'${path.join(SITE_ROOT, 'custom-assets', 'pages-catalog.json')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'pages-catalog.json')}')
`,
      ],
      { timeout: 60000 }
    );

    // Create disposable seed blueprint for Baseline v1
    const seedBlueprintPath = path.join(SITE_ROOT, 'scripts', 'tmp-blueprint-seed-v1.json');
    const seedPhpCode = `<?php
require_once '/wordpress/wp-content/uploads/kalinga-demo-seed/wp-seed-runner.php';
$res = kalinga_apply_demo_state('baseline', '/wordpress/wp-content/uploads/kalinga-demo-seed/pages-catalog.json');
file_put_contents('/wordpress/wp-content/uploads/kalinga-demo-seed/seed-result.json', json_encode($res, JSON_PRETTY_PRINT));
`;
    await fs.writeFile(
      seedBlueprintPath,
      JSON.stringify(
        {
          preferredVersions: { php: '8.3', wp: '7.2' },
          features: { networking: false },
          steps: [
            { step: 'activatePlugin', pluginPath: 'autodescription/autodescription.php' },
            { step: 'activatePlugin', pluginPath: 'kalinga-demo-core/kalinga-demo-core.php' },
            { step: 'activateTheme', themeFolderName: 'kalinga-cooling-child' },
            { step: 'runPHP', code: seedPhpCode },
          ],
        },
        null,
        2
      ),
      'utf8'
    );

    console.log('[Phase B] Booting Playground to apply 14 pages + controlled Baseline v1 defects...');
    const seedLog = path.join(EVIDENCE_DIR, 'baseline', 'playground-seed-v1.log');
    srv = await startPlayground({
      installMode: 'install-from-existing-files-if-needed',
      blueprintPath: seedBlueprintPath,
      logPath: seedLog,
    });

    const seedResultRaw = await fs.readFile(
      path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'seed-result.json'),
      'utf8'
    );
    const seedResult = JSON.parse(seedResultRaw);
    assert.equal(seedResult.ok, true, `Baseline seed failed: ${seedResultRaw}`);
    assert.equal(seedResult.pagesSeededCount, 14, 'Expected exactly 14 pages seeded');

    const homeCheck = await directHttpGet(`${ORIGIN}/`);
    const restPages = await directHttpGet(`${ORIGIN}/?rest_route=/wp/v2/pages&per_page=20`);
    const pagesArr = JSON.parse(restPages.body);
    assert.equal(pagesArr.length, 14, `Expected 14 pages in WP REST API, got ${pagesArr.length}`);

    const listenersDuring = srv.listeners;
    const warmStatusDuring = srv.warmStatus;
    await stopTree(srv.child.pid);
    srv = null;

    await fs.rm(seedBlueprintPath, { force: true });
    await fs.rm(path.join(wpContent, 'uploads', 'kalinga-demo-seed'), { recursive: true, force: true });

    console.log('[Phase B] Creating verified cold Baseline v1 backup ZIP...');
    const baselineBackup = await createBackupZip(
      path.join(BACKUPS_DIR, 'demo-01-baseline-v1.zip'),
      path.join(BACKUPS_DIR, 'demo-01-baseline-v1.sha256')
    );

    const buildSummary = {
      builtAt: new Date().toISOString(),
      phase: 'Phase A (14-page build) + Phase B (Baseline v1 controlled defects)',
      strictLoopbackListeners: listenersDuring,
      warmStatus: warmStatusDuring,
      homeBytes: Buffer.byteLength(homeCheck.body, 'utf8'),
      hasHeavyBaselineHero: homeCheck.body.includes('hero-hvac-baseline-heavy.png'),
      hasBrokenJsonLd: homeCheck.body.includes('+91 00000 99999'),
      seedResult,
      baselineBackup,
    };
    await fs.writeFile(path.join(EVIDENCE_DIR, 'baseline', 'phase-a-b-build-summary.json'), JSON.stringify(buildSummary, null, 2), 'utf8');

    const { stdout: finalListen } = await runPs(`@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`);
    assert.equal(Number(finalListen.trim()), 0, 'Port 9411 must be closed cleanly');
    console.log(JSON.stringify(buildSummary, null, 2));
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
