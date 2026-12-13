<?php
/**
 * Plugin Name: Kalinga Demo Core (Baseline v0.9.0)
 * Description: Fictional localhost HVAC demo components + seeded baseline defects (WP-ISS-01..10) for DEMO-01 Baseline v1 capture.
 * Version: 0.9.0-baseline
 * Author: Quadvexa Demo Simulation
 * License: GPL-2.0-or-later
 */

defined( 'ABSPATH' ) || exit;

/**
 * Resolve page URL cleanly by slug even under plain permalinks.
 */
function kalinga_url_by_slug( $slug ) {
    if ( $slug === '' || $slug === 'home' ) {
        return home_url( '/' );
    }
    $page = get_page_by_path( $slug );
    if ( ! $page ) {
        // Fallback match by post_name across hierarchy
        $q = get_posts( array(
            'name'        => basename( $slug ),
            'post_type'   => 'page',
            'post_status' => 'publish',
            'numberposts' => 1,
        ) );
        $page = ! empty( $q ) ? $q[0] : null;
    }
    if ( $page ) {
        return get_permalink( $page->ID );
    }
    return home_url( '/' . trim( $slug, '/' ) . '/' );
}

/**
 * Custom URL mapping for guide page without creating a 15th /guides/ page.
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
 * WP-ISS-03: Soft-404 catch-all redirecting unknown routes (EXCEPT /ac-repair-old/ so WP-ISS-01 misses 301 as 404).
 */
add_action( 'template_redirect', function () {
    if ( is_404() ) {
        $req_uri = isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '';
        $path = trim( (string) wp_parse_url( $req_uri, PHP_URL_PATH ), '/' );
        if ( $path === 'ac-repair-old' ) {
            return; // Keep genuine 404 for missing legacy redirect WP-ISS-01
        }
        wp_redirect( home_url( '/' ), 302 );
        exit;
    }
}, 5 );

/**
 * WP-ISS-09: Inadvertently block AI search bots in virtual robots.txt in Baseline v1.
 */
add_filter( 'the_seo_framework_robots_txt_sections', function ( $sections ) {
    $sections['baseline_ai_search_block'] = array(
        'user-agent' => array( 'OAI-SearchBot', 'Claude-SearchBot' ),
        'disallow'   => array( '/' ),
        'priority'   => 40,
    );
    return $sections;
}, 20 );

add_filter( 'robots_txt', function ( $output ) {
    if ( strpos( $output, 'OAI-SearchBot' ) === false ) {
        $output .= "\nUser-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: Claude-SearchBot\nDisallow: /\n";
    }
    return $output;
}, 99 );

/**
 * Shortcodes for Baseline v1 pages.
 */
add_shortcode( 'kalinga_baseline_header', function () {
    // Deliberately reproduces WP-ISS-08 nested <ul> > <ul> list bug AND omits Cuttack (WP-ISS-04).
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $logo = esc_url( $upload_base . 'kalinga-demo/kalinga-logo.svg' );
    $nav_items = array(
        array( 'Home', kalinga_url_by_slug( 'home' ) ),
        array( 'Services', kalinga_url_by_slug( 'services' ) ),
        array( 'Service Areas', kalinga_url_by_slug( 'service-areas' ) ),
        array( 'Monsoon Guide', kalinga_url_by_slug( 'monsoon-ac-maintenance-checklist' ) ),
        array( 'About', kalinga_url_by_slug( 'about' ) ),
        array( 'Contact', kalinga_url_by_slug( 'contact' ) ),
    );
    $li_html = '';
    foreach ( $nav_items as $item ) {
        $li_html .= '<li><a href="' . esc_url( $item[1] ) . '">' . esc_html( $item[0] ) . '</a></li>';
    }
    return '<div class="kalinga-demo-banner">DEMONSTRATION ONLY — LOCALHOST TEST SITE | Kalinga Climate &amp; Cooling Care (Fictional Demo)</div>'
        . '<header style="background:#ffffff;border-bottom:1px solid #cbd5e1;padding:12px 16px;">'
        . '<div class="kalinga-wrap" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">'
        . '<a href="' . esc_url( home_url( '/' ) ) . '"><img src="' . $logo . '" alt="Kalinga Climate &amp; Cooling Care"></a>'
        . '<nav aria-label="Primary"><ul style="display:flex;gap:16px;list-style:none;margin:0;padding:0;"><ul style="display:flex;gap:16px;list-style:none;margin:0;padding:0;">' . $li_html . '</ul></ul></nav>'
        . '</div></header>';
} );

add_shortcode( 'kalinga_baseline_footer', function () {
    // WP-ISS-04: Cuttack intentionally omitted; WP-ISS-08: low-contrast footer links (#94a3b8 on #ffffff).
    $links = array(
        array( 'About', kalinga_url_by_slug( 'about' ) ),
        array( 'Services', kalinga_url_by_slug( 'services' ) ),
        array( 'Split AC Repair', kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ),
        array( 'Commercial AMC', kalinga_url_by_slug( 'services/commercial-hvac-amc' ) ),
        array( 'Khordha', kalinga_url_by_slug( 'service-areas/khordha' ) ),
        array( 'Bhubaneswar', kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ),
        array( 'Contact', kalinga_url_by_slug( 'contact' ) ),
        array( 'Privacy Policy', kalinga_url_by_slug( 'privacy-policy' ) ),
    );
    $html_links = array();
    foreach ( $links as $l ) {
        $html_links[] = '<a href="' . esc_url( $l[1] ) . '">' . esc_html( $l[0] ) . '</a>';
    }
    return '<footer class="kalinga-baseline-footer"><div class="kalinga-wrap">'
        . '<p><strong>Kalinga Climate &amp; Cooling Care</strong> — Fictional Local HVAC Service Demo (Khordha, Bhubaneswar &amp; Cuttack, Odisha)</p>'
        . '<p>Phone: +91 00000 00001 | Email: service@kalinga-cooling.invalid</p>'
        . '<p>' . implode( ' | ', $html_links ) . '</p>'
        . '</div></footer>';
} );

add_shortcode( 'kalinga_home_showcase', function () {
    // WP-ISS-07: Uses > 1 MB un-optimized PNG without width/height + lazy loading on LCP hero.
    // WP-ISS-04: Omits Cuttack from homepage links.
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $heavy_hero  = esc_url( $upload_base . 'kalinga-demo/hero-hvac-baseline-heavy.png' );
    return '<div class="kalinga-hero">'
        . '<h1>Kalinga Climate &amp; Cooling Care — AC Repair &amp; HVAC Services (Demo)</h1>'
        . '<p>Fictional localhost demonstration website for residential split AC repair, VRF ductable installation, commercial office AMC contracts, and cold-room servicing across Bhubaneswar, Khordha, and Cuttack.</p>'
        . '<p><a class="kalinga-btn" href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Book Inspection (Local Simulation)</a></p>'
        . '<img src="' . $heavy_hero . '" loading="lazy" alt="Cooling system illustration">'
        . '</div>'
        . '<h2>Core HVAC Services</h2>'
        . '<div class="kalinga-card-grid">'
        . '<div class="kalinga-card"><h3>Split &amp; Inverter AC Repair</h3><p>Coil jet wash, drain clearing, and pressure leak testing.</p><a href="' . esc_url( kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ) . '">Explore Split AC Care</a></div>'
        . '<div class="kalinga-card"><h3>Commercial HVAC &amp; AMC</h3><p>Quarterly servicing plans for clinics, offices, and institutions.</p><a href="' . esc_url( kalinga_url_by_slug( 'services/commercial-hvac-amc' ) ) . '">Explore Commercial AMC</a></div>'
        . '<div class="kalinga-card"><h3>VRF &amp; Ductable Systems</h3><p>Heat-load sizing, copper brazing, and commissioning checks.</p><a href="' . esc_url( kalinga_url_by_slug( 'services/vrf-ductable-installation' ) ) . '">Explore VRF Installation</a></div>'
        . '<div class="kalinga-card"><h3>Cold Storage &amp; Chillers</h3><p>Walk-in cooler coil descaling, defrost, and seal inspections.</p><a href="' . esc_url( kalinga_url_by_slug( 'services/cold-storage-maintenance' ) ) . '">Explore Cold Storage</a></div>'
        . '</div>'
        . '<h2>Regional Service Pages</h2>'
        . '<p>Browse our service area guides: <a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">Khordha</a> | '
        . '<a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">Bhubaneswar</a> | '
        . '<a href="' . esc_url( kalinga_url_by_slug( 'monsoon-ac-maintenance-checklist' ) ) . '">Monsoon AC Checklist</a></p>';
} );

add_shortcode( 'kalinga_services_hub', function () {
    // WP-ISS-08: Intentionally jumps directly from page H1 to H3 (heading-order skip!).
    $cards = array(
        array( 'Split & Inverter AC Repair & Servicing', 'services/split-ac-repair-servicing', 'Indoor coil wash, drain flush, and pressure-tested refrigerant inspection.' ),
        array( 'Commercial HVAC & Office AMC', 'services/commercial-hvac-amc', 'Planned quarterly maintenance contracts for offices and retail showrooms.' ),
        array( 'VRF & Ductable Cooling Installation', 'services/vrf-ductable-installation', 'Multi-zone HVAC pipework, commissioning, and airflow balancing.' ),
        array( 'Cold Storage & Chiller Maintenance', 'services/cold-storage-maintenance', 'Evaporator defrost calibration, gaskets, and condenser care.' ),
    );
    $out = '<p>Inspect our four simulated local cooling services across Khordha, Bhubaneswar, and Cuttack.</p><div class="kalinga-card-grid">';
    foreach ( $cards as $c ) {
        $out .= '<div class="kalinga-card"><h3>' . esc_html( $c[0] ) . '</h3><p>' . esc_html( $c[2] ) . '</p><a href="' . esc_url( kalinga_url_by_slug( $c[1] ) ) . '">View Service Scope</a></div>';
    }
    $out .= '</div>';
    return $out;
} );

add_shortcode( 'kalinga_commercial_amc', function () {
    // WP-ISS-05: Keeps raw HTML < 500 chars and defers real detail/table to client-side JS!
    return '<p>Commercial HVAC AMC plans for Odisha offices.</p>'
        . '<div id="amc-js-only-content"><noscript>Enable JavaScript to load Commercial HVAC AMC coverage details and table.</noscript></div>';
} );

add_shortcode( 'kalinga_areas_hub', function () {
    // WP-ISS-04: Intentionally omits Cuttack service area page from regional hub!
    return '<p>Explore localized cooling support schedules tailored to key Odisha service hubs:</p>'
        . '<div class="kalinga-card-grid">'
        . '<div class="kalinga-card"><h2>AC &amp; Cooling Service in Khordha</h2><p>Residential split ACs and Khordha highway cold-room support.</p><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/khordha' ) ) . '">Khordha Details</a></div>'
        . '<div class="kalinga-card"><h2>AC &amp; Cooling Service in Bhubaneswar</h2><p>Apartment split units and commercial VRF AMC schedules.</p><a href="' . esc_url( kalinga_url_by_slug( 'service-areas/bhubaneswar' ) ) . '">Bhubaneswar Details</a></div>'
        . '</div>';
} );

add_shortcode( 'kalinga_monsoon_guide', function () {
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $diag = esc_url( $upload_base . 'kalinga-demo/kalinga-diagram-monsoon.svg' );
    return '<p>Monsoon humidity in coastal Odisha requires proactive condensate drain hygiene, earthing verification, and dry-mode airflow settings.</p>'
        . '<img src="' . $diag . '" width="680" height="250" alt="Odisha monsoon AC maintenance checklist diagram">'
        . '<h2>7-Step Seasonal Checklist</h2>'
        . '<ol>'
        . '<li>Inspect and flush the indoor PVC condensate drain line before heavy rains.</li>'
        . '<li>Verify outdoor condenser bracket bolts and galvanized wall anchors against rust.</li>'
        . '<li>Clean wire-mesh return-air filters every 14 days during high-humidity months.</li>'
        . '<li>Use Dry Mode (24-26 C) rather than minimum compressor temperature on humid rainy evenings.</li>'
        . '<li>Verify stabilizer cut-off delay (3-minute restart timer) during grid fluctuations.</li>'
        . '<li>Ensure rainwater awning drip path clears the outdoor PCB fan housing.</li>'
        . '<li>Log unusual blower vibration or musty coil odor for wet-jet sanitization.</li>'
        . '</ol>'
        . '<p>Need assistance? See <a href="' . esc_url( kalinga_url_by_slug( 'services/split-ac-repair-servicing' ) ) . '">Split AC Repair &amp; Servicing</a> or <a href="' . esc_url( kalinga_url_by_slug( 'contact' ) ) . '">Request Inspection</a>.</p>';
} );

add_shortcode( 'kalinga_contact_form', function () {
    // WP-ISS-08: Omits <label for=...> attributes!
    // WP-ISS-10: Forces 7 required fields and leaves submit button unlocked against double-clicks.
    return '<div class="kalinga-form-box"><form id="kalinga-baseline-form" novalidate>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Full Name *</span><input type="text" name="full_name" placeholder="Full Name"></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Email Address *</span><input type="email" name="email" placeholder="name@example.invalid"></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Phone Number *</span><input type="text" name="phone" placeholder="+91 00000 00001"></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Company / Property Name *</span><input type="text" name="company" placeholder="Property or Office"></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">City *</span><input type="text" name="city" placeholder="Bhubaneswar / Khordha / Cuttack"></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Service Needed *</span><select name="service"><option value="">Select</option><option value="split-ac">Split AC Servicing</option><option value="amc">Commercial AMC</option><option value="vrf">VRF Installation</option><option value="cold-room">Cold Storage Care</option></select></div>'
        . '<div class="kalinga-form-row"><span class="kalinga-field-lbl">Estimated Maintenance Budget *</span><input type="text" name="budget" placeholder="Budget band"></div>'
        . '<button type="submit" id="kalinga-submit-btn" class="kalinga-btn">Submit Enquiry (Simulated)</button>'
        . '<p id="kalinga-form-status" style="margin-top:12px;font-weight:600;"></p>'
        . '</form></div>';
} );

/**
 * Local controlled REST API endpoints (zero external requests, zero real mail).
 */
add_action( 'rest_api_init', function () {
    register_rest_route( 'kalinga/v1', '/enquiry', array(
        'methods'             => 'POST',
        'permission_callback' => '__return_true',
        'callback'            => function ( WP_REST_Request $req ) {
            if ( $req->get_header( 'x-demo-simulate-error' ) === '502' ) {
                return new WP_REST_Response( array( 'ok' => false, 'error' => 'Simulated upstream gateway failure' ), 502 );
            }
            $body = $req->get_json_params() ?: array();
            $log  = get_option( 'kalinga_demo_submissions', array() );
            if ( ! is_array( $log ) ) {
                $log = array();
            }
            $id    = 'SIM-' . gmdate( 'YmdHis' ) . '-' . wp_rand( 100, 999 );
            $log[] = array(
                'id'        => $id,
                'ts'        => gmdate( 'c' ),
                'mode'      => 'baseline',
                'service'   => sanitize_text_field( $body['service'] ?? '' ),
                'has_email' => ! empty( $body['email'] ),
            );
            update_option( 'kalinga_demo_submissions', array_slice( $log, -50 ), false );
            return new WP_REST_Response( array( 'ok' => true, 'id' => $id, 'count' => count( $log ) ), 200 );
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
                'ts'    => gmdate( 'c' ),
                'event' => sanitize_text_field( $body['event'] ?? 'unknown' ),
                'mode'  => sanitize_text_field( $body['mode'] ?? 'baseline' ),
                'dl'    => esc_url_raw( (string) ( $body['dl'] ?? '' ) ),
            );
            update_option( 'kalinga_demo_analytics_log', array_slice( $log, -50 ), false );
            return new WP_REST_Response( array( 'ok' => true, 'logged' => count( $log ) ), 200 );
        },
    ) );
} );
