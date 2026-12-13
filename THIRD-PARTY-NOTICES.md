# Asset, Dependency, License & Hash Manifest (DEMO-01)

**Workspace:** `internal-workspace (sanitized path)`  
**Evidence Root:** `internal-workspace (sanitized path)`  
**Manifest Verification Date:** `2026-12-09` (all hashes from [`vendor-pins/PINNED-COMPONENTS.json`](./vendor-pins/PINNED-COMPONENTS.json) & [backup-restore-proof.json](./evidence/backup-restore-proof.json))

---

## 1. Core WordPress, PHP & Playground Runtime Stack

| Component | Exact Version | License | Local Path / Pin | SHA-256 / Notes |
|---|---|---|---|---|
| `@wp-playground/cli` | `3.1.54` (`--ignore-scripts`) | `GPL-2.0-or-later` | `tools/wp-playground/package.json` | Project-local `overrides`: `ws@8.23.1`, `qs@6.16.2`, `isomorphic-git@1.38.8` (`0` audit vulns) |
| Loopback Enforcement Shims | Custom local | Internal | `tools/wp-playground/loopback-only-preload.mjs` + `wp-playground-localhost.mjs` | Forces strict `127.0.0.1`-only sockets (`ECONNREFUSED` on `192.168.29.28`, `172.29.112.1`, `::1`) |
| WordPress Core | `7.2` | `GPL-2.0-or-later` | Cached offline at `tools/wp-cache/.wordpress-playground/7.2.zip` | ZIP SHA-256 `1c2cc8b25bf47aedc0bf5efcdd3188280cadab326ef40f2f90f84940517889a7` (**0 core edits**) |
| PHP-WASM Runtime | `8.3` (`8.3.33` reported header) | `PHP-3.01` | Bundled via `@wp-playground/cli@3.1.54` | SQLite integration (`wp-content/database/.ht.sqlite`) |
| Parent Theme | `Twenty Twenty-Five` (`twentytwentyfive` `1.6`) | `GPL-2.0-or-later` | Bundled inside WordPress `7.2` (`wp-content/themes/twentytwentyfive/`) | Untouched upstream parent theme |
| `The SEO Framework` (`autodescription`) | `5.2.3` | `GPL-3.0` | `demo-01-wordpress/vendor-pins/autodescription.5.2.3.zip` (`848,116` bytes) | ZIP SHA-256 `c15c3896505d228d69f901753c280746764055d12c711118ed497fdf15ad06bf` |

## 2. Custom Child Theme, Plugin, Cache & Seeding Code (Quadvexa-Authored)

| Asset | Baseline v1 Path | Remediated v2 Path | Role |
|---|---|---|---|
| Child Theme (`Kalinga Cooling Child`) | `custom-assets/baseline-src/theme/` (`0.9.0-baseline`) | `custom-assets/remediated-src/theme/` (`1.0.0`) | Block templates, semantic `@graph` JSON-LD, lean critical CSS, local UI/consent JS |
| Functional Plugin (`Kalinga Demo Core`) | `custom-assets/baseline-src/plugin/kalinga-demo-core/` | `custom-assets/remediated-src/plugin/kalinga-demo-core/` | Permalink rule, `301` redirects, `wp-sitemap` filtering, `robots.txt` sections, SSR shortcodes, REST `/enquiry` & `/mock-collect`, cache invalidation |
| HTML/Robots Page Cache Drop-In | None | `custom-assets/remediated-src/advanced-cache.php` + `WP_CACHE = true` | Atomic lock-free static cache for anonymous `200` GET HTML & `/robots.txt` |
| Page Catalog & Seeder | `custom-assets/pages-catalog.json` + `scripts/wp-seed-runner.php` | Same (`remediated` mode) | Deterministic idempotent `14`-page seeding, parent hierarchy, staggered timestamps, TSF post/site options |
| Automation & Verification Scripts | `scripts/build-and-seed.mjs`, `scripts/generate-assets.py` | `scripts/remediate-demo-01.mjs`, `scripts/audit-site-suite.mjs`, `scripts/backup-and-restore-drill.mjs` | Build, remediation, matched before/after RankX/Playwright/`axe-core`/Lighthouse suite, restore & Blueprint drills |
| Reproducible Blueprints | `blueprint.json` | `blueprint-final-v2.json` | Offline `networking: false`, `WP 7.2`, `PHP 8.3` deterministic provisioning |

## 3. Synthetic Local Media Assets (`custom-assets/images/`)

| File | Bytes | SHA-256 | Usage & Notes |
|---|---:|---|---|
| `hero-hvac-baseline-heavy.png` | `1,049,471` | `ca1c38b1a935bcb03003f00fa5ea6e5bdac2b04085003ecf9820b3526ab029a6` | Baseline v1 intentional unoptimized un-sized hero (`WP-ISS-07`) |
| `hero-hvac-optimized.webp` | `12,838` | `042911634361265708339fc49e217d6345209a0e259788979b03fc015b8cf581` | Remediated v2 `800x450` WebP LCP hero (`-98.8%` size reduction, `fetchpriority="high"`) |
| `kalinga-logo.svg` | `716` | `fe6afd8a30bc921af8b0621b74899b19ea74c8ba17ff6f5231d5502059584224` | Vector brand logo (`220x48` explicit dimensions in Remediated header) |
| `kalinga-diagram-services.svg` | `2,035` | `5bc6e204f0846f12b7e6dd5f1948c3df97c9280dccc3de9e3a1e369deb52740b` | `680x250` 3-step HVAC diagnostic vector diagram |
| `kalinga-diagram-monsoon.svg` | `2,006` | `af75017195ed135bb928ef0fa52c703c4b507e969a57358bcbb798e723a680c0` | `680x250` monsoon AC checklist diagram |
| `kalinga-favicon-96.png` | `722` | `97d9690bc11fea8a7ea2072463f4a84bd7e7afa17141c7382786c33cd696476e` | `96x96` local PNG favicon (`site_icon`) |
| `kalinga-og-image.png` | `24,287` | `f2a837606bb1d83803c7a3a00be59d236e6516e1474d430923d052b41338dc50` | `1200x630` Open Graph card configured in Remediated v2 (`_social_image_url`) |

## 4. Cold Backup Archives (`internal-workspace (sanitized path)`)

| Archive | Size | Files | SHA-256 |
|---|---:|---:|---|
| `demo-01-baseline-v1.zip` (+ `.sha256`) | `18,781,853 B` (`17.91 MB`) | Baseline `wp-content` + `wp-config.php` | `9313011797f4897931f3dc323eb2c7d9c535ae19655114d8cb2391c20f599889` |
| `demo-01-final-v2.zip` (+ `.sha256`) | `19,020,977 B` (`18.14 MB`) | `970` files | `7be02a644c3205e39fc98036dbd7db3f936a805b5dc34fe46ee1a9b179091f11` |
