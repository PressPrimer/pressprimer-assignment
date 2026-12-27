<?php
/**
 * Portable bundles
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
 * Portable bundles class
 *
 * Lets a page outside wp-admin open the assignment editor, the grading screens
 * or the document viewers without loading them on every visit. The page gets a small loader and
 * a manifest. The loader adds the bundle, and the add-on scripts that go with
 * it, when it's first needed.
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Portable_Bundles {

	/**
	 * Lets add-ons register panels and viewers before those have loaded
	 *
	 * @since 3.0.0
	 */
	const REGISTRIES_HANDLE = 'ppa-registries';

	/**
	 * Bundles, with the handle of each one's script
	 *
	 * 'ppa-grading' is wp-admin's stylesheet.
	 *
	 * @since 3.0.0
	 */
	const HANDLES = [
		'editors' => 'ppa-editors',
		'grading' => 'ppa-grading-app',
		'viewers' => 'ppa-viewers',
	];

	/**
	 * Add-on scripts whose data is on the page already
	 *
	 * @since 3.0.0
	 * @var bool[]
	 */
	private static $printed_data = [];

	/**
	 * Whether each bundle was enqueued already
	 *
	 * @since 3.0.0
	 * @var bool[]
	 */
	private static $enqueued = [];

	/**
	 * Initialize
	 *
	 * @since 3.0.0
	 */
	public static function init() {
		add_action( 'init', [ __CLASS__, 'register_scripts' ] );
	}

	/**
	 * Register the scripts
	 *
	 * On every request, so add-ons can depend on ppa-registries anywhere.
	 *
	 * @since 3.0.0
	 */
	public static function register_scripts() {
		wp_register_script( self::REGISTRIES_HANDLE, PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/js/registries.js', [], PRESSPRIMER_ASSIGNMENT_VERSION, true );

		// The viewers load their libraries from here.
		wp_add_inline_script( self::REGISTRIES_HANDLE, sprintf( 'window.PPA.viewers.buildUrl = %s;', wp_json_encode( PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/' ) ) );

		foreach ( self::HANDLES as $name => $handle ) {
			self::register_script( $handle, $name );
			self::register_script( 'ppa-' . $name . '-loader', $name . '-loader' );
		}
	}

	/**
	 * Register one built script
	 *
	 * @since 3.0.0
	 *
	 * @param string $handle Script handle.
	 * @param string $file   File name in build/, without its extension.
	 */
	private static function register_script( $handle, $file ) {
		$asset = self::get_asset( $file );

		wp_register_script(
			$handle,
			PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/' . $file . '.js',
			array_merge( $asset['dependencies'], [ self::REGISTRIES_HANDLE ] ),
			$asset['version'],
			true
		);
	}

	/**
	 * Put what the assignment editor needs on the page
	 *
	 * @since 3.0.0
	 */
	public static function enqueue_editor() {
		/**
		 * Filters the add-on scripts that load with the assignment editor on
		 * the front-end dashboard.
		 *
		 * They register panels with window.PPA.editors.registerSlot(). Register
		 * each script, and what it depends on, on init. A style registered with
		 * the same handle loads too, and so do its translations, localized data
		 * and 'before' inline scripts. 'after' inline scripts don't.
		 *
		 * In wp-admin, enqueue your script on the editor page instead.
		 *
		 * @since 3.0.0
		 *
		 * @param array[] $handles Script handle => [ 'capability' => string, 'surfaces' => [ 'dashboard' ] ]. Both are optional.
		 */
		$handles = (array) apply_filters( 'pressprimer_assignment_editor_extension_handles', [] );

		self::enqueue( 'editors', $handles );

		// WordPress can't add TinyMCE to a page later.
		wp_enqueue_editor();
	}

	/**
	 * Put what the grading screens need on the page
	 *
	 * @since 3.0.0
	 */
	public static function enqueue_grading() {
		/**
		 * Filters the add-on scripts that load with the grading and submission
		 * detail screens on the front-end dashboard.
		 *
		 * They register panels with window.PPA.grading.registerSlot(). See
		 * 'pressprimer_assignment_editor_extension_handles' for how to register
		 * the scripts, and 'pressprimer_assignment_viewer_extension_handles'
		 * for document viewers.
		 *
		 * @since 3.0.0
		 *
		 * @param array[] $handles Script handle => [ 'capability' => string, 'surfaces' => [ 'dashboard' ] ]. Both are optional.
		 */
		$handles = (array) apply_filters( 'pressprimer_assignment_grading_extension_handles', [] );

		self::enqueue( 'grading', $handles + self::get_viewer_handles( [ 'grading', 'detail' ] ) );

		// WordPress can't add TinyMCE to a page later.
		wp_enqueue_editor();
	}

	/**
	 * Put what the document viewers need on a dashboard page
	 *
	 * For learners' own work. The grading screen has the viewers inside.
	 *
	 * @since 3.0.0
	 */
	public static function enqueue_viewers() {
		self::enqueue( 'viewers', self::get_viewer_handles( [ 'learner' ] ) );
	}

	/**
	 * Enqueue the document viewers right away, with the add-ons' viewers
	 *
	 * For the assignment page, which shows the learner's work when it opens.
	 *
	 * @since 3.0.0
	 */
	public static function enqueue_viewers_now() {
		wp_enqueue_script( 'ppa-viewers' );
		wp_set_script_translations( 'ppa-viewers', 'pressprimer-assignment', PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'languages' );
		wp_enqueue_style( 'ppa-viewers', PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/viewers.css', [], wp_scripts()->registered['ppa-viewers']->ver );
		wp_style_add_data( 'ppa-viewers', 'rtl', 'replace' );

		// 'surfaces' is about wp-admin and the dashboard.
		$handles = array_map(
			static function ( $options ) {
				unset( $options['surfaces'] );
				return $options;
			},
			self::get_viewer_handles( [ 'learner' ] )
		);

		foreach ( self::get_extension_handles( $handles ) as $handle ) {
			wp_enqueue_script( $handle );

			if ( wp_style_is( $handle, 'registered' ) ) {
				wp_enqueue_style( $handle );
			}
		}
	}

	/**
	 * Get the add-on scripts with viewers for some contexts
	 *
	 * @since 3.0.0
	 *
	 * @param string[] $contexts 'grading', 'detail' or 'learner'. A script loads when it has one of them.
	 * @return array[] Script handle => options.
	 */
	private static function get_viewer_handles( $contexts ) {
		/**
		 * Filters the add-on scripts that load with the document viewers outside
		 * wp-admin: where a learner sees their own work ('learner'), and on the
		 * dashboard's grading and submission detail screens ('grading' and
		 * 'detail').
		 *
		 * They register viewers with window.PPA.viewers.registerViewer(). See
		 * 'pressprimer_assignment_editor_extension_handles' for how to register
		 * the scripts.
		 *
		 * @since 3.0.0
		 *
		 * @param array[] $handles Script handle => [ 'contexts' => string[], 'capability' => string, 'surfaces' => [ 'dashboard' ] ]. Only 'contexts' is required.
		 */
		$handles = (array) apply_filters( 'pressprimer_assignment_viewer_extension_handles', [] );

		return array_filter(
			$handles,
			static function ( $options ) use ( $contexts ) {
				return (bool) array_intersect( $contexts, (array) ( $options['contexts'] ?? [] ) );
			}
		);
	}

	/**
	 * Enqueue a bundle's loader and manifest
	 *
	 * @since 3.0.0
	 *
	 * @param string  $name    Bundle name.
	 * @param array[] $handles Add-on scripts from the bundle's filter.
	 */
	private static function enqueue( $name, $handles ) {
		if ( isset( self::$enqueued[ $name ] ) ) {
			return;
		}
		self::$enqueued[ $name ] = true;

		$handle     = self::HANDLES[ $name ];
		$loader     = wp_scripts()->registered[ 'ppa-' . $name . '-loader' ];
		$extensions = self::get_extension_handles( $handles );
		$manifest   = self::get_manifest_entry( $handle, 'pressprimer-assignment', PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'languages' );

		foreach ( [ 'style-', '' ] as $prefix ) {
			$file = 'build/' . $prefix . $name . ( is_rtl() ? '-rtl' : '' ) . '.css';

			if ( file_exists( PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . $file ) ) {
				$manifest['styles'][] = [
					'id'   => 'ppa-' . $prefix . $name . '-css',
					'href' => add_query_arg( 'ver', wp_scripts()->registered[ $handle ]->ver, PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . $file ),
				];
			}
		}

		// Scripts added later don't bring their dependencies, so the page has
		// them from the start.
		$dependencies           = wp_scripts()->registered[ $handle ]->deps;
		$manifest['extensions'] = [];

		foreach ( $extensions as $extension ) {
			$script                   = wp_scripts()->registered[ $extension ];
			$dependencies             = array_merge( $dependencies, $script->deps );
			$manifest['extensions'][] = self::get_manifest_entry( $extension, $script->textdomain, $script->translations_path );

			// Once, when another bundle's loader has this script too.
			if ( isset( self::$printed_data[ $extension ] ) ) {
				continue;
			}
			self::$printed_data[ $extension ] = true;

			foreach ( array_merge( [ wp_scripts()->get_data( $extension, 'data' ) ], (array) wp_scripts()->get_data( $extension, 'before' ) ) as $code ) {
				if ( $code ) {
					wp_add_inline_script( $loader->handle, $code, 'before' );
				}
			}
		}

		$loader->deps = array_values( array_unique( array_merge( $loader->deps, array_diff( $dependencies, $extensions, [ $handle ] ) ) ) );

		wp_add_inline_script(
			$loader->handle,
			sprintf(
				'( window.pressprimerAssignmentBundles = window.pressprimerAssignmentBundles || {} )[ %s ] = %s;',
				wp_json_encode( $name ),
				wp_json_encode( $manifest, JSON_HEX_TAG | JSON_HEX_AMP )
			),
			'before'
		);
		wp_enqueue_script( $loader->handle );
	}

	/**
	 * Get the add-on scripts to load for the current user
	 *
	 * @since 3.0.0
	 *
	 * @param array[] $handles Script handle => options.
	 * @return string[] Script handles.
	 */
	private static function get_extension_handles( $handles ) {
		$extensions = [];

		foreach ( $handles as $handle => $options ) {
			$options = wp_parse_args(
				$options,
				[
					'capability' => '',
					'surfaces'   => [ 'dashboard' ],
				]
			);

			if ( ! in_array( 'dashboard', (array) $options['surfaces'], true )
				|| ( $options['capability'] && ! current_user_can( $options['capability'] ) ) ) {
				continue;
			}

			$missing = self::find_missing_script( $handle );

			// WordPress leaves out a script when anything it needs is missing,
			// which would take the loader, and the editor, with it.
			if ( $missing ) {
				_doing_it_wrong(
					__METHOD__,
					esc_html(
						sprintf(
							/* translators: 1: script handle, 2: script handle */
							__( 'The add-on script %1$s was left out, because %2$s is not registered. Register scripts on init.', 'pressprimer-assignment' ),
							$handle,
							$missing
						)
					),
					'3.0.0'
				);
				continue;
			}

			$extensions[] = $handle;
		}

		return $extensions;
	}

	/**
	 * Find a script that isn't registered among a script and all it needs
	 *
	 * @since 3.0.0
	 *
	 * @param string   $handle  Script handle.
	 * @param string[] $checked Handles checked already.
	 * @return string The first missing handle, or ''.
	 */
	private static function find_missing_script( $handle, $checked = [] ) {
		if ( in_array( $handle, $checked, true ) ) {
			return '';
		}

		if ( ! isset( wp_scripts()->registered[ $handle ] ) ) {
			return $handle;
		}

		$checked[] = $handle;

		foreach ( wp_scripts()->registered[ $handle ]->deps as $dependency ) {
			$missing = self::find_missing_script( $dependency, $checked );

			if ( $missing ) {
				return $missing;
			}
		}

		return '';
	}

	/**
	 * Get what the loader needs to add a script
	 *
	 * @since 3.0.0
	 *
	 * @param string $handle Script handle.
	 * @param string $domain Text domain, or empty for none.
	 * @param string $path   Path of the translation files.
	 * @return array Handle, src, styles and translations.
	 */
	private static function get_manifest_entry( $handle, $domain, $path ) {
		$styles = [];
		$style  = isset( wp_styles()->registered[ $handle ] ) ? wp_styles()->registered[ $handle ] : null;

		if ( $style && $style->src ) {
			$src = is_rtl() && 'replace' === wp_styles()->get_data( $handle, 'rtl' )
				? str_replace( '.css', '-rtl.css', $style->src )
				: $style->src;

			$styles[] = [
				'id'   => $handle . '-css',
				'href' => self::get_url( $src, $style->ver, wp_styles() ),
			];
		}

		$script = wp_scripts()->registered[ $handle ];

		return [
			'handle'       => $handle,
			'src'          => self::get_url( $script->src, $script->ver, wp_scripts() ),
			'styles'       => $styles,
			'translations' => $domain ? self::get_translations( $handle, $domain, (string) $path ) : null,
		];
	}

	/**
	 * Get a script's translations
	 *
	 * @since 3.0.0
	 *
	 * @param string $handle Script handle.
	 * @param string $domain Text domain.
	 * @param string $path   Path of the translation files.
	 * @return array|null Domain and data for setLocaleData(), or null for none.
	 */
	private static function get_translations( $handle, $domain, $path ) {
		$json = json_decode( (string) load_script_textdomain( $handle, $domain, $path ), true );

		if ( empty( $json['locale_data'] ) ) {
			return null;
		}

		return [
			'domain' => $domain,
			'data'   => isset( $json['locale_data'][ $domain ] ) ? $json['locale_data'][ $domain ] : $json['locale_data']['messages'],
		];
	}

	/**
	 * Get the address a registered file loads from
	 *
	 * @since 3.0.0
	 *
	 * @param string          $src          Registered source.
	 * @param string|bool     $version      Version, false for WordPress's own, or null for none.
	 * @param WP_Dependencies $dependencies wp_scripts() or wp_styles().
	 * @return string URL.
	 */
	private static function get_url( $src, $version, $dependencies ) {
		// A path is relative to the site, as WordPress's own files are.
		if ( ! preg_match( '#^(https?:)?//#', $src ) ) {
			$src = $dependencies->base_url . $src;
		}

		if ( false === $version ) {
			$version = $dependencies->default_version;
		}

		return $version ? add_query_arg( 'ver', $version, $src ) : $src;
	}

	/**
	 * Get a built script's dependencies and version
	 *
	 * @since 3.0.0
	 *
	 * @param string $name Entry name.
	 * @return array Dependencies and version.
	 */
	private static function get_asset( $name ) {
		$file = PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'build/' . $name . '.asset.php';

		return file_exists( $file )
			? require $file
			: [
				'dependencies' => [ 'wp-element', 'wp-i18n', 'wp-api-fetch', 'wp-url' ],
				'version'      => PRESSPRIMER_ASSIGNMENT_VERSION,
			];
	}
}
