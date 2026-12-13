# Case Study: Local Service WordPress SEO, GEO, AEO & Core Web Vitals Engineering (`DEMO-01`)

> **Disclosure:** **Kalinga Climate & Cooling Care** is a fictional WordPress local HVAC demonstration built strictly on isolated localhost (`http://127.0.0.1:9411/`). Metrics below reflect technical lab execution — not real Google Business Profile visibility, search rankings, or customer calls.

---

## 1. Executive Summary
- **Platform:** WordPress `7.2` · PHP `8.3` · SQLite (`Twenty Twenty-Five` child theme + `The SEO Framework v5.2.3` + custom plugin + `WP_CACHE`)
- **Scale:** `14` structured business, service, city-coverage, editorial guide, legal, and contact routes
- **Key Achievement:** Remediated `10` grouped WordPress defect classes cleanly without editing WordPress core files, lifting Mobile Homepage Lighthouse from `Perf 87–92 / A11y 90 / SEO 92` (`CLS 0.1399`) to **`100 / 100 / 100 / 100` (`CLS 0`, `LCP 1,214 ms`, `TTFB ~101 ms`)**, passing `9/9` RankX templates (`0` err/`0` warn), `14/14` XML sitemap hygiene, and `12/12` `axe-core` WCAG A/AA checks (`0` violations).

---

## 2. Fictional Client / Project Background
Local service companies using WordPress frequently suffer from broken permalink migrations after redesigns, orphan city landing pages, JS-injected comparison blocks that raw crawlers miss, malformed SEO plugin schema with inconsistent phone numbers, oversized hero PNGs, and unconsented tracking cookies. **Kalinga Climate & Cooling Care** models a realistic 14-page regional HVAC company serving Bhubaneswar, Khordha, and Cuttack to prove repeatable WordPress remediation engineering before touching any customer site.

---

## 3. Initial Technical, SEO, GEO, AEO, Performance & Accessibility Baseline
Under controlled Baseline `v1`:
- **Routing & Crawl Waste:** Raw query permalinks (`/?page_id=...`), **`3/3` soft-200 responses** where `404`/`301` belonged, thin author/tag archives exposed, `/wp-sitemap.xml` failed (`exitCode 1`), and `/service-areas/cuttack/` received `0` internal links (`13/14` crawled).
- **Schema & SSR Gaps:** Broken JSON-LD (`exitCode 1` across `9/9` templates), conflicting phone numbers, `96x96` icon fallback for `og:image`, and comparison tables/FAQs hidden behind client JavaScript (`337` raw HTML chars vs `1,057` DOM chars).
- **CWV, WCAG & Privacy Defects:** Un-sized `1.05 MB` PNG hero caused `CLS 0.1399` (`LCP 1,885–1,887 ms`, `TTFB ~2,040 ms`), `12+` contrast/list/select-label accessibility violations, `96–386 px` mobile horizontal overflow, pre-consent analytics cookies leaking `?email=`/`?token=`, and duplicate form submissions on double-click.

---

## 4. Key Fixes & Engineering Changes Implemented
1. **Clean Permalinks & Redirect Hygiene (`kalinga-demo-core.php`):** Enforced `/%postname%/` + `/guides/...` rewrite rules, single-hop `301` redirect (`/ac-repair-old/` -> `/services/split-ac-repair-servicing/`), genuine `404` + `noindex, follow`, thin archive exclusion, and verified `14/14` internal linking + `/wp-sitemap.xml`.
2. **Server-Rendered AEO Content & Unified `@graph` JSON-LD:** Rendered comparison matrices and `<details>` FAQs directly in PHP shortcodes (`2,460` raw words/chars parity verified), eliminated duplicate plugin auto-schema, and emitted clean `wp_json_encode()` `@graph` schema matching exact visible NAP (`+91 00000 00001`).
3. **Crawler Policy, Caching & Media Optimization:** Separated search crawlers (`OAI-SearchBot`, `PerplexityBot`, `Claude-SearchBot`, `Googlebot`, `Bingbot`) from training bots (`GPTBot`, `ClaudeBot`, `CCBot`) in `/robots.txt`, replaced `1.05 MB` PNG with `12.8 KB` `800x450` WebP (`fetchpriority="high"`), added lock-free `advanced-cache.php`, fixed `>= 4.5:1` contrast and keyboard-scrollable tables, and enforced opt-in consent + URL PII scrubbing + idempotent 4-field contact handling.

---

## 5. Structured Data, Crawling & Indexing Architecture
- Validated `@graph` across `9/9` distinct WordPress templates (`HVACBusiness`, `WebSite`, `WebPage` / `AboutPage` / `CollectionPage` / `ContactPage` / `TechArticle`, `BreadcrumbList`, `Service`).
- Clean `14`-URL `/wp-sitemap.xml` paired with atomic cached `/robots.txt` (`0` errors, `0` warnings in RankX).

---

## 6. Before-and-After Comparison Table

| Dimension | Baseline (`v1`) | Remediated (`v2`) |
|---|---:|---:|
| Indexable Pages Crawled / Inlinks | `13/14` (`Cuttack` orphaned) | **`14/14` (`0` orphans)** |
| Missing URLs / Legacy Migration | `3/3` soft-200 errors | Single-hop `301` + **`3/3` genuine `404`** |
| JSON-LD Templates Passing RankX | `0 / 9` (`9` parse errors) | **`9 / 9` valid (`0` err, `0` warn)** |
| Mobile Home Lighthouse (`3x` Med) | Perf `87–92` / A11y `90` / BP `100` / SEO `92` | **`100 / 100 / 100 / 100`** |
| Mobile Home LCP / CLS / TTFB | `1,885–1,887 ms` / `0.1399` / `~2,040 ms` | **`1,214 ms` / `0.000` / `~101 ms`** |
| Desktop Home Lighthouse | Perf `97` / A11y `90` / BP `100` / SEO `92` (`CLS 0.0723`) | **`100 / 100 / 100 / 100` (`CLS 0`, `LCP 306 ms`)** |
| `axe-core` WCAG A/AA (`6` D+M) | `12+` defects/page + `386 px` overflow | **`0` violations across `12/12`; `0 px` overflow** |
| Consent & Cold Restore | Pre-consent cookies + PII leak | **`0` pre-consent cookies; SQLite SHA-256 restore PASS** |

---

## 7. Visual Evidence & Screenshots

| Baseline (`v1`) | Remediated (`v2`) |
|---|---|
| ![Baseline Home](evidence/screenshots/baseline-home-desktop.png) | ![Final Home](evidence/screenshots/post-fix-home-desktop.png) |
| ![Baseline Services](evidence/screenshots/baseline-services-desktop.png) | ![Final Services](evidence/screenshots/post-fix-services-desktop.png) |

---

## 8. How to Reproduce / Inspect Locally
Follow `blueprint-final-v2.json` and [`scripts/`](./scripts/) alongside pinned dependency SHA-256 hashes in [`vendor-pins/PINNED-COMPONENTS.json`](./vendor-pins/PINNED-COMPONENTS.json). Static syntax & clean hygiene can be checked offline immediately with `python scripts/verify_clean_repo.py` and `php -l`.

---

## 9. Known Limitations & Unproven External Outcomes
Executed on isolated WordPress Playground SQLite/WebAssembly (`http://127.0.0.1:9411`) without real Apache/Nginx/MySQL production hosting, live Google Business Profile verification, or live search/AI indexing metrics (`Layer D` N/A). See [`evidence/KNOWN-LIMITATIONS.md`](./evidence/KNOWN-LIMITATIONS.md).

---

## 10. Related Demonstrations & Contact
- Central Portfolio Overview (`DEMO-00`–`DEMO-06`): [`@quadvexa-technologies/seo-geo-aeo-portfolio`](https://github.com/quadvexa-technologies/seo-geo-aeo-portfolio)
- WooCommerce Storefront Demo (`DEMO-02`): [`@quadvexa-technologies/seo-demo-woocommerce`](https://github.com/quadvexa-technologies/seo-demo-woocommerce)
- **Discuss a WordPress Technical SEO Audit:** [`https://quadvexa.com/contact`](https://quadvexa.com/contact)
