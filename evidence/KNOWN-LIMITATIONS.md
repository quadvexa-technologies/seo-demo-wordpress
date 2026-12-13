# Known Limitations & Scope Boundaries (`DEMO-01` WordPress)

1. **Isolated Localhost Playground Runtime Only (`http://127.0.0.1:9411`):** Executed on WordPress Playground PHP `8.3` WebAssembly + SQLite (`sqlite-database-integration`), not live Apache/Nginx/PHP-FPM + MySQL/MariaDB production hosting.
2. **External Search & GBP Unverified (`Layer D` N/A):** No live domain, Google Search Console verification, Bing Webmaster verification, or Google Business Profile ownership exists for fictional brand *Kalinga Climate & Cooling Care*.
3. **Synthetic Form Handling:** `/contact/` submissions route strictly to an isolated localhost SQLite test queue without external email/SMTP transmission.
4. **WordPress Binary Packages Excluded From Public Repo:** Reproducible pins for WordPress `7.2`, PHP `8.3`, `Twenty Twenty-Five`, and `The SEO Framework v5.2.3` are recorded in [`../vendor-pins/PINNED-COMPONENTS.json`](../vendor-pins/PINNED-COMPONENTS.json) rather than committing third-party ZIP binaries directly into Git.
