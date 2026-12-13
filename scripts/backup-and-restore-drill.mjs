import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const DEMO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ROOT = DEMO_ROOT;
const WP_SITE = path.join(SITE_ROOT, 'wp-site');
const BACKUPS_DIR = path.join(DEMO_ROOT, 'backups', 'demo-01-wordpress');
const EVIDENCE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'evidence');
const RANKX_DIR = process.env.RANKX_DIR || '';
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

async function sha256File(filePath) {
  const data = await fs.readFile(filePath);
  return { hex: createHash('sha256').update(data).digest('hex'), bytes: data.length };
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
        headers: { Connection: 'close', 'User-Agent': 'Quadvexa-Restore-Verifier/1.0' },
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

async function assertCleanPort() {
  const { stdout } = await runPs(
    `@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`
  );
  if (Number(stdout.trim()) !== 0) {
    throw new Error(`Port ${PORT} not clean before step!`);
  }
}

async function stopTree(pid) {
  if (!pid) return;
  try {
    await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  } catch {}
  await new Promise((r) => setTimeout(r, 1200));
}

async function startPlaygroundOnDir({ mountDir, installMode, blueprintPath }) {
  await assertCleanPort();
  const args = [
    WP_CLI,
    'server',
    `--port=${PORT}`,
    '--wp=7.2',
    '--php=8.3',
    '--mount-dir-before-install',
    mountDir,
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
  while (Date.now() < deadline) {
    if (state.exited) {
      throw new Error(`Playground exited early (${state.code}). Logs:\n${logs}`);
    }
    if (/WordPress is running on/i.test(logs)) {
      break;
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  const { stdout: listenRaw } = await runPs(
    `@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess) | ConvertTo-Json -Compress`
  );
  const parsed = JSON.parse(listenRaw.trim() || '[]');
  const listeners = Array.isArray(parsed) ? parsed : [parsed];
  assert.ok(listeners.length >= 1 && listeners.every((l) => l.LocalAddress === '127.0.0.1'), 'Expected 127.0.0.1 listener');

  let warm = await directHttpGet(`${ORIGIN}/`, 45000);
  if (warm.status >= 300 && warm.status < 400 && warm.headers.location) {
    warm = await directHttpGet(new URL(warm.headers.location, ORIGIN).href, 45000);
  }
  return { child, listeners, warmStatus: warm.status };
}

function runRankXAuditPage(url) {
  const res = spawnSync(process.execPath, [path.join(RANKX_DIR, 'audit-page.mjs'), url, '--json'], {
    cwd: SITE_ROOT,
    encoding: 'utf8',
    timeout: 60000,
  });
  const parsed = JSON.parse(res.stdout);
  return {
    exitCode: res.status,
    summary: parsed.summary,
    types: parsed.facts?.types ?? [],
    title: parsed.facts?.title ?? null,
  };
}

async function createColdFinalBackup(destZip, shaManifestPath) {
  await fs.mkdir(BACKUPS_DIR, { recursive: true });
  await fs.rm(destZip, { force: true });
  const fileCountRaw = execFileSync(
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
print(len(entries))
`,
    ],
    { encoding: 'utf8', timeout: 120000 }
  );
  const zipHash = await sha256File(destZip);
  return {
    zipPath: destZip,
    manifestPath: shaManifestPath,
    fileCount: Number(fileCountRaw.trim()),
    bytes: zipHash.bytes,
    mb: Number((zipHash.bytes / 1048576).toFixed(2)),
    sha256: zipHash.hex,
  };
}

async function main() {
  await assertCleanPort();
  const postFixDir = path.join(EVIDENCE_DIR, 'post-fix');
  await fs.mkdir(postFixDir, { recursive: true });

  const catalog = JSON.parse(await fs.readFile(path.join(SITE_ROOT, 'custom-assets', 'pages-catalog.json'), 'utf8'));
  const origDbSha = await sha256File(path.join(WP_SITE, 'wp-content', 'database', '.ht.sqlite'));

  console.log('[Phase F.1] Creating cold final Remediated v2 backup archive (keeping live wp-site untouched)...');
  const finalZipPath = path.join(BACKUPS_DIR, 'demo-01-final-v2.zip');
  const finalShaPath = path.join(BACKUPS_DIR, 'demo-01-final-v2.sha256');
  const finalBackup = await createColdFinalBackup(finalZipPath, finalShaPath);

  // Drill 1: Disposable Copy -> Simulated Break -> Restore strictly from demo-01-final-v2.zip
  const disposableRestoreDir = path.join(BACKUPS_DIR, 'disposable-restore-test');
  let srv = null;
  let restoreDrill = null;
  try {
    console.log('[Phase F.2] Preparing disposable WP copy & simulating destructive corruption...');
    await fs.rm(disposableRestoreDir, { recursive: true, force: true });
    execFileSync(
      'python',
      [
        '-c',
        `import shutil, os, zipfile
src = r'${WP_SITE}'
dst = r'${disposableRestoreDir}'
shutil.copytree(src, dst, ignore=shutil.ignore_patterns('kalinga-html', 'kalinga-demo-seed'))
# Simulated break: remove child theme, plugin, wp-config, and truncate SQLite DB
shutil.rmtree(os.path.join(dst, 'wp-content', 'themes', 'kalinga-cooling-child'), ignore_errors=True)
shutil.rmtree(os.path.join(dst, 'wp-content', 'plugins', 'kalinga-demo-core'), ignore_errors=True)
with open(os.path.join(dst, 'wp-content', 'database', '.ht.sqlite'), 'wb') as f:
  f.write(b'CORRUPTED_SIMULATED_BREAK')
if os.path.exists(os.path.join(dst, 'wp-config.php')):
  os.remove(os.path.join(dst, 'wp-config.php'))
# Now wipe wp-content and restore strictly from demo-01-final-v2.zip
shutil.rmtree(os.path.join(dst, 'wp-content'), ignore_errors=True)
with zipfile.ZipFile(r'${finalZipPath}', 'r') as zf:
  zf.extractall(dst)
`,
      ],
      { timeout: 120000 }
    );

    const restoredDbSha = await sha256File(path.join(disposableRestoreDir, 'wp-content', 'database', '.ht.sqlite'));
    assert.equal(restoredDbSha.hex, origDbSha.hex, 'Restored .ht.sqlite SHA-256 mismatch!');

    console.log('[Phase F.2] Booting restored disposable instance on 127.0.0.1:9411...');
    srv = await startPlaygroundOnDir({ mountDir: disposableRestoreDir, installMode: 'do-not-attempt-installing' });
    const all200 = [];
    for (const p of catalog.pages) {
      const r = await directHttpGet(`${ORIGIN}${p.path}`);
      assert.equal(r.status, 200, `Restored route failed: ${p.path} -> ${r.status}`);
      all200.push({ key: p.key, status: r.status });
    }
    const rRobots = await directHttpGet(`${ORIGIN}/robots.txt`);
    const rSitemap = await directHttpGet(`${ORIGIN}/wp-sitemap.xml`);
    const rLegacy = await directHttpGet(`${ORIGIN}/ac-repair-old/`);
    const r404 = await directHttpGet(`${ORIGIN}/nonexistent-demo-probe/`);
    assert.equal(rRobots.status, 200);
    assert.equal(rSitemap.status, 200);
    assert.equal(rLegacy.status, 301);
    assert.equal(r404.status, 404);

    const rankxHome = runRankXAuditPage(`${ORIGIN}/`);
    const rankxAmc = runRankXAuditPage(`${ORIGIN}/services/commercial-hvac-amc/`);
    assert.equal(rankxHome.exitCode, 0);
    assert.equal(rankxAmc.exitCode, 0);

    await stopTree(srv.child.pid);
    srv = null;
    await assertCleanPort();
    await fs.rm(disposableRestoreDir, { recursive: true, force: true });

    restoreDrill = {
      passed: true,
      dbSha256Match: restoredDbSha.hex === origDbSha.hex,
      originalSqliteSha256: origDbSha.hex,
      restoredSqliteSha256: restoredDbSha.hex,
      routesVerified200: all200.length,
      robotsStatus: rRobots.status,
      wpSitemapStatus: rSitemap.status,
      legacyRedirectStatus: rLegacy.status,
      legacyRedirectLocation: rLegacy.headers.location ?? null,
      notFoundStatus: r404.status,
      rankxHome,
      rankxAmc,
      disposableDirRemoved: true,
    };
  } finally {
    if (srv?.child?.pid) await stopTree(srv.child.pid);
    await fs.rm(disposableRestoreDir, { recursive: true, force: true }).catch(() => {});
  }

  // Drill 2: From-Scratch Clean Blueprint Rebuild Proof in second disposable folder
  const disposableBpDir = path.join(BACKUPS_DIR, 'disposable-blueprint-test');
  let blueprintDrill = null;
  try {
    console.log('[Phase F.3] Running clean from-scratch offline Blueprint rebuild test...');
    await fs.rm(disposableBpDir, { recursive: true, force: true });
    await fs.mkdir(disposableBpDir, { recursive: true });

    // Step 1: Fresh offline WP 7.2 core init
    srv = await startPlaygroundOnDir({
      mountDir: disposableBpDir,
      installMode: 'download-and-install',
      blueprintPath: path.join(SITE_ROOT, 'blueprint.json'),
    });
    await stopTree(srv.child.pid);
    srv = null;

    // Step 2: Overlay pinned TSF 5.2.3 + remediated-src + local images + seed runner
    const wpContent = path.join(disposableBpDir, 'wp-content');
    execFileSync(
      'python',
      [
        '-c',
        `import zipfile, shutil, os
with zipfile.ZipFile(r'${path.join(SITE_ROOT, 'vendor-pins', 'autodescription.5.2.3.zip')}', 'r') as zf:
  zf.extractall(r'${path.join(wpContent, 'plugins')}')
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'theme')}', r'${path.join(wpContent, 'themes', 'kalinga-cooling-child')}', dirs_exist_ok=True)
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'plugin', 'kalinga-demo-core')}', r'${path.join(wpContent, 'plugins', 'kalinga-demo-core')}', dirs_exist_ok=True)
shutil.copy2(r'${path.join(SITE_ROOT, 'custom-assets', 'remediated-src', 'advanced-cache.php')}', r'${path.join(wpContent, 'advanced-cache.php')}')
shutil.copytree(r'${path.join(SITE_ROOT, 'custom-assets', 'images')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo')}', dirs_exist_ok=True)
os.makedirs(r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed')}', exist_ok=True)
shutil.copy2(r'${path.join(SITE_ROOT, 'scripts', 'wp-seed-runner.php')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'wp-seed-runner.php')}')
shutil.copy2(r'${path.join(SITE_ROOT, 'custom-assets', 'pages-catalog.json')}', r'${path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'pages-catalog.json')}')
cfg_p = r'${path.join(disposableBpDir, 'wp-config.php')}'
cfg = open(cfg_p, 'r', encoding='utf-8').read()
if 'WP_CACHE' not in cfg:
  cfg = cfg.replace("/* That's all, stop editing! Happy publishing. */", "if ( ! defined( 'WP_CACHE' ) ) {\\n\\tdefine( 'WP_CACHE', true );\\n}\\n\\n/* That's all, stop editing! Happy publishing. */")
  open(cfg_p, 'w', encoding='utf-8').write(cfg)
`,
      ],
      { timeout: 60000 }
    );

    // Step 3: Execute standalone blueprint-final-v2.json
    srv = await startPlaygroundOnDir({
      mountDir: disposableBpDir,
      installMode: 'install-from-existing-files-if-needed',
      blueprintPath: path.join(SITE_ROOT, 'blueprint-final-v2.json'),
    });
    const rebuildRes = JSON.parse(
      await fs.readFile(path.join(wpContent, 'uploads', 'kalinga-demo-seed', 'rebuild-result.json'), 'utf8')
    );
    assert.equal(rebuildRes.ok, true);
    assert.equal(rebuildRes.pagesSeededCount, 14);
    assert.equal(rebuildRes.permalink, '/%postname%/');

    const bpHome = await directHttpGet(`${ORIGIN}/`);
    const bpCuttack = await directHttpGet(`${ORIGIN}/service-areas/cuttack/`);
    const bpRest = await directHttpGet(`${ORIGIN}/wp-json/wp/v2/pages?per_page=20`);
    const bpRestPages = JSON.parse(bpRest.body);
    assert.equal(bpHome.status, 200);
    assert.equal(bpCuttack.status, 200);
    assert.equal(bpRestPages.length, 14);
    const bpRankX = runRankXAuditPage(`${ORIGIN}/`);
    assert.equal(bpRankX.exitCode, 0);

    await stopTree(srv.child.pid);
    srv = null;
    await assertCleanPort();
    await fs.rm(disposableBpDir, { recursive: true, force: true });

    blueprintDrill = {
      passed: true,
      blueprintFile: path.join(SITE_ROOT, 'blueprint-final-v2.json'),
      pagesSeeded: rebuildRes.pagesSeededCount,
      restPagesCount: bpRestPages.length,
      homeStatus: bpHome.status,
      cuttackStatus: bpCuttack.status,
      rankxHome: bpRankX,
      disposableDirRemoved: true,
    };
  } finally {
    if (srv?.child?.pid) await stopTree(srv.child.pid);
    await fs.rm(disposableBpDir, { recursive: true, force: true }).catch(() => {});
  }

  const finalPortOut = await runPs(
    `@(Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue).Count`
  );
  const proof = {
    verifiedAt: new Date().toISOString(),
    finalBackup,
    restoreDrill,
    blueprintDrill,
    port9411ListenersAfter: Number(finalPortOut.stdout.trim()),
  };
  await fs.writeFile(path.join(postFixDir, 'backup-restore-proof.json'), JSON.stringify(proof, null, 2), 'utf8');
  console.log(JSON.stringify(proof, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
