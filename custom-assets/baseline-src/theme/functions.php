<?php
/**
 * Kalinga Cooling Child Theme (Baseline v0.9.0) — intentionally preserves baseline defects WP-ISS-05..10.
 */

defined( 'ABSPATH' ) || exit;

add_action( 'wp_enqueue_scripts', function () {
    wp_enqueue_style(
        'kalinga-baseline-css',
        get_stylesheet_directory_uri() . '/assets/css/baseline.css',
        array( 'twentytwentyfive-style' ),
        '0.9.0'
    );
    wp_enqueue_script(
        'kalinga-baseline-telemetry',
        get_stylesheet_directory_uri() . '/assets/js/baseline-telemetry.js',
        array(),
        '0.9.0',
        false // Deliberately render-blocking in head (WP-ISS-07)
    );
    wp_localize_script( 'kalinga-baseline-telemetry', 'kalingaDemoConfig', array(
        'mode'           => 'baseline',
        'restEnquiryUrl' => esc_url_raw( rest_url( 'kalinga/v1/enquiry' ) ),
        'restCollectUrl' => esc_url_raw( rest_url( 'kalinga/v1/mock-collect' ) ),
        'homeUrl'        => home_url( '/' ),
    ) );
} );

/**
 * WP-ISS-06: Inject conflicting malformed JSON-LD alongside drifted NAP phone (+91 00000 99999 vs visible +91 00000 00001).
 */
add_action( 'wp_head', function () {
    echo '<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Kalinga Climate & Cooling Care","telephone":"+91 00000 99999" "brokenField":true}</script>' . "\n";
}, 5 );
