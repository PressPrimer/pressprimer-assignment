<?php
/**
 * Front-end dashboard shell
 *
 * Mounts the dashboard app on a page through the
 * [pressprimer_assignment_dashboard] shortcode or the dashboard block, and
 * holds the registry of screens and navigation groups that free and the
 * add-ons fill.
 *
 * @package PressPrimer_Assignment
 * @subpackage Frontend
 * @since 3.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Shell class
 *
 * The shell only decides what to show. Hiding a screen is not access control:
 * every REST route a screen calls checks its own permissions.
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Shell {

	/**
	 * Script and style handle. Add-on screen bundles depend on it.
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const HANDLE = 'ppa-shell';

	/**
	 * Option holding the site's dashboard page ID.
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const PAGE_OPTION = 'pressprimer_assignment_dashboard_page_id';

	/**
	 * Option holding the site's dashboard width.
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const WIDTH_OPTION = 'pressprimer_assignment_dashboard_width';

	/**
	 * Dashboard widths. The first is the default: the theme's content width.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const WIDTHS = [ 'content', 'wide', 'full' ];

	/**
	 * Icons a screen may use. Any other becomes 'default'.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const ICON_KEYS = [
		'home',
		'submissions',
		'assignments',
		'grading',
		'groups',
		'rubrics',
		'reports',
		'students',
		'assigned',
		'comments',
		'settings',
		'default',
	];

	/**
	 * Width of the rendered dashboard, or null when none has rendered
	 *
	 * @since 3.0.0
	 * @var string|null
	 */
	private static $rendered_width = null;

	/**
	 * Whether the dashboard rendered content from PHP instead of the app
	 *
	 * @since 3.0.0
	 * @var bool
	 */
	private static $server_view = false;

	/**
	 * Register hooks
	 *
	 * @since 3.0.0
	 */
	public static function init() {
		add_action( 'template_redirect', [ __CLASS__, 'send_nocache_headers' ] );
		add_action( 'wp_enqueue_scripts', [ __CLASS__, 'maybe_enqueue_assets' ] );
		add_action( 'wp_footer', [ __CLASS__, 'print_boot_payload' ], 1 );

		// Early, so that other callbacks can change or remove them.
		add_filter( 'pressprimer_assignment_shell_screens', [ __CLASS__, 'add_learner_screens' ], 5 );
	}

	/**
	 * Add the screens for a learner's own work
	 *
	 * They are part of the app's own script.
	 *
	 * @since 3.0.0
	 *
	 * @param array $screens Screens.
	 * @return array Screens.
	 */
	public static function add_learner_screens( $screens ) {
		$screens = is_array( $screens ) ? $screens : [];

		$screens['home'] = [
			'label'      => __( 'Home', 'pressprimer-assignment' ),
			'group'      => 'student',
			'capability' => 'read',
			'handle'     => self::HANDLE,
			'order'      => 0,
			'icon'       => 'home',
		];

		$screens['my-submissions'] = [
			'label'      => __( 'My Submissions', 'pressprimer-assignment' ),
			'group'      => 'student',
			'capability' => 'read',
			'handle'     => self::HANDLE,
			'order'      => 10,
			'icon'       => 'submissions',
		];

		return $screens;
	}

	/**
	 * Render the element the app mounts on
	 *
	 * Returns '' outside a page's own content, and for a second dashboard on
	 * the same page.
	 *
	 * @since 3.0.0
	 *
	 * @param array  $atts        Shortcode attributes. 'width' overrides the site setting.
	 * @param string $block_align The block's alignment ('wide' or 'full'), which overrides both.
	 * @return string HTML, or ''.
	 */
	public static function render( $atts = [], $block_align = '' ) {
		if ( ! self::should_render() ) {
			return '';
		}

		if ( null !== self::$rendered_width ) {
			_doing_it_wrong(
				__METHOD__,
				esc_html__( 'A page can have only one PressPrimer Assignment dashboard. The others are ignored.', 'pressprimer-assignment' ),
				'3.0.0'
			);
			return '';
		}

		$block_align = in_array( $block_align, [ 'wide', 'full' ], true ) ? $block_align : '';
		$width       = is_array( $atts ) && isset( $atts['width'] ) ? $atts['width'] : '';

		if ( $block_align ) {
			$width = $block_align;
		} elseif ( ! in_array( $width, self::WIDTHS, true ) ) {
			$width = self::get_width_setting();
		}

		self::$rendered_width = $width;

		$classes = [ 'ppa-shell', 'ppa-theme-' . self::get_theme() ];

		if ( 'content' !== $width ) {
			$classes[] = 'ppa-shell--' . $width;
		}

		// WordPress's own class too, so block themes size it before the app loads.
		if ( $block_align ) {
			$classes[] = 'align' . $block_align;
		}

		$content = self::get_server_view();

		if ( null === $content ) {
			$content = '<noscript>' . esc_html__( 'The dashboard needs JavaScript. Please turn it on in your browser.', 'pressprimer-assignment' ) . '</noscript>';
		} else {
			self::$server_view = true;
		}

		$html = sprintf(
			'<div id="ppa-shell" class="%1$s" data-ppa-width="%2$s">%3$s</div>',
			esc_attr( implode( ' ', $classes ) ),
			esc_attr( $width ),
			$content
		);

		/**
		 * Fires after the dashboard markup is built.
		 *
		 * @since 3.0.0
		 *
		 * @param int $post_id The page holding the dashboard.
		 */
		do_action( 'pressprimer_assignment_shell_rendered', (int) get_the_ID() );

		return $html;
	}

	/**
	 * Get content that replaces the app for this request
	 *
	 * Logged-out visitors never get it: the app shows them the login prompt.
	 *
	 * @since 3.0.0
	 *
	 * @return string|null Escaped HTML, or null for the app.
	 */
	private static function get_server_view() {
		if ( ! is_user_logged_in() ) {
			return null;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only: which view the address asks for.
		$query_vars = map_deep( wp_unslash( $_GET ), 'sanitize_text_field' );

		/**
		 * Filters server-rendered content shown in the dashboard page instead of the app.
		 *
		 * Return HTML that is already escaped, such as a shortcode's output. It
		 * isn't filtered again, because that would strip forms.
		 *
		 * @since 3.0.0
		 *
		 * @param string|null $html       Null to show the app.
		 * @param array       $query_vars The address's query arguments, as sanitized text.
		 * @param int         $user_id    The current user.
		 */
		$html = apply_filters( 'pressprimer_assignment_shell_server_view', null, $query_vars, get_current_user_id() );

		return is_string( $html ) ? $html : null;
	}

	/**
	 * Get the site's dashboard width
	 *
	 * @since 3.0.0
	 *
	 * @return string 'content', 'wide' or 'full'.
	 */
	public static function get_width_setting() {
		$width = get_option( self::WIDTH_OPTION, 'content' );

		return in_array( $width, self::WIDTHS, true ) ? $width : 'content';
	}

	/**
	 * Get the site's dashboard page
	 *
	 * @since 3.0.0
	 *
	 * @return WP_Post|null The page, or null when none is set or it isn't published.
	 */
	public static function get_page() {
		$page_id = absint( get_option( self::PAGE_OPTION, 0 ) );
		$page    = $page_id ? get_post( $page_id ) : null;

		return $page && 'page' === $page->post_type && 'publish' === $page->post_status ? $page : null;
	}

	/**
	 * Create a page with the dashboard and make it the site's dashboard page
	 *
	 * Checks no permissions, because activation can run without a user.
	 *
	 * @since 3.0.0
	 *
	 * @param string $source What created it: 'activation' or 'settings'.
	 * @return WP_Post|WP_Error The page, or why it couldn't be created.
	 */
	public static function create_page( $source ) {
		/**
		 * Filters the title of the created dashboard page.
		 *
		 * @since 3.0.0
		 *
		 * @param string $title Title.
		 */
		$title = apply_filters( 'pressprimer_assignment_dashboard_page_title', __( 'Dashboard', 'pressprimer-assignment' ) );

		/**
		 * Filters the slug of the created dashboard page.
		 *
		 * @since 3.0.0
		 *
		 * @param string $slug Slug.
		 */
		$slug = apply_filters( 'pressprimer_assignment_dashboard_page_slug', 'dashboard' );

		$user_id = get_current_user_id();
		$page_id = wp_insert_post(
			wp_slash(
				[
					'post_type'    => 'page',
					'post_title'   => $title,
					'post_name'    => sanitize_title( $slug ),
					// Wide, so the sidebar also fits in themes with a narrow column.
					'post_content' => '<!-- wp:pressprimer-assignment/dashboard {"align":"wide"} /-->',
					'post_status'  => 'publish',
					'post_author'  => $user_id ? $user_id : 1,
				]
			),
			true
		);

		if ( is_wp_error( $page_id ) ) {
			return $page_id;
		}

		update_option( self::PAGE_OPTION, $page_id );

		/**
		 * Fires after the dashboard page is created.
		 *
		 * @since 3.0.0
		 *
		 * @param int    $page_id Page ID.
		 * @param string $source  'activation' or 'settings'.
		 * @param int    $user_id Who created it. 0 when activated without a user, as WP-CLI does.
		 */
		do_action( 'pressprimer_assignment_dashboard_page_created', $page_id, $source, $user_id );

		return get_post( $page_id );
	}

	/**
	 * Stop browsers and proxies caching the dashboard page
	 *
	 * The page carries the user's name, screens and a nonce. The render
	 * callbacks run after headers are sent, so this can't wait for them.
	 *
	 * @since 3.0.0
	 */
	public static function send_nocache_headers() {
		if ( self::current_post_has_shell() ) {
			nocache_headers();
		}
	}

	/**
	 * Load the app, the site's theme and each visible screen's script
	 *
	 * Runs at priority 10. Add-ons register their bundles before it, at 5.
	 *
	 * @since 3.0.0
	 */
	public static function maybe_enqueue_assets() {
		if ( ! self::current_post_has_shell() ) {
			return;
		}

		$version    = PRESSPRIMER_ASSIGNMENT_VERSION;
		$asset      = [
			'dependencies' => [ 'wp-element', 'wp-i18n', 'wp-api-fetch' ],
			'version'      => $version,
		];
		$asset_file = PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'build/shell.asset.php';

		if ( file_exists( $asset_file ) ) {
			$asset = require $asset_file;
		}

		// In the footer: print_boot_payload() adds the data the app reads at start.
		wp_enqueue_script( self::HANDLE, PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/shell.js', $asset['dependencies'], $asset['version'], true );

		// This handle only: an add-on's bundle keeps its own text domain.
		wp_set_script_translations( self::HANDLE, 'pressprimer-assignment', PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'languages' );

		wp_register_style( 'ppa-shell-base', PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/style-shell.css', [], $asset['version'] );
		wp_style_add_data( 'ppa-shell-base', 'rtl', 'replace' );

		// Its own handle: 'ppa-theme-*' must still load after submission.css
		// when an assignment is on the page too.
		$theme = self::get_theme();
		wp_register_style( 'ppa-shell-theme', PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/css/themes/' . $theme . '.css', [ 'ppa-shell-base' ], $version );

		// The public handle has no file and comes last, so CSS that add-ons
		// attach to it, or load after it, can change the theme's colors.
		wp_register_style( self::HANDLE, false, [ 'ppa-shell-theme' ], $version );
		wp_enqueue_style( self::HANDLE );

		$overrides = ( new PressPrimer_Assignment_Frontend() )->get_appearance_css( [ $theme ] );
		if ( $overrides ) {
			wp_add_inline_style( 'ppa-shell-theme', $overrides );
		}

		if ( is_user_logged_in() ) {
			PressPrimer_Assignment_Portable_Bundles::enqueue_viewers();
		}

		foreach ( array_unique( wp_list_pluck( self::get_visible_screens(), 'handle' ) ) as $handle ) {
			wp_enqueue_script( $handle );
		}
	}

	/**
	 * Attach the data the app starts from
	 *
	 * Block themes render the page before wp_enqueue_scripts and classic themes
	 * after it. By wp_footer both have run, and footer scripts haven't printed.
	 *
	 * @since 3.0.0
	 */
	public static function print_boot_payload() {
		if ( null === self::$rendered_width || ! wp_script_is( self::HANDLE, 'enqueued' ) ) {
			return;
		}

		// The flags keep a "</script>" in a display name or label inside its string.
		$json = wp_json_encode( self::get_boot_payload(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT );

		wp_add_inline_script( self::HANDLE, 'window.pressprimerAssignmentShellData = ' . $json . ';', 'before' );
	}

	/**
	 * Get the data the app starts from
	 *
	 * Holds nothing about other users, and never a screen's capability or handle.
	 *
	 * @since 3.0.0
	 *
	 * @return array Boot payload.
	 */
	public static function get_boot_payload() {
		$user    = wp_get_current_user();
		$screens = [];

		foreach ( self::get_visible_screens() as $screen ) {
			unset( $screen['capability'], $screen['handle'] );
			$screens[] = $screen;
		}

		/** This filter is documented in includes/frontend/class-ppa-shortcodes.php */
		$login_url    = apply_filters( 'pressprimer_assignment_login_url', wp_login_url() );
		$register_url = '';

		if ( get_option( 'users_can_register' ) ) {
			/** This filter is documented in includes/frontend/class-ppa-shortcodes.php */
			$register_url = apply_filters( 'pressprimer_assignment_register_url', wp_registration_url() );
		}

		return [
			'user'          => $user->exists() ? [
				'id'   => $user->ID,
				'name' => $user->display_name,
			] : null,
			'screens'       => $screens,
			'groups'        => self::get_groups(),
			'externalLinks' => self::get_external_links(),
			'homeUrl'       => esc_url_raw( home_url( '/' ) ),
			'loginUrl'      => esc_url_raw( $login_url ),
			'registerUrl'   => esc_url_raw( $register_url ),
			'branding'      => self::get_branding(),
			'width'         => null === self::$rendered_width ? self::get_width_setting() : self::$rendered_width,
			'restNonce'     => wp_create_nonce( 'wp_rest' ),
			'serverView'    => self::$server_view,
		];
	}

	/**
	 * Get the screens the current user may open, in navigation order
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Screens, sorted by group order, then their own order, then ID.
	 */
	public static function get_visible_screens() {
		$groups  = self::get_groups();
		$visible = [];

		foreach ( self::get_screens() as $screen ) {
			if ( current_user_can( $screen['capability'] ) ) {
				$visible[] = $screen;
			}
		}

		usort(
			$visible,
			static function ( $a, $b ) use ( $groups ) {
				return [ $groups[ $a['group'] ]['order'] ?? 50, $a['order'], $a['id'] ] <=> [ $groups[ $b['group'] ]['order'] ?? 50, $b['order'], $b['id'] ];
			}
		);

		return $visible;
	}

	/**
	 * Get every valid registered screen
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Screens keyed by ID.
	 */
	public static function get_screens() {
		/**
		 * Filters the dashboard screens.
		 *
		 * Runs for the current user on each dashboard page, so a callback can
		 * leave a screen out. The handle must be a script registered by
		 * wp_enqueue_scripts priority 5, loaded in the footer.
		 *
		 * @since 3.0.0
		 *
		 * @param array $screens id => [ label, group, capability, handle, order, icon ].
		 */
		$registered = apply_filters( 'pressprimer_assignment_shell_screens', [] );
		$screens    = [];

		foreach ( is_array( $registered ) ? $registered : [] as $id => $entry ) {
			$screen = self::validate_screen( $id, $entry );

			if ( $screen ) {
				$screens[ $screen['id'] ] = $screen;
			}
		}

		return $screens;
	}

	/**
	 * Get the navigation groups
	 *
	 * Add-ons register screens against the keys, so those must not change.
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Groups, key => [ label, order ].
	 */
	public static function get_groups() {
		$defaults = [
			'student'  => [
				'label' => __( 'My work', 'pressprimer-assignment' ),
				'order' => 10,
			],
			'teaching' => [
				'label' => __( 'Teaching', 'pressprimer-assignment' ),
				'order' => 20,
			],
			'reports'  => [
				'label' => __( 'Reports', 'pressprimer-assignment' ),
				'order' => 30,
			],
			'tools'    => [
				'label' => __( 'Tools', 'pressprimer-assignment' ),
				'order' => 40,
			],
		];

		/**
		 * Filters the dashboard navigation groups.
		 *
		 * @since 3.0.0
		 *
		 * @param array $groups key => [ label, order ].
		 */
		$registered = apply_filters( 'pressprimer_assignment_shell_groups', $defaults );
		$groups     = [];

		foreach ( is_array( $registered ) ? $registered : $defaults as $key => $group ) {
			$key = sanitize_key( $key );

			if ( '' === $key || ! is_array( $group ) || empty( $group['label'] ) || ! is_string( $group['label'] ) ) {
				self::debug_log( "group '{$key}' dropped: it needs a key and a label" );
				continue;
			}

			$groups[ $key ] = [
				'label' => $group['label'],
				'order' => isset( $group['order'] ) ? (int) $group['order'] : 50,
			];
		}

		return $groups;
	}

	/**
	 * Get the links to other pages at the end of the navigation
	 *
	 * Free adds Quiz's dashboard when Quiz has one.
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Links, each [ id, label, url ].
	 */
	private static function get_external_links() {
		$quiz_url = function_exists( 'pressprimer_quiz_get_dashboard_url' ) ? pressprimer_quiz_get_dashboard_url() : '';
		$links    = [];

		if ( $quiz_url ) {
			$links['quiz'] = [
				'label' => __( 'Quiz dashboard', 'pressprimer-assignment' ),
				'url'   => $quiz_url,
			];
		}

		/**
		 * Filters the links to other pages in the dashboard's navigation.
		 *
		 * @since 3.0.0
		 *
		 * @param array $links id => [ label, url ].
		 */
		$filtered = apply_filters( 'pressprimer_assignment_shell_external_links', $links );
		$valid    = [];

		foreach ( is_array( $filtered ) ? $filtered : [] as $id => $link ) {
			$label = is_array( $link ) && isset( $link['label'] ) && is_string( $link['label'] ) ? $link['label'] : '';
			$url   = is_array( $link ) && isset( $link['url'] ) && is_string( $link['url'] ) ? esc_url_raw( $link['url'] ) : '';

			if ( '' === $label || '' === $url ) {
				self::debug_log( "link '{$id}' dropped: it needs a label and a URL" );
				continue;
			}

			$valid[] = [
				'id'    => (string) $id,
				'label' => $label,
				'url'   => $url,
			];
		}

		return $valid;
	}

	/**
	 * Get the dashboard's branding
	 *
	 * @since 3.0.0
	 *
	 * @return array [ logoUrl, productName, siteName ].
	 */
	private static function get_branding() {
		/**
		 * Filters the dashboard's branding.
		 *
		 * Empty by default: a learner's dashboard shows the site's name, not ours.
		 *
		 * @since 3.0.0
		 *
		 * @param array $branding {
		 *     @type string $logo_url     Logo, shown up to 32px high.
		 *     @type string $product_name Name shown instead of the site's.
		 * }
		 */
		$branding = apply_filters(
			'pressprimer_assignment_shell_branding',
			[
				'logo_url'     => '',
				'product_name' => '',
			]
		);

		$logo_url     = is_array( $branding ) && isset( $branding['logo_url'] ) && is_string( $branding['logo_url'] ) ? $branding['logo_url'] : '';
		$product_name = is_array( $branding ) && isset( $branding['product_name'] ) && is_string( $branding['product_name'] ) ? $branding['product_name'] : '';

		return [
			'logoUrl'     => esc_url_raw( $logo_url ),
			'productName' => sanitize_text_field( $product_name ),
			'siteName'    => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
		];
	}

	/**
	 * Check and normalize a registered screen
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $id    Screen ID.
	 * @param mixed $entry Screen definition.
	 * @return array|null The screen, or null when it can't be used.
	 */
	private static function validate_screen( $id, $entry ) {
		$id = is_string( $id ) ? sanitize_key( $id ) : '';

		if ( '' === $id || ! is_array( $entry ) ) {
			self::debug_log( 'screen dropped: it needs a string ID and an array' );
			return null;
		}

		foreach ( [ 'label', 'capability', 'handle' ] as $field ) {
			if ( empty( $entry[ $field ] ) || ! is_string( $entry[ $field ] ) ) {
				self::debug_log( "screen '{$id}' dropped: no {$field}" );
				return null;
			}
		}

		if ( ! wp_script_is( $entry['handle'], 'registered' ) ) {
			self::debug_log( "screen '{$id}' dropped: script '{$entry['handle']}' isn't registered" );
			return null;
		}

		$group = isset( $entry['group'] ) && is_string( $entry['group'] ) ? sanitize_key( $entry['group'] ) : '';
		$icon  = isset( $entry['icon'] ) ? $entry['icon'] : '';

		return [
			'id'         => $id,
			'label'      => $entry['label'],
			'group'      => $group ? $group : 'student',
			'icon'       => in_array( $icon, self::ICON_KEYS, true ) ? $icon : 'default',
			'order'      => isset( $entry['order'] ) ? (int) $entry['order'] : 10,
			'capability' => $entry['capability'],
			'handle'     => $entry['handle'],
		];
	}

	/**
	 * Check whether the page being viewed holds the dashboard
	 *
	 * @since 3.0.0
	 *
	 * @return bool True when it does.
	 */
	private static function current_post_has_shell() {
		$post = is_singular() ? get_queried_object() : null;

		return $post instanceof WP_Post && self::post_has_shell( $post );
	}

	/**
	 * Check whether a post holds the dashboard
	 *
	 * @since 3.0.0
	 *
	 * @param WP_Post $post Post.
	 * @return bool True when it does.
	 */
	public static function post_has_shell( $post ) {
		return self::content_has_shell( $post->post_content );
	}

	/**
	 * Check whether content holds the dashboard, looking inside synced patterns
	 *
	 * @since 3.0.0
	 *
	 * @param string $content Post content.
	 * @param int[]  $seen    Patterns already looked at. One can contain itself.
	 * @return bool True when it does.
	 */
	private static function content_has_shell( $content, $seen = [] ) {
		if ( has_block( 'pressprimer-assignment/dashboard', $content ) || has_shortcode( $content, 'pressprimer_assignment_dashboard' ) ) {
			return true;
		}

		if ( ! has_block( 'core/block', $content ) ) {
			return false;
		}

		// has_block() reads only the block's name, so get each pattern's ID here.
		preg_match_all( '/<!--\s+wp:block\s+\{[^>]*?"ref":(\d+)/', $content, $matches );

		foreach ( array_diff( array_map( 'absint', $matches[1] ), $seen ) as $id ) {
			$seen[]  = $id;
			$pattern = get_post( $id );

			if ( $pattern && 'wp_block' === $pattern->post_type && 'publish' === $pattern->post_status
				&& self::content_has_shell( $pattern->post_content, $seen ) ) {
				return true;
			}
		}

		return false;
	}

	/**
	 * Check whether the dashboard may render here
	 *
	 * Only in the viewed page's own content: not in REST, admin, feeds,
	 * excerpts, widgets, or another post listed on the page.
	 *
	 * @since 3.0.0
	 *
	 * @return bool True when it may.
	 */
	private static function should_render() {
		if ( is_admin() || is_feed() || wp_doing_ajax() || wp_doing_cron()
			|| ( defined( 'REST_REQUEST' ) && REST_REQUEST )
			|| doing_filter( 'get_the_excerpt' ) ) {
			return false;
		}

		return is_singular() && in_the_loop() && get_queried_object_id() === get_the_ID();
	}

	/**
	 * Get the site's front-end theme
	 *
	 * @since 3.0.0
	 *
	 * @return string 'default', 'modern' or 'minimal'.
	 */
	private static function get_theme() {
		$theme = get_option( 'pressprimer_assignment_frontend_theme', 'default' );

		return in_array( $theme, [ 'default', 'modern', 'minimal' ], true ) ? $theme : 'default';
	}

	/**
	 * Log a registration problem when debugging
	 *
	 * @since 3.0.0
	 *
	 * @param string $message Message.
	 */
	private static function debug_log( $message ) {
		if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
			// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- Only when debugging.
			error_log( 'PressPrimer Assignment dashboard: ' . $message );
		}
	}
}
