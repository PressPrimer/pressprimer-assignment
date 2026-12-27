<?php
/**
 * LearnDash Integration
 *
 * Integrates PressPrimer Assignment with LearnDash LMS.
 * Adds meta boxes to lessons and topics for assignment attachment.
 * Handles completion tracking when assignments are graded as passed.
 *
 * @package PressPrimer_Assignment
 * @subpackage Integrations
 * @since 1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * LearnDash Integration class
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_LearnDash {

	/**
	 * Meta key for storing PPA assignment ID
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const META_KEY_ASSIGNMENT_ID = '_ppa_learndash_assignment_id';

	/**
	 * Supported post types for assignment attachment
	 *
	 * Only lessons and topics — courses are not supported.
	 *
	 * @since 1.0.0
	 * @var array
	 */
	private $supported_post_types = [
		'sfwd-lessons',
		'sfwd-topic',
	];

	/**
	 * Whether the assignment has already been rendered via the_content filter.
	 *
	 * Prevents double-rendering when the_content fires multiple times
	 * on the same page load.
	 *
	 * @since 1.0.0
	 * @var bool
	 */
	private $assignment_rendered = false;

	/**
	 * Per-request lock results, keyed by "user ID:assignment ID"
	 *
	 * @since 3.0.0
	 * @var array<string, array|null>
	 */
	private $locks = [];

	/**
	 * Initialize the integration
	 *
	 * @since 1.0.0
	 */
	public function init() {
		// Only initialize if LearnDash is active.
		if ( ! defined( 'LEARNDASH_VERSION' ) ) {
			return;
		}

		// Admin hooks.
		add_action( 'add_meta_boxes', [ $this, 'register_meta_boxes' ] );
		add_action( 'save_post', [ $this, 'save_meta_box' ], 10, 2 );

		// AJAX handler for classic editor assignment search.
		add_action( 'wp_ajax_pressprimer_assignment_search_assignments_learndash', [ $this, 'ajax_search_assignments' ] );

		// Gutenberg support - register meta on init AND rest_api_init for reliability.
		add_action( 'init', [ $this, 'register_meta_fields' ] );
		add_action( 'rest_api_init', [ $this, 'register_meta_fields' ] );
		add_action( 'enqueue_block_editor_assets', [ $this, 'enqueue_block_editor_assets' ] );

		// Block editor saves: refuse a link to someone else's assignment before anything is written.
		foreach ( $this->supported_post_types as $post_type ) {
			add_filter( "rest_pre_insert_{$post_type}", [ $this, 'check_rest_assignment_link' ], 10, 2 );
		}

		// Frontend hooks.
		add_filter( 'the_content', [ $this, 'maybe_display_assignment' ], 20 );
		add_filter( 'learndash_template_after_include_html', [ $this, 'append_assignment_to_modern_tabs' ], 10, 3 );
		add_filter( 'learndash_mark_complete', [ $this, 'maybe_hide_mark_complete' ], 10, 2 );

		// Lock an assignment until its lesson's topics are done, wherever it shows.
		add_filter( 'pressprimer_assignment_submission_lock', [ $this, 'filter_submission_lock' ], 10, 3 );

		// Completion tracking — mark LD content complete when assignment is passed.
		add_action( 'pressprimer_assignment_submission_passed', [ $this, 'handle_assignment_passed' ], 10, 2 );

		// Prevent lesson/topic completion when PPA assignment is attached and not passed.
		// The can-complete filter only runs in the classic layout without Focus Mode;
		// the process filter is the server-side gate every layout's form submits through.
		add_filter( 'learndash-lesson-can-complete', [ $this, 'maybe_prevent_lesson_completion' ], 10, 4 );
		add_filter( 'learndash_process_mark_complete', [ $this, 'maybe_block_mark_complete' ], 10, 3 );

		// REST API endpoints.
		add_action( 'rest_api_init', [ $this, 'register_rest_routes' ] );

		// Map LearnDash instructor capabilities.
		$this->map_instructor_capabilities();
		// Re-check on admin_init (priority 20) to survive LMS role resets.
		// Some LMS plugins may call remove_role() then add_role() during upgrades,
		// which wipes capabilities added by other plugins.
		add_action( 'admin_init', [ $this, 'ensure_instructor_capabilities' ], 20 );
		add_filter( 'pressprimer_assignment_user_has_teacher_capability', [ $this, 'check_instructor_capability' ], 10, 2 );
	}

	/**
	 * Register meta boxes for LearnDash post types
	 *
	 * Only registers for Classic Editor — Gutenberg uses the sidebar panel.
	 *
	 * @since 1.0.0
	 */
	public function register_meta_boxes() {
		// Don't register metabox if using block editor — we use the sidebar panel instead.
		$screen = get_current_screen();
		if ( $screen && method_exists( $screen, 'is_block_editor' ) && $screen->is_block_editor() ) {
			return;
		}

		foreach ( $this->supported_post_types as $post_type ) {
			add_meta_box(
				'ppa_learndash_assignment',
				__( 'PressPrimer Assignment', 'pressprimer-assignment' ),
				[ $this, 'render_meta_box' ],
				$post_type,
				'side',
				'high'
			);
		}
	}

	/**
	 * Render the meta box
	 *
	 * @since 1.0.0
	 *
	 * @param WP_Post $post Current post object.
	 */
	public function render_meta_box( $post ) {
		wp_nonce_field( 'pressprimer_assignment_learndash_meta_box', 'pressprimer_assignment_learndash_nonce' );

		$assignment_id = get_post_meta( $post->ID, self::META_KEY_ASSIGNMENT_ID, true );

		// Get assignment display label if one is selected.
		$assignment_display = '';
		if ( $assignment_id ) {
			$assignment         = PressPrimer_Assignment_Assignment::get( $assignment_id );
			$assignment_display = $assignment ? sprintf( '%d - %s', $assignment->id, $assignment->title ) : '';
		}
		?>
		<div class="ppa-learndash-meta-box">
			<p>
				<label for="ppa_assignment_search">
					<?php esc_html_e( 'Select Assignment:', 'pressprimer-assignment' ); ?>
				</label>
			</p>
			<div class="ppa-assignment-selector">
				<input
					type="text"
					id="ppa_assignment_search"
					class="ppa-assignment-search widefat"
					placeholder="<?php esc_attr_e( 'Click to browse or type to search...', 'pressprimer-assignment' ); ?>"
					value="<?php echo esc_attr( $assignment_display ); ?>"
					autocomplete="off"
					<?php echo esc_attr( $assignment_id ? 'readonly' : '' ); ?>
				/>
				<input
					type="hidden"
					id="ppa_assignment_id"
					name="pressprimer_assignment_id"
					value="<?php echo esc_attr( $assignment_id ); ?>"
				/>
				<div id="ppa_assignment_results" class="ppa-assignment-results ppa-hidden"></div>
				<?php if ( $assignment_id ) : ?>
					<button type="button" class="ppa-remove-assignment button-link" aria-label="<?php esc_attr_e( 'Remove assignment', 'pressprimer-assignment' ); ?>" title="<?php esc_attr_e( 'Remove assignment', 'pressprimer-assignment' ); ?>">
						<span class="dashicons dashicons-no-alt"></span>
					</button>
				<?php endif; ?>
			</div>

			<p class="description ppa-meta-box-description">
				<?php esc_html_e( 'The assignment will appear at the end of this content. Users must pass to mark it complete.', 'pressprimer-assignment' ); ?>
			</p>
		</div>

		<?php
		$this->enqueue_meta_box_assets();
	}

	/**
	 * Enqueue meta box styles and scripts
	 *
	 * Uses wp_add_inline_style and wp_add_inline_script per WordPress.org guidelines.
	 *
	 * @since 1.0.0
	 */
	private function enqueue_meta_box_assets() {
		// Ensure admin scripts are enqueued.
		wp_enqueue_style(
			'ppa-admin',
			PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/css/admin.css',
			[],
			PRESSPRIMER_ASSIGNMENT_VERSION
		);

		wp_enqueue_script(
			'ppa-admin',
			PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/js/admin.js',
			[ 'jquery' ],
			PRESSPRIMER_ASSIGNMENT_VERSION,
			true
		);

		// Localize script data.
		wp_localize_script(
			'ppa-admin',
			'pressprimerAssignmentLearnDash',
			[
				'nonce'   => wp_create_nonce( 'pressprimer_assignment_learndash_search' ),
				'strings' => [
					'noAssignmentsFound' => __( 'No assignments found', 'pressprimer-assignment' ),
					'removeAssignment'   => __( 'Remove assignment', 'pressprimer-assignment' ),
				],
			]
		);

		// Meta box styles.
		$inline_css = '
			.ppa-learndash-meta-box .ppa-assignment-selector {
				position: relative;
				display: flex;
				align-items: center;
				gap: 4px;
			}
			.ppa-learndash-meta-box .ppa-assignment-search {
				flex: 1;
			}
			.ppa-learndash-meta-box .ppa-assignment-search[readonly] {
				background: #f0f6fc;
				cursor: default;
			}
			.ppa-learndash-meta-box .ppa-assignment-results {
				position: absolute;
				top: 100%;
				left: 0;
				right: 30px;
				background: #fff;
				border: 1px solid #ddd;
				border-top: none;
				max-height: 250px;
				overflow-y: auto;
				z-index: 1000;
				box-shadow: 0 2px 4px rgba(0,0,0,0.1);
			}
			.ppa-learndash-meta-box .ppa-assignment-result-item {
				padding: 8px 12px;
				cursor: pointer;
				border-bottom: 1px solid #f0f0f0;
			}
			.ppa-learndash-meta-box .ppa-assignment-result-item:hover {
				background: #f0f0f0;
			}
			.ppa-learndash-meta-box .ppa-assignment-result-item:last-child {
				border-bottom: none;
			}
			.ppa-learndash-meta-box .ppa-remove-assignment {
				color: #d63638;
				text-decoration: none;
				padding: 4px;
				border: none;
				background: none;
				cursor: pointer;
				display: flex;
				align-items: center;
			}
			.ppa-learndash-meta-box .ppa-remove-assignment:hover {
				color: #b32d2e;
			}
			.ppa-learndash-meta-box .ppa-no-results {
				padding: 12px;
				color: #666;
				font-style: italic;
			}
			.ppa-learndash-meta-box .ppa-assignment-result-item .ppa-assignment-id {
				color: #666;
				font-weight: 600;
				margin-right: 4px;
			}
		';
		wp_add_inline_style( 'ppa-admin', $inline_css );

		// Meta box script.
		$inline_script = 'jQuery(document).ready(function($) {' .
			'var config = window.pressprimerAssignmentLearnDash || {};' .
			'var nonce = config.nonce || "";' .
			'var strings = config.strings || {};' .
			'var searchTimeout;' .
			'var $search = $("#ppa_assignment_search");' .
			'var $results = $("#ppa_assignment_results");' .
			'var $assignmentId = $("#ppa_assignment_id");' .
			'var $removeBtn = $(".ppa-remove-assignment");' .
			'function formatAssignment(item) {' .
				'return \'<div class="ppa-assignment-result-item" data-id="\' + item.id + \'" data-title="\' + $("<div/>").text(item.title).html() + \'">\' +' .
					'\'<span class="ppa-assignment-id">\' + item.id + \'</span> - \' + $("<div/>").text(item.title).html() +' .
					'\'</div>\';' .
			'}' .
			'$search.on("focus", function() {' .
				'if ($assignmentId.val()) { return; }' .
				'$.ajax({' .
					'url: ajaxurl,' .
					'type: "POST",' .
					'data: {' .
						'action: "pressprimer_assignment_search_assignments_learndash",' .
						'nonce: nonce,' .
						'recent: 1' .
					'},' .
					'success: function(response) {' .
						'if (response.success && response.data.assignments.length > 0) {' .
							'var html = "";' .
							'response.data.assignments.forEach(function(item) {' .
								'html += formatAssignment(item);' .
							'});' .
							'$results.html(html).show();' .
						'}' .
					'}' .
				'});' .
			'});' .
			'$search.on("input", function() {' .
				'var query = $(this).val();' .
				'clearTimeout(searchTimeout);' .
				'if (query.length < 2) {' .
					'$search.trigger("focus");' .
					'return;' .
				'}' .
				'searchTimeout = setTimeout(function() {' .
					'$.ajax({' .
						'url: ajaxurl,' .
						'type: "POST",' .
						'data: {' .
							'action: "pressprimer_assignment_search_assignments_learndash",' .
							'nonce: nonce,' .
							'search: query' .
						'},' .
						'success: function(response) {' .
							'if (response.success && response.data.assignments.length > 0) {' .
								'var html = "";' .
								'response.data.assignments.forEach(function(item) {' .
									'html += formatAssignment(item);' .
								'});' .
								'$results.html(html).show();' .
							'} else {' .
								'$results.html(\'<div class="ppa-no-results">\' + strings.noAssignmentsFound + \'</div>\').show();' .
							'}' .
						'}' .
					'});' .
				'}, 300);' .
			'});' .
			'$results.on("click", ".ppa-assignment-result-item", function() {' .
				'var $item = $(this);' .
				'var id = $item.data("id");' .
				'var title = $item.data("title");' .
				'var display = id + " - " + title;' .
				'$assignmentId.val(id);' .
				'$search.val(display).attr("readonly", true);' .
				'$results.hide();' .
				'if (!$removeBtn.length) {' .
					'$search.after(\'<button type="button" class="ppa-remove-assignment button-link" aria-label="\' + strings.removeAssignment + \'" title="\' + strings.removeAssignment + \'"><span class="dashicons dashicons-no-alt"></span></button>\');' .
					'$removeBtn = $(".ppa-remove-assignment");' .
				'}' .
			'});' .
			'$(document).on("click", ".ppa-remove-assignment", function() {' .
				'$assignmentId.val("");' .
				'$search.val("").removeAttr("readonly");' .
				'$(this).remove();' .
				'$removeBtn = $();' .
			'});' .
			'$(document).on("click", function(e) {' .
				'if (!$(e.target).closest(".ppa-assignment-selector").length) {' .
					'$results.hide();' .
				'}' .
			'});' .
		'});';
		wp_add_inline_script( 'ppa-admin', $inline_script );
	}

	/**
	 * Save meta box data
	 *
	 * @since 1.0.0
	 *
	 * @param int     $post_id Post ID.
	 * @param WP_Post $post    Post object.
	 */
	public function save_meta_box( $post_id, $post ) {
		// Verify nonce.
		if ( ! isset( $_POST['pressprimer_assignment_learndash_nonce'] )
			|| ! wp_verify_nonce(
				sanitize_text_field( wp_unslash( $_POST['pressprimer_assignment_learndash_nonce'] ) ),
				'pressprimer_assignment_learndash_meta_box'
			)
		) {
			return;
		}

		// Check autosave.
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}

		// Check permissions.
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		// Check post type.
		if ( ! in_array( $post->post_type, $this->supported_post_types, true ) ) {
			return;
		}

		// Save assignment ID.
		$assignment_id = isset( $_POST['pressprimer_assignment_id'] ) ? absint( wp_unslash( $_POST['pressprimer_assignment_id'] ) ) : 0;
		$current_id    = absint( get_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID, true ) );

		// Teachers link only their own assignments; an existing link stays.
		if ( PressPrimer_Assignment_Access_Service::can_link_assignment( $assignment_id, $current_id, get_current_user_id() ) ) {
			if ( $assignment_id ) {
				update_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID, $assignment_id );
			} else {
				delete_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID );
			}
		}
	}

	/**
	 * Register meta fields for Gutenberg
	 *
	 * Uses both register_post_meta (for standard WP handling) and register_rest_field
	 * (for compatibility with custom REST controllers like LearnDash uses).
	 *
	 * @since 1.0.0
	 */
	public function register_meta_fields() {
		foreach ( $this->supported_post_types as $post_type ) {
			// Standard meta registration.
			register_post_meta(
				$post_type,
				self::META_KEY_ASSIGNMENT_ID,
				[
					'type'              => 'integer',
					'single'            => true,
					'show_in_rest'      => true,
					'sanitize_callback' => 'absint',
					'auth_callback'     => function () {
						return current_user_can( 'edit_posts' );
					},
				]
			);

			// Also register as REST field for LearnDash custom REST controller compatibility.
			register_rest_field(
				$post_type,
				'pressprimer_assignment_id',
				[
					'get_callback'    => function ( $post ) {
						return absint( get_post_meta( $post['id'], self::META_KEY_ASSIGNMENT_ID, true ) );
					},
					'update_callback' => function ( $value, $post ) {
						if ( ! current_user_can( 'edit_post', $post->ID ) ) {
							return new WP_Error(
								'rest_forbidden',
								__( 'You do not have permission to edit this post.', 'pressprimer-assignment' ),
								[ 'status' => 403 ]
							);
						}
						$value = absint( $value );

						// Teachers link only their own assignments; an existing link stays.
						$current_id = absint( get_post_meta( $post->ID, self::META_KEY_ASSIGNMENT_ID, true ) );
						if ( ! PressPrimer_Assignment_Access_Service::can_link_assignment( $value, $current_id, get_current_user_id() ) ) {
							return new WP_Error(
								'ppa_cannot_link_assignment',
								__( 'You can\'t attach this assignment.', 'pressprimer-assignment' ),
								[ 'status' => 403 ]
							);
						}

						if ( $value > 0 ) {
							update_post_meta( $post->ID, self::META_KEY_ASSIGNMENT_ID, $value );
						} else {
							delete_post_meta( $post->ID, self::META_KEY_ASSIGNMENT_ID );
						}
						return true;
					},
					'schema'          => [
						'type'        => 'integer',
						'description' => __( 'PressPrimer Assignment ID', 'pressprimer-assignment' ),
						'context'     => [ 'view', 'edit' ],
					],
				]
			);
		}
	}

	/**
	 * Refuse a block editor save that links someone else's assignment
	 *
	 * Runs before the post, its meta or its REST fields are written, so a
	 * refused link changes nothing. Checks both ways the editor sends the
	 * link: the registered meta and the `pressprimer_assignment_id` field.
	 *
	 * @since 3.0.0
	 *
	 * @param stdClass|WP_Error $prepared_post The post about to be saved.
	 * @param WP_REST_Request   $request       The request.
	 * @return stdClass|WP_Error The post, or an error when the link isn't allowed.
	 */
	public function check_rest_assignment_link( $prepared_post, $request ) {
		if ( is_wp_error( $prepared_post ) ) {
			return $prepared_post;
		}

		$requested = [];
		$meta      = $request->get_param( 'meta' );

		if ( is_array( $meta ) && array_key_exists( self::META_KEY_ASSIGNMENT_ID, $meta ) ) {
			$requested[] = absint( $meta[ self::META_KEY_ASSIGNMENT_ID ] );
		}

		if ( null !== $request->get_param( 'pressprimer_assignment_id' ) ) {
			$requested[] = absint( $request->get_param( 'pressprimer_assignment_id' ) );
		}

		$current_id = empty( $prepared_post->ID ) ? 0 : absint( get_post_meta( $prepared_post->ID, self::META_KEY_ASSIGNMENT_ID, true ) );

		foreach ( $requested as $assignment_id ) {
			if ( ! PressPrimer_Assignment_Access_Service::can_link_assignment( $assignment_id, $current_id, get_current_user_id() ) ) {
				return new WP_Error(
					'ppa_cannot_link_assignment',
					__( 'You can\'t attach this assignment.', 'pressprimer-assignment' ),
					[ 'status' => 403 ]
				);
			}
		}

		return $prepared_post;
	}

	/**
	 * Enqueue block editor assets
	 *
	 * @since 1.0.0
	 */
	public function enqueue_block_editor_assets() {
		$screen = get_current_screen();

		if ( ! $screen || ! in_array( $screen->post_type, $this->supported_post_types, true ) ) {
			return;
		}

		wp_enqueue_script(
			'ppa-learndash-editor',
			PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/js/learndash-editor.js',
			[ 'wp-plugins', 'wp-edit-post', 'wp-editor', 'wp-element', 'wp-components', 'wp-data', 'wp-api-fetch', 'wp-i18n' ],
			PRESSPRIMER_ASSIGNMENT_VERSION,
			true
		);
		wp_set_script_translations( 'ppa-learndash-editor', 'pressprimer-assignment', PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'languages' );

		wp_localize_script(
			'ppa-learndash-editor',
			'pressprimerAssignmentLearnDash',
			[
				'metaKeyAssignmentId' => self::META_KEY_ASSIGNMENT_ID,
				'postType'            => $screen->post_type,
				'restNonce'           => wp_create_nonce( 'wp_rest' ),
				'strings'             => [
					'panelTitle'        => __( 'PressPrimer Assignment', 'pressprimer-assignment' ),
					'selectAssignment'  => __( 'Select Assignment', 'pressprimer-assignment' ),
					'searchPlaceholder' => __( 'Search for an assignment...', 'pressprimer-assignment' ),
					'noAssignment'      => __( 'No assignment selected', 'pressprimer-assignment' ),
					'assignmentHelp'    => __( 'The assignment will appear at the end of this content. Users must pass to mark it complete.', 'pressprimer-assignment' ),
				],
			]
		);
	}

	/**
	 * Maybe display assignment in content
	 *
	 * Appends the assignment shortcode after LearnDash lesson/topic content.
	 *
	 * @since 1.0.0
	 *
	 * @param string $content Post content.
	 * @return string Modified content.
	 */
	public function maybe_display_assignment( $content ) {
		// Only on singular LearnDash lessons and topics.
		if ( ! is_singular( [ 'sfwd-lessons', 'sfwd-topic' ] ) ) {
			return $content;
		}

		// Excerpt-building and <head>/footer passes aren't the page body —
		// rendering there would consume the once-per-page guard below.
		if ( PressPrimer_Assignment_Content_Utils::is_non_body_content_pass() ) {
			return $content;
		}

		// LearnDash's Modern UI discards the content it's handed and runs
		// the_content again from its own view models — on a topic page, for the
		// parent lesson too — so the assignment is added after the step's
		// content tabs instead. See append_assignment_to_modern_tabs().
		if ( $this->is_modern_learndash_view() ) {
			return $content;
		}

		// Prevent double-rendering (the_content can fire multiple times).
		if ( $this->assignment_rendered ) {
			return $content;
		}

		return $content . $this->get_assignment_html( get_the_ID() );
	}

	/**
	 * Append the assignment after the content tabs on Modern UI pages
	 *
	 * @since 2.2.4
	 *
	 * @param string $html Markup LearnDash outputs after the template.
	 * @param array  $args Template arguments.
	 * @param string $name Template name.
	 * @return string Modified markup.
	 */
	public function append_assignment_to_modern_tabs( $html, $args, $name ) {
		unset( $args );

		if ( 'modern/components/tabs' !== $name
			|| $this->assignment_rendered
			|| ! is_singular( [ 'sfwd-lessons', 'sfwd-topic' ] )
			|| ! $this->is_modern_learndash_view()
		) {
			return $html;
		}

		return $html . $this->get_assignment_html( get_queried_object_id() );
	}

	/**
	 * Build the assignment markup for a lesson or topic
	 *
	 * The shortcode applies the submission lock, as on any other page.
	 *
	 * @since 2.2.4 Extracted from maybe_display_assignment().
	 *
	 * @param int $post_id Lesson or topic ID.
	 * @return string Assignment markup, or '' when none is attached.
	 */
	private function get_assignment_html( $post_id ) {
		$assignment_id = get_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID, true );

		if ( ! $assignment_id ) {
			return '';
		}

		// Treat a stale mapping (assignment row was deleted) as no
		// mapping at all. Otherwise we'd render "Assignment not found."
		// to students on a lesson the admin believes is unmapped — the
		// metabox shows blank in that scenario because the lookup
		// already returns null.
		$assignment = PressPrimer_Assignment_Assignment::get( $assignment_id );
		if ( ! $assignment ) {
			return '';
		}

		// Mark as rendered before processing.
		$this->assignment_rendered = true;

		// Render assignment shortcode.
		$assignment_shortcode = sprintf(
			'[pressprimer_assignment id="%d"]',
			absint( $assignment_id )
		);

		return do_shortcode( $assignment_shortcode );
	}

	/**
	 * Check whether the current lesson or topic uses LearnDash's Modern UI
	 *
	 * The Modern UI ("Course Page" under Settings > General > Appearance >
	 * Modern UI) only applies with the LearnDash 3.0 template active.
	 *
	 * @since 2.2.4
	 *
	 * @return bool True when the Modern UI templates render this page.
	 */
	private function is_modern_learndash_view() {
		if ( ! class_exists( '\LearnDash\Core\Themes\LD30\Modern\Features' )
			|| ! class_exists( 'LearnDash_Theme_Register' )
			|| ! class_exists( 'LDLMS_Post_Types' )
		) {
			return false;
		}

		if ( 'ld30' !== LearnDash_Theme_Register::get_active_theme_key() ) {
			return false;
		}

		$view = is_singular( 'sfwd-topic' ) ? LDLMS_Post_Types::TOPIC : LDLMS_Post_Types::LESSON;

		return \LearnDash\Core\Themes\LD30\Modern\Features::enabled_for_view( $view );
	}

	/**
	 * Maybe hide Mark Complete button
	 *
	 * Hides the LearnDash Mark Complete button when an assignment is attached
	 * but the user has not yet passed it. Every LearnDash layout (classic,
	 * Focus Mode, and the modern design) builds the button through
	 * learndash_mark_complete(); the modern design shows its own disabled
	 * placeholder when the HTML comes back empty.
	 *
	 * @since 1.0.0
	 * @since 2.2.4 Hooked to learndash_mark_complete, which receives the post.
	 *
	 * @param string      $button Mark Complete form HTML.
	 * @param WP_Post|int $post   Lesson or topic being displayed.
	 * @return string Modified button HTML.
	 */
	public function maybe_hide_mark_complete( $button, $post ) {
		if ( empty( $post ) ) {
			return $button;
		}

		$post_id   = is_object( $post ) ? $post->ID : absint( $post );
		$post_type = get_post_type( $post_id );

		// Only hide for lessons and topics.
		if ( ! in_array( $post_type, [ 'sfwd-lessons', 'sfwd-topic' ], true ) ) {
			return $button;
		}

		// Check if an assignment is mapped.
		$assignment_id = get_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID, true );

		if ( ! $assignment_id ) {
			return $button;
		}

		// Stale mapping (assignment row was deleted) — treat as no
		// mapping so the lesson doesn't become permanently
		// uncompletable through a button that can never re-show.
		if ( ! PressPrimer_Assignment_Assignment::get( $assignment_id ) ) {
			return $button;
		}

		// If the user has already passed the assignment, show the Mark Complete button.
		$user_id = get_current_user_id();
		if ( $user_id && $this->has_user_passed_assignment( $user_id, $assignment_id ) ) {
			return $button;
		}

		// Assignment attached but not yet passed — hide the button.
		return '';
	}

	/**
	 * Lock an assignment while its LearnDash lesson has unfinished topics
	 *
	 * Locked only when every lesson the learner can access that uses the
	 * assignment still has unfinished topics: one open path is enough. Not
	 * locked for users LearnDash lets bypass course progression, or when the
	 * learner can't access any course using the assignment, because then it
	 * reached them another way (a group distribution, a plain page).
	 *
	 * @since 3.0.0
	 *
	 * @param array|null                        $lock       Lock set so far.
	 * @param PressPrimer_Assignment_Assignment $assignment The assignment.
	 * @param int                               $user_id    The user.
	 * @return array|null The lock, or null for none.
	 */
	public function filter_submission_lock( $lock, $assignment, $user_id ) {
		if ( null !== $lock || ! $user_id ) {
			return $lock;
		}

		$key = $user_id . ':' . $assignment->id;

		if ( ! array_key_exists( $key, $this->locks ) ) {
			$this->locks[ $key ] = $this->get_topic_lock( $assignment->id, $user_id );
		}

		return $this->locks[ $key ];
	}

	/**
	 * Work out the topic lock for a user
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id Assignment ID.
	 * @param int $user_id       User ID.
	 * @return array|null The lock, or null for none.
	 */
	private function get_topic_lock( $assignment_id, $user_id ) {
		$posts = $this->get_learndash_posts_for_assignment( $assignment_id );

		if ( empty( $posts ) || learndash_can_user_bypass( $user_id, 'learndash_course_progression' ) ) {
			return null;
		}

		// Locked lesson ID => the course it's taken in.
		$locked = [];

		foreach ( $posts as $post ) {
			// Primary and shared-step courses; the IDs are the keys.
			foreach ( array_keys( learndash_get_courses_for_step( $post->ID, true ) ) as $course_id ) {
				if ( ! sfwd_lms_has_access( $course_id, $user_id ) ) {
					continue;
				}

				// A topic has no topics of its own to finish.
				if ( 'sfwd-topic' === $post->post_type || $this->are_lesson_topics_complete( $post->ID, $user_id, $course_id ) ) {
					return null;
				}

				if ( ! isset( $locked[ $post->ID ] ) ) {
					$locked[ $post->ID ] = $course_id;
				}
			}
		}

		if ( empty( $locked ) ) {
			return null;
		}

		// On the lesson itself a link would lead to the page being viewed.
		$on_lesson = isset( $locked[ get_queried_object_id() ] );
		$lesson_id = array_key_first( $locked );

		$message = get_option( 'pressprimer_assignment_learndash_restriction_message', '' );
		if ( empty( $message ) ) {
			$message = $on_lesson
				? __( 'Complete all topics in this lesson to unlock the assignment.', 'pressprimer-assignment' )
				: __( 'Complete all topics in the lesson to unlock the assignment.', 'pressprimer-assignment' );
		}

		return [
			'code'         => 'learndash_topics_incomplete',
			'title'        => '',
			'message'      => $message,
			'unlock_url'   => $on_lesson ? '' : learndash_get_step_permalink( $lesson_id, $locked[ $lesson_id ] ),
			'unlock_label' => __( 'Go to the lesson', 'pressprimer-assignment' ),
		];
	}

	/**
	 * Handle assignment passed event
	 *
	 * When a student passes an assignment, find all LearnDash content
	 * that uses this assignment and mark it complete.
	 *
	 * @since 1.0.0
	 *
	 * @param int        $submission_id The submission ID.
	 * @param float|null $score         The score, or null for a qualitative grade.
	 */
	public function handle_assignment_passed( $submission_id, $score ) {
		$submission = PressPrimer_Assignment_Submission::get( $submission_id );

		if ( ! $submission || ! $submission->user_id ) {
			return;
		}

		// Find LearnDash content that uses this assignment.
		$ld_posts = $this->get_learndash_posts_for_assignment( $submission->assignment_id );

		foreach ( $ld_posts as $ld_post ) {
			$this->mark_learndash_complete( $ld_post->ID, $submission->user_id );
		}
	}

	/**
	 * Get LearnDash posts that use a specific assignment
	 *
	 * @since 1.0.0
	 *
	 * @param int $assignment_id Assignment ID.
	 * @return array Array of post objects.
	 */
	private function get_learndash_posts_for_assignment( $assignment_id ) {
		$args = [
			'post_type'      => $this->supported_post_types,
			'posts_per_page' => -1,
			'meta_query'     => [ // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Required for LD integration.
				[
					'key'   => self::META_KEY_ASSIGNMENT_ID,
					'value' => $assignment_id,
				],
			],
		];

		return get_posts( $args );
	}

	/**
	 * Mark LearnDash content as complete
	 *
	 * @since 1.0.0
	 *
	 * @param int $post_id LearnDash post ID.
	 * @param int $user_id User ID.
	 */
	private function mark_learndash_complete( $post_id, $user_id ) {
		$course_id = $this->get_course_id_for_post( $post_id );

		if ( ! $course_id ) {
			return;
		}

		if ( function_exists( 'learndash_process_mark_complete' ) ) {
			learndash_process_mark_complete( $user_id, $post_id, false, $course_id );
		}
	}

	/**
	 * Prevent lesson/topic completion when an assignment is attached and not passed
	 *
	 * This filter blocks LearnDash from marking a lesson or topic complete
	 * if it has a PPA assignment attached that the user hasn't passed yet.
	 *
	 * @since 1.0.0
	 *
	 * @param bool $can_complete Whether the user can complete.
	 * @param int  $post_id      The lesson or topic ID.
	 * @param int  $course_id    The course ID.
	 * @param int  $user_id      The user ID.
	 * @return bool Modified can_complete value.
	 */
	public function maybe_prevent_lesson_completion( $can_complete, $post_id, $course_id, $user_id ) {
		if ( ! $can_complete ) {
			return false;
		}

		// Check if this lesson/topic has a PPA assignment attached.
		$assignment_id = get_post_meta( $post_id, self::META_KEY_ASSIGNMENT_ID, true );

		if ( ! $assignment_id ) {
			return $can_complete;
		}

		// Stale mapping (assignment row was deleted) — treat as no
		// mapping so the lesson remains completable.
		if ( ! PressPrimer_Assignment_Assignment::get( $assignment_id ) ) {
			return $can_complete;
		}

		// Check if the user has passed the assignment.
		if ( $this->has_user_passed_assignment( $user_id, $assignment_id ) ) {
			return $can_complete;
		}

		// Block completion — user hasn't passed the assignment yet.
		return false;
	}

	/**
	 * Block Mark Complete submissions when an attached assignment is not passed
	 *
	 * The Mark Complete form posts straight to learndash_process_mark_complete(),
	 * which never consults the can-complete filter above, so a visible button
	 * would complete the lesson. Our own pass-triggered completion still goes
	 * through: the submission is saved as passed before that action fires.
	 *
	 * @since 2.2.4
	 *
	 * @param bool    $process_completion Whether LearnDash should mark the step complete.
	 * @param WP_Post $post               The lesson or topic being completed.
	 * @param WP_User $current_user       The user being marked complete.
	 * @return bool Modified value.
	 */
	public function maybe_block_mark_complete( $process_completion, $post, $current_user ) {
		if ( ! $process_completion || ! $post || ! $current_user ) {
			return $process_completion;
		}

		if ( ! in_array( $post->post_type, $this->supported_post_types, true ) ) {
			return $process_completion;
		}

		return $this->maybe_prevent_lesson_completion( true, $post->ID, 0, $current_user->ID );
	}

	/**
	 * Check if a user has passed a specific assignment
	 *
	 * @since 1.0.0
	 *
	 * @param int $user_id       User ID.
	 * @param int $assignment_id Assignment ID.
	 * @return bool True if user has passed.
	 */
	private function has_user_passed_assignment( $user_id, $assignment_id ) {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Dynamic user/assignment check, not suitable for caching.
		$passed = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND assignment_id = %d AND passed = 1 LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name is safe (wpdb prefix + constant).
				$user_id,
				$assignment_id
			)
		);

		return (int) $passed > 0;
	}

	/**
	 * Get course ID for a LearnDash post
	 *
	 * @since 1.0.0
	 *
	 * @param int $post_id Post ID.
	 * @return int|null Course ID or null.
	 */
	private function get_course_id_for_post( $post_id ) {
		// Get course ID from post meta (LearnDash stores this).
		$course_id = get_post_meta( $post_id, 'course_id', true );

		if ( $course_id ) {
			return (int) $course_id;
		}

		// Try LearnDash function.
		if ( function_exists( 'learndash_get_course_id' ) ) {
			return learndash_get_course_id( $post_id );
		}

		return null;
	}

	/**
	 * Check if a user has completed all topics in a lesson
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Takes the user and the course.
	 *
	 * @param int $lesson_id Lesson ID.
	 * @param int $user_id   User ID.
	 * @param int $course_id Course the lesson is taken in.
	 * @return bool True if all topics are complete or no topics exist.
	 */
	private function are_lesson_topics_complete( $lesson_id, $user_id, $course_id ) {
		foreach ( $this->get_lesson_topics( $lesson_id, $course_id ) as $topic_id ) {
			if ( ! learndash_is_topic_complete( $user_id, $topic_id, $course_id ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * Get topics for a lesson
	 *
	 * @since 1.0.0
	 *
	 * @param int $lesson_id Lesson ID.
	 * @param int $course_id Course ID.
	 * @return array Array of topic IDs.
	 */
	private function get_lesson_topics( $lesson_id, $course_id ) {
		if ( function_exists( 'learndash_get_topic_list' ) ) {
			$topics = learndash_get_topic_list( $lesson_id, $course_id );

			if ( is_array( $topics ) ) {
				return wp_list_pluck( $topics, 'ID' );
			}
		}

		return [];
	}

	/**
	 * AJAX handler for searching assignments (classic editor)
	 *
	 * @since 1.0.0
	 */
	public function ajax_search_assignments() {
		// Verify nonce.
		if ( ! check_ajax_referer( 'pressprimer_assignment_learndash_search', 'nonce', false ) ) {
			wp_send_json_error( [ 'message' => __( 'Security check failed.', 'pressprimer-assignment' ) ] );
		}

		// Check permissions.
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_send_json_error( [ 'message' => __( 'Permission denied.', 'pressprimer-assignment' ) ] );
		}

		global $wpdb;
		$table = $wpdb->prefix . 'ppa_assignments';

		// Check if requesting recent assignments.
		$recent = isset( $_POST['recent'] ) && rest_sanitize_boolean( wp_unslash( $_POST['recent'] ) ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Nonce verified above.

		if ( $recent ) {
			$user_id = get_current_user_id();
			// Own assignments, or all for manage_all users (access rule).
			$assignments = PressPrimer_Assignment_Assignment::find_for_lms_picker( $user_id );

			wp_send_json_success( [ 'assignments' => $assignments ] );
			return;
		}

		$search = isset( $_POST['search'] ) ? sanitize_text_field( wp_unslash( $_POST['search'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- Nonce verified above.

		if ( strlen( $search ) < 2 ) {
			wp_send_json_success( [ 'assignments' => [] ] );
		}

		$assignments = PressPrimer_Assignment_Assignment::find_for_lms_picker( get_current_user_id(), $search );

		wp_send_json_success( [ 'assignments' => $assignments ] );
	}

	/**
	 * Map LearnDash Group Leader role to PPA teacher capabilities
	 *
	 * Grants own-tier assignment management capabilities to the group_leader
	 * role so instructors can create and manage their own assignments.
	 * Matches the Quiz pattern of granting _own capabilities, not _all.
	 *
	 * @since 1.0.0
	 */
	private function map_instructor_capabilities() {
		$group_leader = get_role( 'group_leader' );

		if ( ! $group_leader ) {
			return;
		}

		$needs_update = false;

		// Check if legacy manage_all needs removing.
		if ( $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			$needs_update = true;
		}

		// Check if own-tier capabilities need granting.
		if ( ! $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN )
			|| ! $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_VIEW_REPORTS ) ) {
			$needs_update = true;
		}

		if ( ! $needs_update ) {
			return;
		}

		// Remove legacy manage_all if previously granted (from <= 1.0.0).
		if ( $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			$group_leader->remove_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL );
		}

		// Grant own-tier capabilities (matching Quiz's pattern).
		$group_leader->add_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN );
		$group_leader->add_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_VIEW_REPORTS );
	}

	/**
	 * Ensure instructor capabilities survive LMS role resets
	 *
	 * Some LMS plugins may call remove_role() then add_role() during
	 * upgrades, which wipes capabilities added by other plugins.
	 * This method re-adds our capabilities after any upgrader runs.
	 *
	 * @since 1.0.0
	 */
	public function ensure_instructor_capabilities() {
		$group_leader = get_role( 'group_leader' );

		if ( ! $group_leader ) {
			return;
		}

		if ( ! $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN ) ) {
			$group_leader->add_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN );
		}

		if ( ! $group_leader->has_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_VIEW_REPORTS ) ) {
			$group_leader->add_cap( PressPrimer_Assignment_Capabilities::PPA_CAP_VIEW_REPORTS );
		}
	}

	/**
	 * Check if user is a LearnDash Group Leader
	 *
	 * @since 1.0.0
	 *
	 * @param bool $has_capability Whether user has teacher capability.
	 * @param int  $user_id        User ID.
	 * @return bool Modified capability.
	 */
	public function check_instructor_capability( $has_capability, $user_id ) {
		if ( $has_capability ) {
			return $has_capability;
		}

		// Check if user is a LearnDash Group Leader.
		$user = get_userdata( $user_id );
		if ( $user && in_array( 'group_leader', (array) $user->roles, true ) ) {
			return true;
		}

		return $has_capability;
	}

	/**
	 * Register REST routes
	 *
	 * @since 1.0.0
	 */
	public function register_rest_routes() {
		register_rest_route(
			'ppa/v1',
			'/learndash/assignments/search',
			[
				'methods'             => 'GET',
				'callback'            => [ $this, 'rest_search_assignments' ],
				'permission_callback' => function () {
					return current_user_can( 'edit_posts' );
				},
				'args'                => [
					'search' => [
						'required'          => false,
						'sanitize_callback' => 'sanitize_text_field',
					],
					'recent' => [
						'required'          => false,
						'sanitize_callback' => 'absint',
					],
				],
			]
		);

		register_rest_route(
			'ppa/v1',
			'/learndash/status',
			[
				'methods'             => 'GET',
				'callback'            => [ $this, 'rest_get_status' ],
				'permission_callback' => function () {
					return current_user_can( 'manage_options' );
				},
			]
		);

		register_rest_route(
			'ppa/v1',
			'/learndash/settings',
			[
				'methods'             => 'POST',
				'callback'            => [ $this, 'rest_save_settings' ],
				'permission_callback' => function () {
					return current_user_can( 'manage_options' );
				},
			]
		);
	}

	/**
	 * REST endpoint: Search assignments
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Request object.
	 * @return WP_REST_Response Response object.
	 */
	public function rest_search_assignments( $request ) {
		$recent = $request->get_param( 'recent' );

		if ( $recent ) {
			$user_id = get_current_user_id();
			// Own assignments, or all for manage_all users (access rule).
			$assignments = PressPrimer_Assignment_Assignment::find_for_lms_picker( $user_id );

			return new WP_REST_Response(
				[
					'success'     => true,
					'assignments' => $assignments,
				]
			);
		}

		$search = $request->get_param( 'search' );

		if ( empty( $search ) || strlen( $search ) < 2 ) {
			return new WP_REST_Response(
				[
					'success'     => true,
					'assignments' => [],
				]
			);
		}

		$assignments = PressPrimer_Assignment_Assignment::find_for_lms_picker( get_current_user_id(), $search );

		return new WP_REST_Response(
			[
				'success'     => true,
				'assignments' => $assignments,
			]
		);
	}

	/**
	 * REST endpoint: Get LearnDash integration status
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Request object.
	 * @return WP_REST_Response Response object.
	 */
	public function rest_get_status( $request ) {
		$status = [
			'active'      => defined( 'LEARNDASH_VERSION' ),
			'version'     => defined( 'LEARNDASH_VERSION' ) ? LEARNDASH_VERSION : null,
			'integration' => 'working',
		];

		// Count how many LearnDash posts have PPA assignments attached.
		if ( $status['active'] ) {
			global $wpdb;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Status count query, not suitable for caching.
			$count                          = $wpdb->get_var(
				$wpdb->prepare(
					"SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE meta_key = %s AND meta_value != ''",
					self::META_KEY_ASSIGNMENT_ID
				)
			);
			$status['attached_assignments'] = (int) $count;
		}

		// Get settings.
		$settings = [
			'restriction_message' => get_option( 'pressprimer_assignment_learndash_restriction_message', '' ),
		];

		return new WP_REST_Response(
			[
				'success'  => true,
				'status'   => $status,
				'settings' => $settings,
			]
		);
	}

	/**
	 * REST endpoint: Save LearnDash settings
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Request object.
	 * @return WP_REST_Response Response object.
	 */
	public function rest_save_settings( $request ) {
		$restriction_message = $request->get_param( 'restriction_message' );

		if ( null !== $restriction_message ) {
			update_option(
				'pressprimer_assignment_learndash_restriction_message',
				sanitize_textarea_field( $restriction_message )
			);
		}

		return new WP_REST_Response(
			[
				'success' => true,
			]
		);
	}
}
