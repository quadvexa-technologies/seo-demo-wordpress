<?php
/**
 * Plugin Name: Kalinga Demo Core (Remediated v1.0.0)
 * Description: Production-ready SEO, GEO, AEO, accessibility, CRO, privacy consent, and HTML cache invalidation for Kalinga Climate & Cooling Care (DEMO-01).
 * Version: 1.0.0
 * Author: Quadvexa Demo Simulation
 * License: GPL-2.0-or-later
 */

defined( 'ABSPATH' ) || exit;

function kalinga_url_by_slug( $slug ) {
    if ( $slug === '' || $slug === 'home' ) {
        return home_url( '/' );
    }
    if ( $slug === 'monsoon-ac-maintenance-checklist' || $slug === 'guides/monsoon-ac-maintenance-checklist' ) {
        return home_url( '/guides/monsoon-ac-maintenance-checklist/' );
    }
    $page = get_page_by_path( $slug );
    if ( ! $page ) {
        $q = get_posts( array(
            'name'        => basename( $slug ),
            'post_type'   => 'page',
            'post_status' => 'publish',
            'numberposts' => 1,
        ) );
        $page = ! empty( $q ) ? $q[0] : null;
    }
    if ( $page ) {
        return trailingslashit( get_permalink( $page->ID ) );
    }
    return home_url( '/' . trim( $slug, '/' ) . '/' );
}

/**
 * Invalidate WP HTML page cache cleanly on any content, option, or theme update.
 */
function kalinga_purge_html_cache() {
    $dir = WP_CONTENT_DIR . '/cache/kalinga-html';
    if ( ! is_dir( $dir ) ) {
        return;
    }
    $files = array_merge( glob( $dir . '/*.html' ) ?: array(), glob( $dir . '/*.txt' ) ?: array() );
    foreach ( $files as $f ) {
        @unlink( $f );
    }
}
add_action( 'save_post', 'kalinga_purge_html_cache' );
add_action( 'delete_post', 'kalinga_purge_html_cache' );
add_action( 'trashed_post', 'kalinga_purge_html_cache' );
add_action( 'update_option_permalink_structure', 'kalinga_purge_html_cache' );
add_action( 'update_option_autodescription-site-settings', 'kalinga_purge_html_cache' );
add_action( 'switch_theme', 'kalinga_purge_html_cache' );

/**
 * Custom guide permalink + WP-ISS-01 / WP-ISS-02 clean routing & sitemap hygiene.
 */
add_action( 'init', function () {
    add_rewrite_rule(
        '^guides/monsoon-ac-maintenance-checklist/?$',
        'index.php?pagename=monsoon-ac-maintenance-checklist',
        'top'
    );
} );

add_filter( 'page_link', function ( $link, $post_id ) {
    $post = get_post( $post_id );
    if ( $post && $post->post_name === 'monsoon-ac-maintenance-checklist' && get_option( 'permalink_structure' ) ) {
        return home_url( '/guides/monsoon-ac-maintenance-checklist/' );
    }
    return $link;
}, 10, 2 );

/**
 * WP-ISS-01: Single-hop 301 redirects for legacy / old paths + guide slug normalization.
 * WP-ISS-02 / WP-ISS-03: Send X-Robots-Tag: noindex, follow on 404 & thin archives/attachments (no soft-404 redirects!).
 */
add_action( 'template_redirect', function () {
    $req_uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '';
    $path    = trim( (string) wp_parse_url( $req_uri, PHP_URL_PATH ), '/' );

    if ( $path === 'ac-repair-old' ) {
        wp_redirect( home_url( '/services/split-ac-repair-servicing/' ), 301 );
        exit;
    }
    if ( $path === 'monsoon-ac-maintenance-checklist' ) {
        wp_redirect( home_url( '/guides/monsoon-ac-maintenance-checklist/' ), 301 );
        exit;
    }
    if ( is_404() || is_author() || is_tag() || is_category() || is_date() || is_attachment() || is_search() ) {
        if ( ! headers_sent() ) {
            header( 'X-Robots-Tag: noindex, follow', true );
        }
    }
}, 5 );

/**
 * WP-ISS-02: Restrict BOTH WordPress Core /wp-sitemap.xml and TSF /sitemap.xml strictly to canonical 14 public pages.
 */
add_filter( 'wp_sitemaps_add_provider', function ( $provider, $name ) {
    if ( in_array( $name, array( 'users', 'taxonomies' ), true ) ) {
        return false;
    }
    return $provider;
}, 10, 2 );

add_filter( 'wp_sitemaps_post_types', function ( $post_types ) {
    if ( isset( $post_types['page'] ) ) {
        return array( 'page' => $post_types['page'] );
    }
    return $post_types;
} );

add_filter( 'the_seo_framework_sitemap_supported_post_types', function () {
    return array( 'page' );
} );

/**
 * WP-ISS-09: Ensure search & AI search crawlers (Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, PerplexityBot, Applebot) are explicitly allowed,
 * while separating model-training bots cleanly and advertising /sitemap.xml.
 */
add_filter( 'the_seo_framework_robots_txt_sections', function ( $sections ) {
    unset( $sections['baseline_ai_search_block'], $sections['block_ai'] );
    if ( isset( $sections['default'] ) && is_array( $sections['default'] ) ) {
        $sections['default']['allow'] = array( '/wp-admin/admin-ajax.php', '/' );
    }
    $sections['ai_search_allow'] = array(
        'user-agent' => array( 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Googlebot', 'Bingbot', 'Applebot' ),
        'allow'      => array( '/' ),
        'disallow'   => array( '/wp-admin/' ),
        'priority'   => 15,
    );
    $sections['ai_training_disallow'] = array(
        'user-agent' => array(
            'GPTBot',
            'CCBot',
            'Google-Extended',
            'ClaudeBot',
            'Applebot-Extended',
            'Amazonbot',
            'Meta-ExternalAgent',
            'FacebookBot',
        ),
        'disallow'   => array( '/' ),
        'priority'   => 20,
    );
    return $sections;
}, 25 );

/**
 * Shortcodes for accessible semantic navigation, service hubs, Cuttack linking, full raw HTML, CRO form, and consent banner.
 */
add_shortcode( 'kalinga_header', function () {
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $logo = esc_url( $upload_base . 'kalinga-demo/kalinga-logo.svg' );
    $nav_items = array(
        array( 'Home', kalinga_url_by_slug( 'home' ) ),
        array( 'Services', kalinga_url_by_slug( 'services' ) ),
        array( 'Service Areas', kalinga_url_by_slug( 'service-areas' ) ),
        array( 'Monsoon Guide', kalinga_url_by_slug( 'guides/monsoon-ac-maintenance-checklist' ) ),
        array( 'About', kalinga_url_by_slug( 'about' ) ),
        array( 'Contact', kalinga_url_by_slug( 'contact' ) ),
    );
    $li_html = '';
    foreach ( $nav_items as $item ) {
        $li_html .= '<li><a href="' . esc_url( $item[1] ) . '">' . esc_html( $item[0] ) . '</a></li>';
    }
    return '<a class="kx-skip" href="#main-content">Skip to main content</a>'
        . '<div class="kalinga-demo-banner">DEMONSTRATION ONLY — LOCALHOST TEST SITE | Kalinga Climate &amp; Cooling Care (Fictional Demo)</div>'
        . '<header class="kx-header"><div class="kalinga-wrap kx-header-inner">'
        . '<a href="' . esc_url( home_url( '/' ) ) . '" aria-label="Kalinga Climate and Cooling Care Home"><img src="' . $logo . '" width="220" height="48" alt="Kalinga Climate &amp; Cooling Care Logo"></a>'
        . '<nav aria-label="Primary navigation"><ul class="kx-nav">' . $li_html . '</ul></nav>'
        . '</div></header>';
} );

add_shortcode( 'kalinga_footer', function () {
    $out = '<footer class="kx-footer"><div class="kalinga-wrap">'
        . '<div class="kx-footer-grid">'
        . '<div><p><strong>Kalinga Climate &amp; Cooling Care</strong></p>'
        . '<p>Fictional Local HVAC &amp; AC Service Demonstration covering Bhubaneswar, Khordha &amp; Cuttack, Odisha.</p>'
        . '<p>Phone: <a href="tel:+910000000001">+91 00000 00001</a><br>Email: <a href="mailto:service@kalinga-cooling.invalid">service@kalinga-cooling.invalid</a></p></div>'
        . '<div><p><strong>Cooling Services</strong></p><ul>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'services' ) ) . '">Services Hub</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ) . '">Split &amp; Inverter AC Repair</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'services/commercial-hvac-amc' ) ) . '">Commercial HVAC &amp; AMC</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'services/vrf-ductable-installation' ) ) . '">VRF &amp; Ductable Installation</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'services/cold-storage-maintenance' ) ) . '">Cold Storage Maintenance</a></li>'
        . '</ul></div>'
        . '<div><p><strong>Service Areas &amp; Resources</strong></p><ul>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'service-areas' ) ) . '">Service Areas Overview</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">Khordha AC Service</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">Bhubaneswar AC Service</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/cuttack' ) ) . '">Cuttack AC Service</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'guides/monsoon-ac-maintenance-checklist' ) ) . '">Monsoon AC Checklist</a></li>'
        . '</ul></div>'
        . '<div><p><strong>Company &amp; Privacy</strong></p><ul>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'about' ) ) . '">About Us</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Request Inspection</a></li>'
        . '<li><a href="' . esc_url( kalinga_url_by_slug( 'privacy-policy' ) ) . '">Privacy &amp; Enquiry Notice</a></li>'
        . '</ul>'
        . '<p><button type="button" id="kx-open-consent" class="kx-btn-secondary">Cookie &amp; Privacy Preferences</button></p>'
        . '</div></div></div></footer>'
        . '<div id="kx-consent-banner" class="kx-consent-bar" role="dialog" aria-labelledby="kx-consent-heading" hidden>'
        . '<p id="kx-consent-heading"><strong>Analytics Preferences (Localhost Demo):</strong> Zero tracking cookies or telemetry requests load until you accept optional analytics. Sensitive URL parameters such as email or token are stripped before simulated logging.</p>'
        . '<div class="kx-consent-actions">'
        . '<button type="button" id="kx-consent-accept" class="kx-btn">Accept Analytics</button>'
        . '<button type="button" id="kx-consent-reject" class="kx-btn-secondary">Essential Only</button>'
        . '</div></div>';
    return $out;
} );

add_shortcode( 'kalinga_breadcrumbs', function () {
    if ( is_front_page() || is_404() ) {
        return '';
    }
    $post_id = get_queried_object_id();
    $post    = $post_id ? get_post( $post_id ) : null;
    if ( ! $post ) {
        return '';
    }
    $parts = array( '<a href="' . esc_url( home_url( '/' ) ) . '">Home</a>' );
    if ( $post->post_parent ) {
        $parent = get_post( $post->post_parent );
        if ( $parent ) {
            $parts[] = '<a href="' . esc_url( trailingslashit( get_permalink( $parent ) ) ) . '">' . esc_html( get_the_title( $parent ) ) . '</a>';
        }
    }
    $parts[] = '<span aria-current="page">' . esc_html( get_the_title( $post ) ) . '</span>';
    return '<nav class="kx-breadcrumb" aria-label="Breadcrumb">' . implode( ' / ', $parts ) . '</nav>';
} );

add_shortcode( 'kalinga_home_showcase', function () {
    // WP-ISS-07: Lightweight optimized WebP (<13 KB), explicit 800x450 dims, fetchpriority="high", zero lazy-load on LCP!
    // WP-ISS-04: Explicit contextual link to Cuttack alongside Khordha & Bhubaneswar.
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $opt_hero    = esc_url( $upload_base . 'kalinga-demo/hero-hvac-optimized.webp' );
    return '<section class="kalinga-hero">'
        . '<div>'
        . '<h1>Kalinga Climate &amp; Cooling Care — Local HVAC &amp; AC Service</h1>'
        . '<p>Kalinga Climate &amp; Cooling Care (fictional demonstration business) provides split and inverter AC servicing, commercial HVAC annual maintenance contracts, VRF ductable installation, and cold-room preventive maintenance across Bhubaneswar, Khordha, and Cuttack, Odisha.</p>'
        . '<p>Synthetic local service contact: <strong>+91 00000 00001</strong> | <strong>service@kalinga-cooling.invalid</strong> (Localhost Simulation Only).</p>'
        . '<p><a class="kalinga-btn" href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Request Inspection</a> '
        . '<a class="kx-btn-secondary" href="' . esc_url( kalinga_url_by_slug( 'services' ) ) . '">Explore Cooling Services</a></p>'
        . '</div>'
        . '<div><img src="' . $opt_hero . '" width="800" height="450" fetchpriority="high" decoding="async" alt="Split AC indoor evaporator unit and outdoor condenser maintenance schematic for Odisha climate conditions"></div>'
        . '</section>'
        . '<h2>Core HVAC &amp; Cooling Services</h2>'
        . '<div class="kalinga-card-grid">'
        . '<article class="kalinga-card"><h3><a href="' . esc_url( kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ) . '">Split &amp; Inverter AC Repair</a></h3><p>Wet-jet evaporator cleaning, condensate drain clearing, and dry-nitrogen leak testing for home and apartment units.</p></article>'
        . '<article class="kalinga-card"><h3><a href="' . esc_url( kalinga_url_by_slug( 'services/commercial-hvac-amc' ) ) . '">Commercial HVAC &amp; AMC</a></h3><p>Quarterly preventive checklists, server-room standby checks, and coil descaling for offices and diagnostic centers.</p></article>'
        . '<article class="kalinga-card"><h3><a href="' . esc_url( kalinga_url_by_slug( 'services/vrf-ductable-installation' ) ) . '">VRF &amp; Ductable Systems</a></h3><p>Heat-load calculation, nitrogen-purged copper header brazing, and airflow static-pressure balancing.</p></article>'
        . '<article class="kalinga-card"><h3><a href="' . esc_url( kalinga_url_by_slug( 'services/cold-storage-maintenance' ) ) . '">Cold Storage &amp; Chillers</a></h3><p>Walk-in cooler condenser cleaning, defrost timer verification, and magnetic door seal inspections.</p></article>'
        . '</div>'
        . '<h2>Service Coverage Across Coastal Odisha</h2>'
        . '<p>Compare regional inspection scopes on our dedicated area guides for '
        . '<a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">Khordha</a>, '
        . '<a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">Bhubaneswar</a>, and '
        . '<a href="' . esc_url( kalinga_url_by_slug( 'service-areas/cuttack' ) ) . '">Cuttack</a>, '
        . 'or review our seasonal <a href="' . esc_url( kalinga_url_by_slug( 'guides/monsoon-ac-maintenance-checklist' ) ) . '">Monsoon AC Maintenance Checklist</a>.</p>';
} );

add_shortcode( 'kalinga_services_hub', function () {
    // WP-ISS-08 fixed: Proper <h2> grouping before card <h3> headings.
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $diag        = esc_url( $upload_base . 'kalinga-demo/kalinga-diagram-services.svg' );
    $cards = array(
        array( 'Split & Inverter AC Repair & Servicing', 'services/split-ac-repair-servicing', 'Preventive wet-jet coil wash, drain flushing, thermistor inspection, and nitrogen pressure leak checks.' ),
        array( 'Commercial HVAC & Office AMC', 'services/commercial-hvac-amc', 'Planned quarterly, bi-monthly, and monthly maintenance contracts for offices, clinics, and commercial floors.' ),
        array( 'VRF & Ductable Cooling Installation', 'services/vrf-ductable-installation', 'Room heat-load calculations, purged copper pipework, insulated GI ducting, and triple-vacuum startup.' ),
        array( 'Cold Storage & Chiller Maintenance', 'services/cold-storage-maintenance', 'Evaporator defrost calibration, door heater checks, gasket seals, and condenser descaling.' ),
    );
    $out = '<p>Every inspection workflow at Kalinga Climate &amp; Cooling Care documents temperature delta, coil cleanliness, electrical current draw, and drain flow cleanly before and after servicing.</p>'
        . '<img class="kx-diagram" src="' . $diag . '" width="680" height="250" alt="Three-step HVAC diagnostic flow: Coil and Airflow Audit, Refrigerant and Amps Check, Written Maintenance Log">'
        . '<h2>Residential &amp; Commercial Service Categories</h2>'
        . '<div class="kalinga-card-grid">';
    foreach ( $cards as $c ) {
        $out .= '<article class="kalinga-card"><h3>' . esc_html( $c[0] ) . '</h3><p>' . esc_html( $c[2] ) . '</p><p><a href="' . esc_url( kalinga_url_by_slug( $c[1] ) ) . '">Inspect ' . esc_html( $c[0] ) . '</a></p></article>';
    }
    $out .= '</div>'
        . '<h2>Frequently Asked Questions</h2>'
        . '<details class="kx-details"><summary>Which towns are covered under residential and AMC visits?</summary><p>Simulated local routes cover Khordha, Bhubaneswar, and Cuttack with dedicated regional guides on our <a href="' . esc_url( kalinga_url_by_slug( 'service-areas' ) ) . '">Service Areas</a> hub.</p></details>';
    return $out;
} );

add_shortcode( 'kalinga_commercial_amc', function () {
    // WP-ISS-05 & WP-ISS-08 fixed: Complete answer-first commercial HVAC AMC copy, table (inside responsive scroll wrapper), and native <details> Q&A rendered directly in server PHP HTML!
    return '<p>Commercial HVAC Annual Maintenance Contracts (AMC) give offices, diagnostic laboratories, retail showrooms, and coaching campuses across Bhubaneswar, Cuttack, and Khordha predictable preventive servicing intervals, coil descaling, electrical thermal inspections, and documented breakdown logbooks.</p>'
        . '<h2>AMC Inspection Cadence &amp; Scope Comparison</h2>'
        . '<div class="kalinga-table-wrap" tabindex="0" role="region" aria-label="Commercial HVAC AMC Comparison Table"><table class="kalinga-table"><thead><tr>'
        . '<th>AMC Tier (Simulated)</th><th>Scheduled Visits</th><th>Equipment Covered</th><th>Key Inspection Deliverables</th><th>Primary Facilities</th>'
        . '</tr></thead><tbody>'
        . '<tr><td>Office Standard AMC</td><td>Quarterly (4 visits/year)</td><td>Split, Inverter &amp; Ceiling Cassette ACs</td><td>Foam coil wash, condensate vacuum flush, thermistor &amp; drain pan hygiene log</td><td>Offices &amp; tuition centers in Bhubaneswar &amp; Khordha</td></tr>'
        . '<tr><td>Commercial VRF + Server Room</td><td>Bi-Monthly (6 visits/year)</td><td>VRF Outdoor Units, Ductable ACs, Standby Splits</td><td>Compressor ampere balance, motorized damper test, airflow delta report</td><td>Clinics, IT floors &amp; Cuttack showrooms</td></tr>'
        . '<tr><td>Cold-Chain Preventive AMC</td><td>Monthly (12 visits/year)</td><td>Walk-In Chillers, Condensing Units &amp; Evaporators</td><td>Defrost termination check, condenser descaling, magnetic gasket thermal audit</td><td>Depot cold rooms along Khordha &amp; Cuttack corridors</td></tr>'
        . '</tbody></table></div>'
        . '<h2>Why Scheduled Commercial Maintenance Cuts Mid-Summer Failures</h2>'
        . '<p>Continuous dust buildup across condenser aluminum fins during Odisha dry summer months raises compressor discharge pressure and forces thermal overload trips right during peak afternoon cooling demand. Documented quarterly servicing maintains rated heat exchange efficiency and catches loose electrical terminal lugs early.</p>'
        . '<h2>Commercial HVAC AMC Questions &amp; Answers</h2>'
        . '<details class="kx-details"><summary>Do commercial AMC plans cover both cassette and ductable AC systems?</summary><p>Yes. Commercial contracts group split ACs, 4-way cassette indoor units, ceiling-concealed ductables, and VRF outdoor heat-exchanger modules under one inventory register.</p></details>'
        . '<details class="kx-details"><summary>Can multi-floor showrooms in Cuttack and offices in Bhubaneswar combine sites?</summary><p>Yes. Visit schedules can be coordinated across facilities in <a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">Bhubaneswar</a>, <a href="' . esc_url( kalinga_url_by_slug( 'service-areas/cuttack' ) ) . '">Cuttack</a>, and <a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">Khordha</a>.</p></details>'
        . '<p>Compare related installation workflows on <a href="' . esc_url( kalinga_url_by_slug( 'services/vrf-ductable-installation' ) ) . '">VRF &amp; Ductable Cooling Installation</a> or <a href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Request an AMC Site Assessment</a>.</p>';
} );

add_shortcode( 'kalinga_areas_hub', function () {
    // WP-ISS-04 fixed: Explicitly links Khordha, Bhubaneswar, AND Cuttack!
    return '<p>Each service region around Odisha presents distinct dust, voltage stability, building layout, and coastal humidity challenges. Explore localized inspection checklists across all three operational zones:</p>'
        . '<div class="kalinga-card-grid">'
        . '<article class="kalinga-card"><h2><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">AC &amp; Cooling Service in Khordha</a></h2><p>Residential split AC maintenance, voltage-protection checks, and Khordha highway cold-room servicing.</p></article>'
        . '<article class="kalinga-card"><h2><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">AC &amp; Cooling Service in Bhubaneswar</a></h2><p>Apartment split AC wet washing, clinic ductables, and commercial VRF AMC schedules.</p></article>'
        . '<article class="kalinga-card"><h2><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/cuttack' ) ) . '">AC &amp; Cooling Service in Cuttack</a></h2><p>Showroom cassette ACs, dense neighborhood drainage hygiene, and wholesale cold-storage care.</p></article>'
        . '</div>';
} );

add_shortcode( 'kalinga_monsoon_guide', function () {
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $diag        = esc_url( $upload_base . 'kalinga-demo/kalinga-diagram-monsoon.svg' );
    return '<p>Coastal Odisha monsoon humidity places heavy latent moisture load on residential and commercial air conditioners. Using this 7-step seasonal maintenance checklist helps prevent indoor water leakage, musty coil odor, and outdoor electronics damage.</p>'
        . '<img class="kx-diagram" src="' . $diag . '" width="680" height="250" alt="Three-part monsoon AC care workflow: Drain Line Flush, Outdoor Coil Clearance, Stabilizer and Earthing Check">'
        . '<h2>7-Step Monsoon AC Maintenance Checklist</h2>'
        . '<ol>'
        . '<li>Flush the indoor PVC condensate drain line and tray before heavy monsoon rains start.</li>'
        . '<li>Inspect outdoor condenser mounting brackets and galvanized anchors for early rust.</li>'
        . '<li>Wash indoor return-air mesh filters every 14 days during continuous high-humidity weeks.</li>'
        . '<li>Operate units in Dry Mode at 24-26 C on damp rainy evenings to balance dehumidification.</li>'
        . '<li>Test voltage stabilizer time-delay protection (3-minute compressor restart guard).</li>'
        . '<li>Keep direct roof water runoff clear of the outdoor inverter PCB housing and isolator switch.</li>'
        . '<li>Book a wet-jet indoor coil wash if airflow velocity drops or damp odor persists.</li>'
        . '</ol>'
        . '<h2>Quick Monsoon AC Questions</h2>'
        . '<details class="kx-details"><summary>Why does an AC start dripping water indoors during monsoon humidity?</summary><p>Higher atmospheric humidity condenses rapidly on the indoor coil; dust plus microbial biofilm inside the condensate trap blocks gravity drainage, backing water up over the front blower casing.</p></details>'
        . '<p>Next steps: Review <a href="' . esc_url( kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ) . '">Split &amp; Inverter AC Repair</a> or <a href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Schedule Pre-Monsoon Servicing</a>.</p>';
} );

add_shortcode( 'kalinga_contact_form', function () {
    // WP-ISS-08 fixed: Proper <label for=...> + aria-describedby error IDs + high contrast.
    // WP-ISS-10 fixed: Streamlined to 4 essential required fields (+ optional Phone & Service Area).
    return '<div class="kalinga-form-box">'
        . '<p><strong>Controlled Local Simulation:</strong> Required fields marked <strong>*</strong> (`4` essential fields; phone and service area optional). Submissions save strictly locally in the demo SQLite database with zero external emails sent.</p>'
        . '<form id="kalinga-contact-form" novalidate>'
        . '<div class="kalinga-form-row"><label for="kx-full-name">Full Name *</label><input type="text" id="kx-full-name" name="full_name" required aria-describedby="kx-full-name-err"><span id="kx-full-name-err" class="kx-err" role="alert"></span></div>'
        . '<div class="kalinga-form-row"><label for="kx-email">Email Address *</label><input type="email" id="kx-email" name="email" required placeholder="visitor@example.invalid" aria-describedby="kx-email-err"><span id="kx-email-err" class="kx-err" role="alert"></span></div>'
        . '<div class="kalinga-form-row"><label for="kx-phone">Phone Number (Optional)</label><input type="tel" id="kx-phone" name="phone" placeholder="+91 00000 00001"></div>'
        . '<div class="kalinga-form-row"><label for="kx-area">Service Area (Optional)</label><select id="kx-area" name="area"><option value="">Prefer not to specify</option><option value="bhubaneswar">Bhubaneswar</option><option value="khordha">Khordha</option><option value="cuttack">Cuttack</option></select></div>'
        . '<div class="kalinga-form-row"><label for="kx-service">Service Needed *</label><select id="kx-service" name="service" required aria-describedby="kx-service-err"><option value="">Select a cooling service</option><option value="split-ac">Split &amp; Inverter AC Servicing</option><option value="amc">Commercial HVAC &amp; Office AMC</option><option value="vrf">VRF / Ductable Installation</option><option value="cold-room">Cold Storage &amp; Chiller Care</option></select><span id="kx-service-err" class="kx-err" role="alert"></span></div>'
        . '<div class="kalinga-form-row"><label for="kx-message">Inspection or Issue Summary *</label><textarea id="kx-message" name="message" rows="3" required aria-describedby="kx-message-err"></textarea><span id="kx-message-err" class="kx-err" role="alert"></span></div>'
        . '<button type="submit" id="kalinga-submit-btn" class="kalinga-btn">Request Inspection (Local Simulation)</button>'
        . '<p id="kalinga-form-status" aria-live="polite" style="margin-top:12px;font-weight:700;"></p>'
        . '</form></div>'
        . '<p>Read our <a href="' . esc_url( kalinga_url_by_slug( 'privacy-policy' ) ) . '">Privacy &amp; Enquiry Notice</a> or revisit <a href="' . esc_url( kalinga_url_by_slug( 'services' ) ) . '">HVAC Services</a>.</p>';
} );

/**
 * Local controlled REST API endpoints with server-side idempotency dedupe.
 */
add_action( 'rest_api_init', function () {
    register_rest_route( 'kalinga/v1', '/enquiry', array(
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => function ( WP_REST_Request $req ) {
            if ( $req->get_header( 'x-demo-simulate-error' ) === '502' ) {
                return new WP_REST_Response( array( 'ok' => false, 'error' => 'Simulated upstream gateway failure' ), 502 );
            }
            $body   = $req->get_json_params() ?: array();
            $name   = sanitize_text_field( $body['full_name'] ?? '' );
            $email  = sanitize_email( $body['email'] ?? '' );
            $svc    = sanitize_text_field( $body['service'] ?? '' );
            $msg    = sanitize_text_field( $body['message'] ?? '' );
            $sub_id = sanitize_text_field( $body['client_submission_id'] ?? '' );

            if ( $name === '' || ! is_email( $email ) || $svc === '' || strlen( $msg ) < 8 ) {
                return new WP_REST_Response( array( 'ok' => false, 'error' => 'Missing required booking fields.' ), 400 );
            }

            $log = get_option( 'kalinga_demo_submissions', array() );
            if ( ! is_array( $log ) ) {
                $log = array();
            }
            // Server-side duplicate suppression for client_submission_id
            if ( $sub_id !== '' ) {
                foreach ( $log as $existing ) {
                    if ( ( $existing['client_submission_id'] ?? '' ) === $sub_id ) {
                        return new WP_REST_Response( array( 'ok' => true, 'id' => $existing['id'], 'deduplicated' => true, 'count' => count( $log ) ), 200 );
                    }
                }
            }

            $id    = 'SIM-' . gmdate( 'YmdHis' ) . '-' . wp_rand( 100, 999 );
            $log[] = array(
                'id'                   => $id,
                'client_submission_id' => $sub_id,
                'ts'                   => gmdate( 'c' ),
                'mode'                 => 'remediated',
                'service'              => $svc,
                'area'                 => sanitize_text_field( $body['area'] ?? '' ),
            );
            update_option( 'kalinga_demo_submissions', array_slice( $log, -50 ), false );
            return new WP_REST_Response( array( 'ok' => true, 'id' => $id, 'deduplicated' => false, 'count' => count( $log ) ), 200 );
        },
    ) );

    register_rest_route( 'kalinga/v1', '/mock-collect', array(
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => function ( WP_REST_Request $req ) {
            $body = $req->get_json_params() ?: array();
            $log  = get_option( 'kalinga_demo_analytics_log', array() );
            if ( ! is_array( $log ) ) {
                $log = array();
            }
            $log[] = array(
                'ts'              => gmdate( 'c' ),
                'event'           => sanitize_text_field( $body['event'] ?? 'unknown' ),
                'mode'            => sanitize_text_field( $body['mode'] ?? 'remediated' ),
                'dl'              => esc_url_raw( (string) ( $body['dl'] ?? '' ) ),
                'consent_checked' => ! empty( $body['consent_checked'] ),
            );
            update_option( 'kalinga_demo_analytics_log', array_slice( $log, -50 ), false );
            return new WP_REST_Response( array( 'ok' => true, 'logged' => count( $log ) ), 200 );
        },
    ) );
} );
