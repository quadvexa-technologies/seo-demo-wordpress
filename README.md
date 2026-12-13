# Kalinga Climate & Cooling Care — WordPress Technical SEO, GEO & AEO Demo (`DEMO-01`)

> **Portfolio Disclosure:** **Kalinga Climate & Cooling Care** (`Bhubaneswar` / `Khordha` / `Cuttack`, synthetic contact `+91 00000 00001`, `service@kalinga-cooling.invalid`) is an isolated **fictional WordPress demonstration** tested solely on local loopback (`http://127.0.0.1:9411/` via `@wp-playground/cli@3.1.54`, WP `7.2`, PHP `8.3`, SQLite). No live website, Google Business Profile, organic traffic, or real customer enquiries exist.

- **Case Study (Customer-Readable Walkthrough):** [`CASE-STUDY.md`](./CASE-STUDY.md)
- **Live Services Reference:** [`https://quadvexa.com/contact`](https://quadvexa.com/contact)
- **Central Portfolio Overview:** Companion to `seo-geo-aeo-portfolio` in [`@quadvexa-technologies`](https://github.com/quadvexa-technologies)

---

## 1. Architecture & Zero-Core-Edit Methodology

All fixes live cleanly outside WordPress core files inside three isolated layers (`custom-assets/remediated-src/` vs intentional `baseline-src/`):
1. **Child Theme (`kalinga-cooling-child`):** Semantic landmarks, WCAG `>= 4.5:1` palette, keyboard-accessible comparison table wrappers (`tabindex="0"`), responsive spacing (`0 px` mobile overflow), and `800x450` `12.8 KB` `fetchpriority="high"` WebP hero.
2. **Custom SEO/GEO/AEO Plugin (`kalinga-demo-core`):** Clean `/%postname%/` & `/guides/...` rewrite rules, single-hop `301` redirect (`/ac-repair-old/` -> `/services/split-ac-repair-servicing/`), genuine `404` (`noindex, follow`), clean `14`-page `/wp-sitemap.xml`, `robots.txt` AI search vs AI training separation, server-rendered PHP service comparison & FAQ shortcodes, unified `@graph` JSON-LD (`HVACBusiness` + `WebSite` + page types + `BreadcrumbList` + `Service`), strict opt-in consent, PII query stripping, and 4-field idempotent enquiry handling.
3. **Atomic Cache Drop-In (`advanced-cache.php`) + `The SEO Framework v5.2.3`:** Lock-free cached page delivery cutting Mobile Home TTFB from `2,040 ms` (`1,885–1,905 ms` baseline) down to **`90–101 ms`**.

---

## 2. Headline Baseline vs. Remediated Verification

| Check (`127.0.0.1:9411`) | Baseline (`v1`) | Remediated (`v2`) | Evidence |
|---|---:|---:|---|
| Pages Crawled / `/wp-sitemap.xml` | `13/14` (`Cuttack` orphaned); sitemap `exitCode 1` | **`14/14` (`0` orphans)**; sitemap `14/14` clean (`exitCode 0`) | [`evidence/post-fix-audit-summary.json`](./evidence/post-fix-audit-summary.json) |
| Legacy `301` & Missing URL `404` | `3/3` soft-200 catch-alls | Single-hop `301` + **`3/3` genuine `404`** | [`evidence/post-fix-audit-summary.json`](./evidence/post-fix-audit-summary.json) |
| Structured Data (`9` templates) | `9/9` JSON-LD parse errors | **`9/9` valid `@graph` (`0` errors, `0` warnings)** | [`evidence/post-fix-audit-summary.json`](./evidence/post-fix-audit-summary.json) |
| Mobile Home Lighthouse (`3x` med) | Perf `87–92`, A11y `90`, SEO `92` (`CLS 0.1399`) | **`100 / 100 / 100 / 100`** (`CLS 0`, `LCP 1,214 ms`, `TTFB ~101 ms`) | [`evidence/post-fix-audit-summary.json`](./evidence/post-fix-audit-summary.json) |
| Accessibility (`axe-core` `6` D+M) | `12+` contrast/form/list fails + `96–386 px` overflow | **`0` violations across `12/12` runs; `0 px` overflow** | [`evidence/post-fix-audit-summary.json`](./evidence/post-fix-audit-summary.json) |
| Consent & Clean-Room Restore | Pre-consent cookies + PII query leak | **`0` pre-consent cookies/hits; SQLite SHA-256 restore PASS** | [`evidence/backup-restore-proof.json`](./evidence/backup-restore-proof.json) |

---

## 3. Repository Layout & Quick Syntax/Hygiene Check

- `custom-assets/` — Complete before (`baseline-src/`) and after (`remediated-src/`) PHP plugin, child theme, atomic cache, catalog JSON, and local synthetic SVG/WebP media
- `blueprint.json` & `blueprint-final-v2.json` — Declarative WordPress Playground provisioning blueprints (`networking: false`)
- `vendor-pins/PINNED-COMPONENTS.json` — Exact WP `7.2`, PHP `8.3`, and `The SEO Framework 5.2.3` SHA-256 pins (`GPL-3.0-or-later`)
- `scripts/` & `evidence/` — Reproducible Playwright/RankX/Lighthouse scripts, sanitized summaries, backup proof, limitations, & screenshots

Run quick hygiene & PHP syntax checks locally:
```bash
python scripts/verify_clean_repo.py
find custom-assets -name '*.php' -print0 | xargs -0 -n1 php -l
```

Licensed under **GPL-3.0-or-later** ([`LICENSE`](./LICENSE)) with full third-party attribution in [`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md) and scope boundaries in [`evidence/KNOWN-LIMITATIONS.md`](./evidence/KNOWN-LIMITATIONS.md).
