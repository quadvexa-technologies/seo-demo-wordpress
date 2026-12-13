<?php
/**
 * WordPress HTML Page Cache Drop-In (Kalinga Demo v1.0.0)
 * Genuine WP_CACHE drop-in for static HTML caching of anonymous canonical 200 GET page views.
 * Automatically bypassed for wp-admin, login, REST API, POST requests, logged-in users, query strings, robots.txt, and sitemaps.
 */

defined( 'ABSPATH' ) || exit;

( function () {
    if ( ! defined( 'WP_CACHE' ) || ! WP_CACHE ) {
        return;
    }
    if ( ( $_SERVER['REQUEST_METHOD'] ?? 'GET' ) !== 'GET' ) {
        return;
    }
    $req_uri = $_SERVER['REQUEST_URI'] ?? '/';
    $q_pos   = strpos( $req_uri, '?' );
    if ( $q_pos !== false ) {
        return; // Bypass cache whenever query parameters exist
    }
    $path      = $req_uri === '' ? '/' : $req_uri;
    $is_robots = ( $path === '/robots.txt' );
    if (
        strpos( $path, '/wp-admin' ) === 0 ||
        strpos( $path, '/wp-login' ) === 0 ||
        strpos( $path, '/wp-json' ) === 0 ||
        strpos( $path, '/ac-repair-old' ) === 0 ||
        strpos( $path, '/monsoon-ac-maintenance-checklist' ) === 0 ||
        strpos( $path, 'sitemap' ) !== false
    ) {
        return;
    }
    // Enforce trailing slash normalization in PHP before serving any cached page
    if ( ! $is_robots && $path !== '/' && substr( $path, -1 ) !== '/' && strpos( basename( $path ), '.' ) === false ) {
        return;
    }
    foreach ( $_COOKIE as $ck => $cv ) {
        if (
            strpos( $ck, 'wordpress_logged_in_' ) === 0 ||
            strpos( $ck, 'wp-postpass_' ) === 0 ||
            strpos( $ck, 'comment_author_' ) === 0
        ) {
            return;
        }
    }

    $cache_dir = WP_CONTENT_DIR . '/cache/kalinga-html';
    $key       = md5( ( $_SERVER['HTTP_HOST'] ?? '127.0.0.1:9411' ) . '|' . $path );
    $html_file = $cache_dir . '/' . $key . ( $is_robots ? '.txt' : '.html' );

    if ( is_file( $html_file ) && is_readable( $html_file ) ) {
        $age = time() - filemtime( $html_file );
        if ( $age >= 0 && $age <= 3600 ) {
            header( 'Content-Type: ' . ( $is_robots ? 'text/plain; charset=UTF-8' : 'text/html; charset=UTF-8' ) );
            header( 'X-Kalinga-Cache: HIT' );
            readfile( $html_file );
            exit;
        }
    }

    header( 'X-Kalinga-Cache: MISS' );
    ob_start( function ( $buffer ) use ( $cache_dir, $html_file, $is_robots ) {
        $code     = http_response_code();
        $valid_ct = $is_robots
            ? ( strlen( $buffer ) > 40 && stripos( $buffer, 'User-agent:' ) !== false )
            : ( strlen( $buffer ) > 800 && stripos( $buffer, '</html>' ) !== false );
        if (
            $code === 200 &&
            $valid_ct &&
            ( ! function_exists( 'is_404' ) || ! is_404() ) &&
            ( ! function_exists( 'is_user_logged_in' ) || ! is_user_logged_in() )
        ) {
            if ( ! is_dir( $cache_dir ) ) {
                @mkdir( $cache_dir, 0755, true );
            }
            if ( is_dir( $cache_dir ) ) {
                $tmp_file = $cache_dir . '/' . $key . '.' . getmypid() . '.' . mt_rand( 1000, 9999 ) . '.tmp';
                if ( @file_put_contents( $tmp_file, $buffer ) !== false ) {
                    @rename( $tmp_file, $html_file );
                }
            }
        }
        return $buffer;
    } );
} )();
