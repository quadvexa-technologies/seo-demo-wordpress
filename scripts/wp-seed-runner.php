<?php
/**
 * Reproducible local WordPress seeder & state transitioner for DEMO-01 (Baseline v1 / Remediated v2).
 * Executed inside @wp-playground/cli PHP-WASM during automated build/remediation scripts.
 */

require_once '/wordpress/wp-load.php';
require_once '/wordpress/wp-admin/includes/plugin.php';
require_once '/wordpress/wp-admin/includes/image.php';
require_once '/wordpress/wp-admin/includes/file.php';
require_once '/wordpress/wp-admin/includes/media.php';

if ( ! function_exists( 'kalinga_apply_demo_state' ) ) {
    function kalinga_build_gutenberg_content( array $p, string $mode ): string {
        $blocks = array();
        if ( ! empty( $p['summary'] ) ) {
            $blocks[] = "<!-- wp:paragraph -->\n<p>" . esc_html( $p['summary'] ) . "</p>\n<!-- /wp:paragraph -->";
        }
        if ( ! empty( $p['shortcode'] ) ) {
            $blocks[] = "<!-- wp:shortcode -->\n" . $p['shortcode'] . "\n<!-- /wp:shortcode -->";
            return implode( "\n\n", $blocks );
        }
        if ( ! empty( $p['sections'] ) && is_array( $p['sections'] ) ) {
            foreach ( $p['sections'] as $sec ) {
                $blocks[] = "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">" . esc_html( $sec['heading'] ) . "</h2>\n<!-- /wp:heading -->";
                if ( ! empty( $sec['paragraphs'] ) ) {
                    foreach ( $sec['paragraphs'] as $para ) {
                        $blocks[] = "<!-- wp:paragraph -->\n<p>" . esc_html( $para ) . "</p>\n<!-- /wp:paragraph -->";
                    }
                }
                if ( ! empty( $sec['bullets'] ) ) {
                    $lis = '';
                    foreach ( $sec['bullets'] as $b ) {
                        $lis .= '<li>' . esc_html( $b ) . '</li>';
                    }
                    $blocks[] = "<!-- wp:list -->\n<ul>" . $lis . "</ul>\n<!-- /wp:list -->";
                }
            }
        }
        if ( ! empty( $p['faqs'] ) && is_array( $p['faqs'] ) ) {
            $blocks[] = "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Frequently Asked Questions</h2>\n<!-- /wp:heading -->";
            $faq_html = '';
            foreach ( $p['faqs'] as $faq ) {
                $faq_html .= '<details class="kx-details"><summary>' . esc_html( $faq['q'] ) . '</summary><p>' . esc_html( $faq['a'] ) . '</p></details>';
            }
            $blocks[] = "<!-- wp:html -->\n" . $faq_html . "\n<!-- /wp:html -->";
        }
        if ( ! empty( $p['links'] ) && is_array( $p['links'] ) ) {
            $lis = '';
            foreach ( $p['links'] as $lnk ) {
                // WP-ISS-04: Keep Cuttack completely unlinked (0 inlinks = genuine orphan) in Baseline v1
                if ( $mode === 'baseline' && strpos( $lnk['path'], 'cuttack' ) !== false ) {
                    continue;
                }
                $href = $lnk['path'];
                if ( $mode === 'baseline' && function_exists( 'kalinga_url_by_slug' ) ) {
                    $slug_key = trim( str_replace( 'guides/', '', $lnk['path'] ), '/' );
                    $href = kalinga_url_by_slug( $slug_key ?: 'home' );
                }
                $lis .= '<li><a href="' . esc_url( $href ) . '">' . esc_html( $lnk['label'] ) . '</a></li>';
            }
            if ( $lis !== '' ) {
                $blocks[] = "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Related Services &amp; Guides</h2>\n<!-- /wp:heading -->";
                $blocks[] = "<!-- wp:list -->\n<ul>" . $lis . "</ul>\n<!-- /wp:list -->";
            }
        }
        return implode( "\n\n", $blocks );
    }

    function kalinga_register_local_attachments(): array {
        $dir  = '/wordpress/wp-content/uploads/kalinga-demo';
        $base = trailingslashit( wp_upload_dir()['baseurl'] ) . 'kalinga-demo/';
        $files = array(
            'hero-hvac-baseline-heavy.png' => array( 'title' => 'HVAC Baseline Hero Illustration', 'mime' => 'image/png' ),
            'hero-hvac-optimized.webp'     => array( 'title' => 'HVAC Optimized Service Schematic', 'mime' => 'image/webp' ),
            'kalinga-logo.svg'             => array( 'title' => 'Kalinga Climate Logo', 'mime' => 'image/svg+xml' ),
            'kalinga-diagram-services.svg' => array( 'title' => 'HVAC Diagnostic Flow', 'mime' => 'image/svg+xml' ),
            'kalinga-diagram-monsoon.svg'  => array( 'title' => 'Monsoon AC Checklist Diagram', 'mime' => 'image/svg+xml' ),
            'kalinga-favicon-96.png'       => array( 'title' => 'Kalinga Site Icon', 'mime' => 'image/png' ),
            'kalinga-og-image.png'         => array( 'title' => 'Kalinga Social Card Preview', 'mime' => 'image/png' ),
        );

        $ids = get_option( 'kalinga_demo_attachment_ids', array() );
        if ( ! is_array( $ids ) ) {
            $ids = array();
        }
        foreach ( $files as $fn => $meta ) {
            $abs = $dir . '/' . $fn;
            if ( ! file_exists( $abs ) ) {
                continue;
            }
            if ( ! empty( $ids[ $fn ] ) && get_post( (int) $ids[ $fn ] ) ) {
                continue;
            }
            $att_id = wp_insert_attachment(
                array(
                    'guid'           => $base . $fn,
                    'post_mime_type' => $meta['mime'],
                    'post_title'     => $meta['title'],
                    'post_content'   => '',
                    'post_status'    => 'inherit',
                    'post_name'      => sanitize_title( pathinfo( $fn, PATHINFO_FILENAME ) ),
                ),
                $abs
            );
            if ( ! is_wp_error( $att_id ) && $att_id ) {
                update_post_meta( $att_id, '_wp_attached_file', 'kalinga-demo/' . $fn );
                $ids[ $fn ] = (int) $att_id;
            }
        }
        update_option( 'kalinga_demo_attachment_ids', $ids, false );
        return $ids;
    }

    function kalinga_apply_demo_state( string $mode, string $catalog_json_path ): array {
        global $wp_rewrite;
        $raw     = file_get_contents( $catalog_json_path );
        $catalog = json_decode( $raw, true );
        if ( ! is_array( $catalog ) || empty( $catalog['pages'] ) ) {
            return array( 'error' => 'Invalid catalog JSON at ' . $catalog_json_path );
        }

        // Remove WP default 'Sample Page' & 'Privacy Policy' draft if still present cleanly so sitemap stays strictly 14 pages
        $sample = get_page_by_path( 'sample-page' );
        if ( $sample && $sample->post_title === 'Sample Page' ) {
            wp_delete_post( $sample->ID, true );
        }
        $wp_draft_privacy = get_posts( array(
            'post_type'   => 'page',
            'post_status' => array( 'draft', 'pending', 'private' ),
            'numberposts' => 20,
        ) );
        foreach ( $wp_draft_privacy as $dp ) {
            if ( stripos( $dp->post_title, 'Privacy' ) !== false || $dp->post_name === 'privacy-policy' ) {
                wp_delete_post( $dp->ID, true );
            }
        }

        // Activate child theme & plugins cleanly
        switch_theme( 'kalinga-cooling-child' );
        activate_plugin( 'autodescription/autodescription.php' );
        activate_plugin( 'kalinga-demo-core/kalinga-demo-core.php' );
        if ( ! class_exists( '\The_SEO_Framework\Data\Plugin\Setup' ) && file_exists( WP_PLUGIN_DIR . '/autodescription/autodescription.php' ) ) {
            @include_once WP_PLUGIN_DIR . '/autodescription/autodescription.php';
        }
        if ( ! function_exists( 'kalinga_url_by_slug' ) && file_exists( WP_PLUGIN_DIR . '/kalinga-demo-core/kalinga-demo-core.php' ) ) {
            @include_once WP_PLUGIN_DIR . '/kalinga-demo-core/kalinga-demo-core.php';
        }

        // First apply permalink structure early so generated permalinks reflect active mode
        update_option( 'permalink_structure', $mode === 'baseline' ? '' : '/%postname%/' );
        $wp_rewrite->set_permalink_structure( $mode === 'baseline' ? '' : '/%postname%/' );

        $att_ids = kalinga_register_local_attachments();

        // Pass 1: Ensure all 14 page IDs exist so cross-links resolve cleanly in Pass 2
        $slug_to_id = array();
        foreach ( $catalog['pages'] as $p ) {
            $parent_id = 0;
            if ( ! empty( $p['parentSlug'] ) && isset( $slug_to_id[ $p['parentSlug'] ] ) ) {
                $parent_id = (int) $slug_to_id[ $p['parentSlug'] ];
            }
            $existing = get_posts( array(
                'name'        => $p['slug'],
                'post_type'   => 'page',
                'post_status' => 'any',
                'numberposts' => 1,
            ) );
            $post_data = array(
                'post_title'        => $p['title'],
                'post_name'         => $p['slug'],
                'post_content'      => '',
                'post_status'       => 'publish',
                'post_type'         => 'page',
                'post_parent'       => $parent_id,
                'comment_status'    => 'closed',
                'ping_status'       => 'closed',
                'post_date'         => $p['postModified'],
                'post_date_gmt'     => get_gmt_from_date( $p['postModified'] ),
                'post_modified'     => $p['postModified'],
                'post_modified_gmt' => get_gmt_from_date( $p['postModified'] ),
            );
            if ( ! empty( $existing ) ) {
                $post_data['ID'] = $existing[0]->ID;
                $pid = wp_update_post( $post_data, true );
            } else {
                $pid = wp_insert_post( $post_data, true );
            }
            if ( is_wp_error( $pid ) ) {
                return array( 'error' => 'Failed saving page ' . $p['slug'] . ': ' . $pid->get_error_message() );
            }
            $slug_to_id[ $p['slug'] ] = (int) $pid;
        }

        // Front page configuration before building links
        update_option( 'show_on_front', 'page' );
        update_option( 'page_on_front', $slug_to_id['home'] );

        // Pass 2: Populate full content + SEO meta with exact resolved links and timestamps
        foreach ( $catalog['pages'] as $p ) {
            $pid     = $slug_to_id[ $p['slug'] ];
            $content = kalinga_build_gutenberg_content( $p, $mode );
            wp_update_post( array(
                'ID'           => $pid,
                'post_content' => $content,
            ) );
            global $wpdb;
            $wpdb->update(
                $wpdb->posts,
                array(
                    'post_date'         => $p['postModified'],
                    'post_date_gmt'     => get_gmt_from_date( $p['postModified'] ),
                    'post_modified'     => $p['postModified'],
                    'post_modified_gmt' => get_gmt_from_date( $p['postModified'] ),
                ),
                array( 'ID' => $pid )
            );
            clean_post_cache( $pid );

            if ( $p['key'] === 'home' ) {
                update_post_meta( $pid, '_wp_page_template', 'page-no-title' );
            } else {
                delete_post_meta( $pid, '_wp_page_template' );
            }

            $seo = $mode === 'baseline' ? $p['baseline'] : $p['remediated'];
            update_post_meta( $pid, '_genesis_title', $seo['tsfTitle'] );
            update_post_meta( $pid, '_tsf_title_no_blogname', 1 );
            update_post_meta( $pid, '_genesis_description', $seo['tsfDescription'] );

            $og_url = trailingslashit( wp_upload_dir()['baseurl'] ) . 'kalinga-demo/kalinga-og-image.png';
            if ( $mode === 'remediated' ) {
                update_post_meta( $pid, '_social_image_url', $og_url );
                update_post_meta( $pid, '_social_image_id', (int) ( $att_ids['kalinga-og-image.png'] ?? 0 ) );
            } else {
                delete_post_meta( $pid, '_social_image_url' );
                delete_post_meta( $pid, '_social_image_id' );
            }
        }

        update_option( 'blogname', 'Kalinga Climate & Cooling Care' );
        update_option( 'blogdescription', 'Fictional Local HVAC & AC Service Demonstration' );
        update_option( 'blog_public', '1' );

        // Baseline blog post + tag for WP-ISS-02 archive bloat testing (noindexed in v2, excluded in v2 sitemaps)
        $hello = get_posts( array( 'post_type' => 'post', 'post_status' => 'publish', 'numberposts' => 5 ) );
        $tip_tag = wp_insert_term( 'AC Tips', 'post_tag', array( 'slug' => 'ac-tips' ) );
        $tip_tag_id = is_wp_error( $tip_tag ) ? (int) ( get_term_by( 'slug', 'ac-tips', 'post_tag' )->term_id ?? 0 ) : (int) $tip_tag['term_id'];
        if ( ! empty( $hello ) && $tip_tag_id ) {
            wp_set_post_tags( $hello[0]->ID, array( $tip_tag_id ), true );
        }

        // Permalinks & TSF site settings
        $tsf_defaults = class_exists( '\The_SEO_Framework\Data\Plugin\Setup' )
            ? \The_SEO_Framework\Data\Plugin\Setup::get_default_options()
            : array();

        if ( $mode === 'baseline' ) {
            update_option( 'permalink_structure', '' );
            $tsf_opts = array_merge( $tsf_defaults, array(
                'homepage_title'        => 'Home | Kalinga Climate & Cooling Care',
                'homepage_tagline'      => 0,
                'homepage_description'  => '',
                'author_noindex'        => 0,
                'date_noindex'          => 0,
                'search_noindex'        => 0,
                'noindex_post_types'    => array(), // Leaves attachments & posts indexable (WP-ISS-02)
                'noindex_taxonomies'    => array(),
                'sitemaps_output'       => 0,       // Leaves core wp-sitemap bloat exposed (WP-ISS-02)
                'sitemaps_modified'     => 0,
                'sitemaps_robots'       => 1,
                'ld_json_enabled'       => 1,
                'robotstxt_block_ai'    => 0,
            ) );
        } else {
            update_option( 'permalink_structure', '/%postname%/' );
            $og_url = trailingslashit( wp_upload_dir()['baseurl'] ) . 'kalinga-demo/kalinga-og-image.png';
            $tsf_opts = array_merge( $tsf_defaults, array(
                'homepage_title'            => $catalog['pages'][0]['remediated']['tsfTitle'],
                'homepage_tagline'          => 0,
                'homepage_description'      => $catalog['pages'][0]['remediated']['tsfDescription'],
                'homepage_social_image_url' => $og_url,
                'homepage_social_image_id'  => (int) ( $att_ids['kalinga-og-image.png'] ?? 0 ),
                'social_image_fb_url'       => $og_url,
                'social_image_fb_id'        => (int) ( $att_ids['kalinga-og-image.png'] ?? 0 ),
                'author_noindex'            => 1,
                'date_noindex'              => 1,
                'search_noindex'            => 1,
                'noindex_post_types'        => array( 'attachment' => 1, 'post' => 1 ),
                'noindex_taxonomies'        => array( 'post_format' => 1, 'post_tag' => 1, 'category' => 1 ),
                // Keep WordPress Core /wp-sitemap.xml enabled & augmented by TSF + kalinga-demo-core
                // (compatible with Playground's native /sitemap.xml -> /wp-sitemap.xml redirect, zero 404/loops).
                'sitemaps_output'           => 0,
                'sitemaps_modified'         => 1,
                'sitemaps_robots'           => 1,
                'ld_json_enabled'           => 0, // Replaced by unified @graph in child theme (WP-ISS-06)
                'robotstxt_block_ai'        => 1, // Blocks training bots while kalinga-demo-core keeps AI search bots allowed
            ) );
        }

        $tsf_opt_key = defined( 'THE_SEO_FRAMEWORK_SITE_OPTIONS' ) ? THE_SEO_FRAMEWORK_SITE_OPTIONS : 'autodescription-site-settings';
        update_option( $tsf_opt_key, $tsf_opts );
        if ( isset( $att_ids['kalinga-favicon-96.png'] ) ) {
            update_option( 'site_icon', (int) $att_ids['kalinga-favicon-96.png'] );
        }

        // Flush rewrites cleanly
        add_rewrite_rule(
            '^guides/monsoon-ac-maintenance-checklist/?$',
            'index.php?pagename=monsoon-ac-maintenance-checklist',
            'top'
        );
        $wp_rewrite->set_permalink_structure( $mode === 'baseline' ? '' : '/%postname%/' );
        flush_rewrite_rules( true );

        update_option( 'kalinga_demo_active_mode', $mode );
        return array(
            'ok'               => true,
            'mode'             => $mode,
            'pagesSeededCount' => count( $slug_to_id ),
            'slugToId'         => $slug_to_id,
            'attachmentIds'    => $att_ids,
            'permalink'        => get_option( 'permalink_structure' ),
        );
    }
}
