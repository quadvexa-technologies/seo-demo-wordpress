# Source Provenance & Publication Redactions — `seo-demo-wordpress` (`DEMO-01`)

- **Internal Source Provenance:** Exported cleanly from internal WordPress simulation `demo-01-wordpress/` and cold final backup archive `demo-01-final-v2.zip` (`19,020,977 B`, SHA-256 `7be02a644c3205e39fc98036dbd7db3f936a805b5dc34fe46ee1a9b179091f11`, `.ht.sqlite` SHA-256 `d1a1d1af...`).
- **Sanitizations & Redactions Applied:**
  1. Excluded full WordPress core runtime tree (`wp-site/`), internal SQLite DB file (`.ht.sqlite`), `.zip` binary archives (`autodescription.5.2.3.zip`), and local Playground cache while retaining `custom-assets/` (`baseline-src`, `remediated-src`, locally generated SVG/WebP/PNG assets), `blueprint*.json`, `PINNED-COMPONENTS.json`, and automated scripts.
  2. Normalized absolute Windows workspace paths and local user profile paths across `scripts/`, `vendor-pins/PINNED-COMPONENTS.json`, and `evidence/*.json`.
  3. Replaced verbose standalone Lighthouse run JSON files with the verified structured summaries in `evidence/baseline-audit-summary.json` and `evidence/post-fix-audit-summary.json`.
