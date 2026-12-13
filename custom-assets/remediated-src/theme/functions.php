<?php
/**
 * Kalinga Cooling Child Theme (Remediated v1.0.0)
 * WordPress-native accessible layout, unified @graph JSON-LD, local assets, zero pre-consent telemetry.
 */

defined( 'ABSPATH' ) || exit;

/**
 * Remove unneeded WordPress emoji/external requests so localhost demo keeps 0 external requests.
 */
add_action( 'init', function () {
    remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
    remove_action( 'admin_print_scripts', 'print_emoji_detection_script' );
    remove_action( 'wp_print_styles', 'print_emoji_styles' );
    remove_action( 'admin_print_styles', 'print_emoji_styles' );
    remove_filter( 'the_content_feed', 'wp_staticize_emoji' );
    remove_filter( 'comment_text_rss', 'wp_staticize_emoji' );
    remove_action( 'wp_head', 'wp_generator' );
    remove_action( 'wp_head', 'wlwmanifest_link' );
    remove_action( 'wp_head', 'rsd_link' );
    remove_action( 'wp_head', 'wp_shortlink_wp_head', 10 );
} );

add_filter( 'emoji_svg_url', '__return_false' );
add_filter( 'wp_resource_hints', function ( $urls, $relation_type ) {
    if ( 'dns-prefetch' === $relation_type || 'preconnect' === $relation_type ) {
        return array_values( array_filter( $urls, function ( $u ) {
            $href = is_array( $u ) ? ( $u['href'] ?? '' ) : (string) $u;
            return strpos( $href, 's.w.org' ) === false;
        } ) );
    }
    return $urls;
}, 10, 2 );

/**
 * Keep front-end CSS lean (< 4 KB inline critical CSS) and defer UI/consent JS cleanly.
 */
add_action( 'wp_enqueue_scripts', function () {
    wp_dequeue_style( 'twentytwentyfive-style' );
    wp_deregister_style( 'twentytwentyfive-style' );
    wp_dequeue_style( 'wp-block-library' );
    wp_dequeue_style( 'global-styles' );

    wp_enqueue_script(
        'kalinga-consent-form',
        get_stylesheet_directory_uri() . '/assets/js/kalinga-consent-form.js',
        array(),
        '1.0.0',
        array( 'in_footer' => true, 'strategy' => 'defer' )
    );
    wp_localize_script( 'kalinga-consent-form', 'kalingaDemoConfig', array(
        'mode'           => 'remediated',
        'restEnquiryUrl' => esc_url_raw( rest_url( 'kalinga/v1/enquiry' ) ),
        'restCollectUrl' => esc_url_raw( rest_url( 'kalinga/v1/mock-collect' ) ),
        'homeUrl'        => home_url( '/' ),
    ) );
}, 100 );

/**
 * Output local favicon + inline lean critical CSS + explicit meta robots on 404/archives.
 */
add_action( 'wp_head', function () {
    $upload_base = trailingslashit( wp_upload_dir()['baseurl'] );
    $fav = esc_url( $upload_base . 'kalinga-demo/kalinga-favicon-96.png' );
    echo '<link rel="icon" type="image/png" sizes="96x96" href="' . $fav . '">' . "\n";
    if ( is_404() || is_author() || is_tag() || is_category() || is_date() || is_attachment() || is_search() ) {
        echo '<meta name="robots" content="noindex, follow">' . "\n";
    }
    ?>
<style id="kalinga-critical-css">
*,*::before,*::after{box-sizing:border-box}
html{line-height:1.6;-webkit-text-size-adjust:100%}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#ffffff;color:#0f172a;font-size:17px}
a{color:#0369a1;text-decoration:underline;text-underline-offset:3px}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible{outline:3px solid #0284c7;outline-offset:2px}
.kx-skip{position:absolute;left:-9999px;top:0;background:#0b2545;color:#ffffff;padding:10px 16px;z-index:200;font-weight:700}
.kx-skip:focus{left:12px;top:12px}
.kalinga-demo-banner{background:#0b2545;color:#e0f2fe;font-size:13px;padding:8px 16px;text-align:center}
.kx-header{background:#ffffff;border-bottom:1px solid #cbd5e1;padding:12px 16px}
.kalinga-wrap{max-width:1080px;margin:0 auto;padding:0 16px}
.kx-header-inner{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px}
.kx-nav{display:flex;flex-wrap:wrap;gap:10px 18px;list-style:none;margin:0;padding:0}
.kx-nav a{color:#0b2545;font-weight:600;text-decoration:none;padding:6px 4px;display:inline-block}
.kx-nav a:hover{color:#0369a1;text-decoration:underline}
.kx-main{padding:28px 0 48px}
h1,.wp-block-post-title{font-size:clamp(1.75rem,3.2vw,2.35rem);line-height:1.2;margin:0 0 16px;color:#0b2545}
h2{font-size:clamp(1.35rem,2.4vw,1.7rem);line-height:1.3;margin:28px 0 12px;color:#0b2545}
h3{font-size:1.15rem;line-height:1.35;margin:18px 0 8px;color:#0f172a}
p,li{color:#1e293b}
.kalinga-hero{display:grid;grid-template-columns:1fr;gap:22px;align-items:center;margin-bottom:28px}
@media(min-width:840px){.kalinga-hero{grid-template-columns:1.15fr 1fr}}
.kalinga-hero img,.kx-diagram{max-width:100%;height:auto;border-radius:10px;display:block;border:1px solid #cbd5e1}
.kalinga-card-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:18px 0 24px}
.kalinga-card{background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:18px}
.kalinga-table-wrap{overflow-x:auto;max-width:100%;margin:16px 0;border:1px solid #cbd5e1;border-radius:8px}
.kalinga-table{width:100%;min-width:560px;border-collapse:collapse;background:#ffffff}
.kalinga-table th,.kalinga-table td{padding:11px 14px;border-bottom:1px solid #e2e8f0;text-align:left;color:#0f172a}
.kalinga-table th{background:#0b2545;color:#ffffff}
.kalinga-btn,.kx-btn{display:inline-block;background:#0369a1;color:#ffffff;border:none;padding:12px 20px;border-radius:6px;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer}
.kalinga-btn:hover,.kx-btn:hover{background:#075985;color:#ffffff}
.kx-btn-secondary{background:#ffffff;color:#0b2545;border:2px solid #0b2545;padding:10px 16px;border-radius:6px;font-weight:700;cursor:pointer}
.kalinga-form-box{max-width:640px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:22px;margin:16px 0}
.kalinga-form-row{margin-bottom:16px}
.kalinga-form-row label{display:block;font-weight:700;margin-bottom:6px;color:#0b2545}
.kalinga-form-row input,.kalinga-form-row select,.kalinga-form-row textarea{width:100%;padding:11px 12px;border:1px solid #475569;border-radius:6px;font-size:16px;color:#0f172a;background:#ffffff}
.kx-err{display:block;color:#991b1b;font-size:14px;margin-top:4px;font-weight:600}
.kx-details{background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px 16px;margin-bottom:10px}
.kx-details summary{font-weight:700;color:#0b2545;cursor:pointer}
.kx-footer{background:#0b2545;color:#f8fafc;padding:32px 16px;font-size:15px}
.kx-footer p,.kx-footer li{color:#f1f5f9}
.kx-footer a{color:#bae6fd;font-weight:600}
.kx-footer-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:20px}
.kx-consent-bar{position:fixed;bottom:14px;left:14px;right:14px;max-width:560px;background:#0b2545;color:#f8fafc;border:2px solid #38bdf8;border-radius:10px;padding:16px;z-index:180;box-shadow:0 8px 24px rgba(15,23,42,.28)}
.kx-consent-bar p{color:#f8fafc;margin:0 0 12px;font-size:14px}
.kx-consent-actions{display:flex;flex-wrap:wrap;gap:10px}
.kx-consent-bar[hidden]{display:none}
.kx-breadcrumb{font-size:14px;color:#334155;margin:0 0 14px}
</style>
<?php
}, 2 );

/**
 * WP-ISS-06: Output clean unified JSON-LD @graph matching visible business facts (TSF auto JSON-LD disabled cleanly).
 */
add_action( 'wp_head', function () {
    if ( is_404() || is_search() || is_author() || is_tag() || is_category() || is_attachment() ) {
        return;
    }

    $home    = trailingslashit( home_url( '/' ) );
    $post_id = get_queried_object_id();
    $cur_url = $post_id ? get_permalink( $post_id ) : $home;
    $title   = wp_get_document_title();
    $slug    = $post_id ? get_post_field( 'post_name', $post_id ) : 'home';

    $org_id     = $home . '#organization';
    $website_id = $home . '#website';

    $graph = array(
        array(
            '@type'       => 'HVACBusiness',
            '@id'         => $org_id,
            'name'        => 'Kalinga Climate & Cooling Care',
            'description' => 'Simulated local HVAC, AC repair, commercial AMC, VRF installation, and cold storage maintenance demonstration covering Bhubaneswar, Khordha, and Cuttack, Odisha.',
            'url'         => $home,
            'telephone'   => '+91 00000 00001',
            'email'       => 'service@kalinga-cooling.invalid',
            'address'     => array(
                '@type'           => 'PostalAddress',
                'addressLocality' => 'Khordha',
                'addressRegion'   => 'Odisha',
                'addressCountry'  => 'IN',
            ),
            'areaServed'  => array(
                array( '@type' => 'City', 'name' => 'Khordha' ),
                array( '@type' => 'City', 'name' => 'Bhubaneswar' ),
                array( '@type' => 'City', 'name' => 'Cuttack' ),
            ),
        ),
        array(
            '@type'     => 'WebSite',
            '@id'       => $website_id,
            'url'       => $home,
            'name'      => 'Kalinga Climate & Cooling Care',
            'publisher' => array( '@id' => $org_id ),
        ),
    );

    $page_type = 'WebPage';
    if ( $slug === 'about' ) {
        $page_type = 'AboutPage';
    } elseif ( $slug === 'services' || $slug === 'service-areas' ) {
        $page_type = 'CollectionPage';
    } elseif ( $slug === 'contact' ) {
        $page_type = 'ContactPage';
    } elseif ( $slug === 'monsoon-ac-maintenance-checklist' ) {
        $page_type = 'TechArticle';
    }

    $graph[] = array(
        '@type'      => $page_type,
        '@id'        => $cur_url . '#webpage',
        'url'        => $cur_url,
        'name'       => $title,
        'isPartOf'   => array( '@id' => $website_id ),
        'about'      => array( '@id' => $org_id ),
    );

    // BreadcrumbList matching page hierarchy
    $crumbs = array(
        array(
            '@type'    => 'ListItem',
            'position' => 1,
            'name'     => 'Home',
            'item'     => $home,
        ),
    );
    if ( $post_id && (int) get_option( 'page_on_front' ) !== (int) $post_id ) {
        $post = get_post( $post_id );
        if ( $post && $post->post_parent ) {
            $parent = get_post( $post->post_parent );
            if ( $parent ) {
                $crumbs[] = array(
                    '@type'    => 'ListItem',
                    'position' => 2,
                    'name'     => get_the_title( $parent ),
                    'item'     => get_permalink( $parent ),
                );
            }
        }
        $crumbs[] = array(
            '@type'    => 'ListItem',
            'position' => count( $crumbs ) + 1,
            'name'     => get_the_title( $post_id ),
            'item'     => $cur_url,
        );
    }

    $graph[] = array(
        '@type'           => 'BreadcrumbList',
        '@id'             => $cur_url . '#breadcrumb',
        'itemListElement' => $crumbs,
    );

    // Service schema on individual service & regional service pages
    $service_slugs = array(
        'split-ac-repair-servicing',
        'commercial-hvac-amc',
        'vrf-ductable-installation',
        'cold-storage-maintenance',
        'khordha',
        'bhubaneswar',
        'cuttack',
    );
    if ( in_array( $slug, $service_slugs, true ) ) {
        $graph[] = array(
            '@type'       => 'Service',
            '@id'         => $cur_url . '#service',
            'serviceType' => $post_id ? get_the_title( $post_id ) : $title,
            'provider'    => array( '@id' => $org_id ),
            'areaServed'  => array( 'Khordha', 'Bhubaneswar', 'Cuttack' ),
            'url'         => $cur_url,
        );
    }

    $payload = array(
        '@context' => 'https://schema.org',
        '@graph'   => $graph,
    );

    echo '<script type="application/ld+json">' . wp_json_encode( $payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . '</script>' . "\n";
}, 20 );
