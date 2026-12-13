import hashlib
import json
import os
import random
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(ROOT, 'custom-assets', 'images')
VENDOR_DIR = os.path.join(ROOT, 'vendor-pins')
os.makedirs(ASSETS_DIR, exist_ok=True)
os.makedirs(VENDOR_DIR, exist_ok=True)


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def make_logo_svg():
    svg = """<svg xmlns="http://www.w3.org/2000/svg" width="220" height="48" viewBox="0 0 220 48" role="img" aria-label="Kalinga Climate and Cooling Care logo">
  <rect x="2" y="4" width="40" height="40" rx="10" fill="#0B2545"/>
  <path d="M22 11v26M11 24h22M14.5 16.5l15 15M29.5 16.5l-15 15" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round"/>
  <circle cx="22" cy="24" r="4" fill="#F8FAFC"/>
  <text x="52" y="23" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="14" font-weight="700" fill="#0B2545">Kalinga Climate</text>
  <text x="52" y="38" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="11" font-weight="600" fill="#0369A1">&amp; Cooling Care (Demo)</text>
</svg>
"""
    p = os.path.join(ASSETS_DIR, 'kalinga-logo.svg')
    with open(p, 'w', encoding='utf-8') as f:
        f.write(svg)
    return p


def make_diagram_svg(filename: str, title: str, subtitle: str, labels: list[str]):
    cards = []
    for i, lbl in enumerate(labels[:3]):
        x = 24 + i * 212
        cards.append(
            f'<rect x="{x}" y="92" width="196" height="128" rx="12" fill="#FFFFFF" stroke="#BAE6FD" stroke-width="2"/>'
            f'<circle cx="{x + 28}" cy="126" r="14" fill="#0284C7"/>'
            f'<text x="{x + 28}" y="131" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#FFFFFF">{i+1}</text>'
            f'<text x="{x + 20}" y="168" font-family="sans-serif" font-size="14" font-weight="700" fill="#0F172A">{lbl}</text>'
            f'<text x="{x + 20}" y="190" font-family="sans-serif" font-size="11" fill="#475569">Checklist verified locally</text>'
        )
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="680" height="250" viewBox="0 0 680 250" role="img" aria-label="{title}">
  <rect width="680" height="250" rx="14" fill="#F0F9FF"/>
  <text x="24" y="42" font-family="sans-serif" font-size="20" font-weight="700" fill="#0B2545">{title}</text>
  <text x="24" y="66" font-family="sans-serif" font-size="13" fill="#334155">{subtitle}</text>
  {''.join(cards)}
</svg>
"""
    p = os.path.join(ASSETS_DIR, filename)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(svg)
    return p


def draw_hvac_scene(width: int, height: int, noisy_uncompressed: bool = False) -> Image.Image:
    img = Image.new('RGB', (width, height), (11, 37, 69))
    draw = ImageDraw.Draw(img)

    # Smooth subtle vertical backdrop bands
    for y in range(height):
        t = y / max(1, height - 1)
        r = int(11 + t * 14)
        g = int(37 + t * 48)
        b = int(69 + t * 66)
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    # For baseline heavy PNG, add subtle pixel texture so PNG DEFLATE stays >320 KB realistically
    if noisy_uncompressed:
        rng = random.Random(20261209)
        px = img.load()
        for y in range(0, height, 2):
            for x in range(0, width, 2):
                dr = rng.randint(-12, 12)
                dg = rng.randint(-12, 12)
                db = rng.randint(-12, 12)
                cr, cg, cb = px[x, y]
                px[x, y] = (
                    max(0, min(255, cr + dr)),
                    max(0, min(255, cg + dg)),
                    max(0, min(255, cb + db)),
                )

    # Draw stylized technical cooling unit & airflow vectors (all proportional)
    sx, sy = width / 800.0, height / 450.0

    def S(val_x, val_y=None):
        return (int(val_x * sx), int(val_y * sy)) if val_y is not None else int(val_x * sx)

    # Accent grid lines
    for gx in range(80, 760, 80):
        draw.line([S(gx, 30), S(gx, 420)], fill=(25, 72, 118), width=1)
    for gy in range(60, 420, 60):
        draw.line([S(40, gy), S(760, gy)], fill=(25, 72, 118), width=1)

    # Indoor split/VRF unit body
    draw.rounded_rectangle([S(90, 95), S(450, 215)], radius=max(8, S(16)), fill=(248, 250, 252), outline=(14, 165, 233), width=max(2, S(3)))
    draw.rectangle([S(115, 178), S(425, 198)], fill=(3, 105, 161))
    draw.ellipse([S(408, 122), S(426, 140)], fill=(16, 185, 129))

    # Airflow curves
    for offset in (0, 28, 56):
        draw.arc([S(130 + offset * 2, 205 + offset), S(380 + offset, 275 + offset)], start=10, end=150, fill=(56, 189, 248), width=max(2, S(4)))

    # Outdoor condenser box on right
    draw.rounded_rectangle([S(495, 120), S(715, 345)], radius=max(8, S(14)), fill=(226, 232, 240), outline=(56, 189, 248), width=max(2, S(3)))
    draw.ellipse([S(520, 150), S(650, 280)], fill=(15, 23, 42), outline=(56, 189, 248), width=max(2, S(3)))
    draw.ellipse([S(570, 200), S(600, 230)], fill=(56, 189, 248))

    # Calibration badge bottom left
    draw.rounded_rectangle([S(90, 325), S(445, 392)], radius=max(6, S(10)), fill=(15, 23, 42), outline=(56, 189, 248), width=max(1, S(2)))
    try:
        font_lg = ImageFont.truetype('arial.ttf', max(14, S(20)))
        font_sm = ImageFont.truetype('arial.ttf', max(11, S(14)))
    except Exception:
        font_lg = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    draw.text(S(112, 338), 'HVAC & Commercial Cooling Systems', fill=(248, 250, 252), font=font_lg)
    draw.text(S(112, 366), 'Khordha | Bhubaneswar | Cuttack (Localhost Demo)', fill=(125, 211, 252), font=font_sm)
    return img


def make_favicon_and_og():
    # 96x96 clean crisp PNG favicon
    fav = Image.new('RGB', (96, 96), (11, 37, 69))
    d = ImageDraw.Draw(fav)
    d.rounded_rectangle([6, 6, 90, 90], radius=18, fill=(11, 37, 69), outline=(56, 189, 248), width=4)
    d.line([(48, 22), (48, 74)], fill=(56, 189, 248), width=6)
    d.line([(22, 48), (74, 48)], fill=(56, 189, 248), width=6)
    d.line([(30, 30), (66, 66)], fill=(186, 230, 253), width=4)
    d.line([(66, 30), (30, 66)], fill=(186, 230, 253), width=4)
    d.ellipse([39, 39, 57, 57], fill=(248, 250, 252))
    fav_p = os.path.join(ASSETS_DIR, 'kalinga-favicon-96.png')
    fav.save(fav_p, 'PNG', optimize=True)

    # 1200x630 OG image
    og = draw_hvac_scene(1200, 630, noisy_uncompressed=False)
    og_p = os.path.join(ASSETS_DIR, 'kalinga-og-image.png')
    og.save(og_p, 'PNG', optimize=True)
    return fav_p, og_p


def main():
    heavy_img = draw_hvac_scene(1600, 900, noisy_uncompressed=True)
    heavy_p = os.path.join(ASSETS_DIR, 'hero-hvac-baseline-heavy.png')
    heavy_img.save(heavy_p, 'PNG', compress_level=1)

    opt_img = draw_hvac_scene(800, 450, noisy_uncompressed=False)
    opt_webp_p = os.path.join(ASSETS_DIR, 'hero-hvac-optimized.webp')
    opt_img.save(opt_webp_p, 'WEBP', quality=80, method=6)

    generated = [
        make_logo_svg(),
        heavy_p,
        opt_webp_p,
        make_diagram_svg(
            'kalinga-diagram-services.svg',
            'Split, VRF & Chiller Diagnostic Flow',
            'Kalinga Climate & Cooling Care — Fictional Localhost Demo',
            ['Coil & Airflow Audit', 'Refrigerant & Amps Check', 'Written Maintenance Log'],
        ),
        make_diagram_svg(
            'kalinga-diagram-monsoon.svg',
            'Odisha Monsoon AC Care Guide',
            'Humidity, drainage, and voltage protection steps',
            ['Drain Line Flush', 'Outdoor Coil Clearance', 'Stabilizer & Earthing Check'],
        ),
        *make_favicon_and_og(),
    ]

    summary = {}
    for p in generated:
        summary[os.path.basename(p)] = {'bytes': os.path.getsize(p), 'sha256': sha256_file(p)}

    pin_manifest = {
        'generatedAt': '2026-12-09 IST',
        'demoWorkspace': ROOT,
        'runtimePins': {
            '@wp-playground/cli': {'version': '3.1.54', 'license': 'GPL-2.0-or-later', 'overrides': {'ws': '8.23.1', 'qs': '6.16.2', 'isomorphic-git': '1.38.8'}},
            'wordpressCore': {'version': '7.2', 'license': 'GPL-2.0-or-later', 'cacheZip': os.environ.get('WP_CORE_CACHE_ZIP', 'tools/wp-cache/.wordpress-playground/7.2.zip'), 'cacheZipSha256': sha256_file(os.environ.get('WP_CORE_CACHE_ZIP', 'tools/wp-cache/.wordpress-playground/7.2.zip'))},
            'phpRuntime': {'version': '8.3', 'license': 'PHP-3.01'},
            'parentTheme': {'slug': 'twentytwentyfive', 'version': '1.6', 'source': 'Bundled inside WordPress 7.2', 'license': 'GPL-2.0-or-later'},
            'seoPlugin': {'slug': 'autodescription', 'name': 'The SEO Framework', 'version': '5.2.3', 'license': 'GPL-3.0', 'sourceUrl': 'https://downloads.wordpress.org/plugin/autodescription.5.2.3.zip', 'localPin': os.path.join(VENDOR_DIR, 'autodescription.5.2.3.zip'), 'bytes': os.path.getsize(os.path.join(VENDOR_DIR, 'autodescription.5.2.3.zip')), 'sha256': sha256_file(os.path.join(VENDOR_DIR, 'autodescription.5.2.3.zip'))},
        },
        'syntheticLocalAssets': summary,
    }
    manifest_p = os.path.join(VENDOR_DIR, 'PINNED-COMPONENTS.json')
    with open(manifest_p, 'w', encoding='utf-8') as f:
        json.dump(pin_manifest, f, indent=2)
    print(json.dumps(pin_manifest, indent=2))


if __name__ == '__main__':
    main()
