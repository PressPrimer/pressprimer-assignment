<?php
/**
 * REST API controller for submissions
 *
 * Handles submission listing with filters, single submission
 * retrieval with grading context, grading updates, and
 * bulk return operations.
 *
 * @package PressPrimer_Assignment
 * @subpackage API
 * @since 1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * REST API submissions controller
 *
 * Registers and handles REST API routes for submission management.
 *
 * Routes:
 * - GET    /ppa/v1/submissions                List submissions with filters
 * - GET    /ppa/v1/submissions/{id}           Get single submission with context
 * - PUT    /ppa/v1/submissions/{id}           Update grading data
 * - POST   /ppa/v1/submissions/bulk-return    Return multiple submissions
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_REST_Submissions {

	/**
	 * API namespace
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const API_NAMESPACE = 'ppa/v1';

	/**
	 * Allowed order-by fields mapping
	 *
	 * Maps API parameter names to safe SQL column references.
	 *
	 * @since 1.0.0
	 * @var array
	 */
	private static $allowed_orderby = [
		'submitted_at' => 's.submitted_at',
		'status'       => 's.status',
		'score'        => 's.score',
		'student_name' => 'u.display_name',
	];

	/**
	 * Initialize REST routes
	 *
	 * Hooks into rest_api_init to register routes.
	 *
	 * @since 1.0.0
	 */
	public function init() {
		add_action( 'rest_api_init', [ $this, 'register_routes' ] );
	}

	/**
	 * Register REST API routes
	 *
	 * @since 1.0.0
	 */
	public function register_routes() {
		// Collection route: list submissions.
		register_rest_route(
			self::API_NAMESPACE,
			'/submissions',
			[
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => [ $this, 'get_items' ],
				'permission_callback' => [ $this, 'check_permission' ],
				'args'                => $this->get_collection_params(),
			]
		);

		// Single submission with grading context.
		register_rest_route(
			self::API_NAMESPACE,
			'/submissions/(?P<id>\d+)',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'get_item' ],
					'permission_callback' => [ $this, 'check_permission' ],
				],
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'update_item' ],
					'permission_callback' => [ $this, 'check_permission' ],
				],
			]
		);

		// Bulk return.
		register_rest_route(
			self::API_NAMESPACE,
			'/submissions/bulk-return',
			[
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => [ $this, 'bulk_return' ],
				'permission_callback' => [ $this, 'check_permission' ],
			]
		);

		// File content serving (inline, for grading interface viewers).
		register_rest_route(
			self::API_NAMESPACE,
			'/files/(?P<id>\d+)/content',
			[
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => [ $this, 'serve_file_content' ],
				'permission_callback' => [ $this, 'check_permission' ],
			]
		);

		// Re-extract text from a submission file.
		register_rest_route(
			self::API_NAMESPACE,
			'/files/(?P<id>\d+)/re-extract',
			[
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => [ $this, 're_extract_file_text' ],
				'permission_callback' => [ $this, 'check_permission' ],
			]
		);
	}

	/**
	 * Check if current user has permission
	 *
	 * Allows access for users with manage_own (teachers/instructors) or
	 * manage_all (admins) capability. Data scoping happens in callbacks.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return bool True if user has permission.
	 */
	public function check_permission( $request ) {
		return current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN )
			|| current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL );
	}

	/**
	 * Get the author ID filter for the current user
	 *
	 * Returns null for admins (see all data) or the current
	 * user's ID for teachers (see only their own assignments' submissions).
	 *
	 * @since 1.0.0
	 *
	 * @return int|null Author ID or null for unrestricted access.
	 */
	private function get_author_id() {
		if ( current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			return null;
		}
		return get_current_user_id();
	}

	/**
	 * Check if the current user can access a submission
	 *
	 * For manage_own users, the submission's assignment must be
	 * authored by the current user, or shared with them for one of
	 * their own students.
	 *
	 * @since 1.0.0
	 * @since 2.2.4 Allows submissions on shared assignments.
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission instance.
	 * @return bool True if user can access.
	 */
	private function can_access_submission( $submission ) {
		if ( current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			return true;
		}

		$assignment = $submission->get_assignment();

		if ( ! $assignment ) {
			return false;
		}

		if ( (int) $assignment->author_id === get_current_user_id() ) {
			return true;
		}

		return PressPrimer_Assignment_Capabilities::can_access_shared_submission( $submission );
	}

	/**
	 * Get collection parameters for list endpoint
	 *
	 * @since 1.0.0
	 *
	 * @return array Collection parameters.
	 */
	public function get_collection_params() {
		return [
			'page'           => [
				'description' => __( 'Current page of the collection.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'default'     => 1,
				'minimum'     => 1,
			],
			'per_page'       => [
				'description' => __( 'Maximum number of items to return.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'default'     => 20,
				'minimum'     => 1,
				'maximum'     => 100,
			],
			'assignment_id'  => [
				'description' => __( 'Filter by assignment ID.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'default'     => 0,
			],
			'status'         => [
				'description' => __( 'Filter by submission status.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => '',
				'enum'        => [ 'submitted', 'grading', 'graded', 'returned', '' ],
			],
			'search'         => [
				'description' => __( 'Search by student name or email.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => '',
			],
			'score_min'      => [
				'description' => __( 'Inclusive lower bound on score. Excludes un-graded submissions when set.', 'pressprimer-assignment' ),
				'type'        => 'number',
				'required'    => false,
			],
			'score_max'      => [
				'description' => __( 'Inclusive upper bound on score. Excludes un-graded submissions when set.', 'pressprimer-assignment' ),
				'type'        => 'number',
				'required'    => false,
			],
			'has_feedback'   => [
				'description' => __( 'Filter by feedback presence. Accepts true/false (also 1/0, yes/no). Omit for any.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'required'    => false,
			],
			'submitted_from' => [
				'description' => __( 'Inclusive lower bound on submitted_at (ISO 8601 date).', 'pressprimer-assignment' ),
				'type'        => 'string',
				'required'    => false,
			],
			'submitted_to'   => [
				'description' => __( 'Inclusive upper bound on submitted_at (ISO 8601 date). Normalized to end-of-day.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'required'    => false,
			],
			'orderby'        => [
				'description' => __( 'Field to order by.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => 'submitted_at',
				'enum'        => [ 'submitted_at', 'status', 'score', 'student_name' ],
			],
			'order'          => [
				'description' => __( 'Sort direction.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => 'DESC',
				'enum'        => [ 'ASC', 'DESC' ],
			],
		];
	}

	/**
	 * Get list of submissions
	 *
	 * Retrieves submissions with filters, pagination, and
	 * enriched user data. Supports per-assignment filtering.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_REST_Response Response object.
	 */
	public function get_items( $request ) {
		global $wpdb;

		$sub_table = $wpdb->prefix . 'ppa_submissions';
		$asg_table = $wpdb->prefix . 'ppa_assignments';

		$assignment_id = absint( $request->get_param( 'assignment_id' ) );
		$status        = sanitize_text_field( $request->get_param( 'status' ) ?? '' );
		$search        = sanitize_text_field( $request->get_param( 'search' ) ?? '' );
		$orderby       = sanitize_text_field( $request->get_param( 'orderby' ) ?? 'submitted_at' );
		$order         = sanitize_text_field( $request->get_param( 'order' ) ?? 'DESC' );
		$per_page      = min( absint( $request->get_param( 'per_page' ) ) ?: 20, 100 );
		$page          = max( 1, absint( $request->get_param( 'page' ) ) ?: 1 );
		$offset        = ( $page - 1 ) * $per_page;

		// Parse and validate the 2.1 filters before doing any DB work.
		$score_min_raw = $request->get_param( 'score_min' );
		$score_min     = null;
		if ( null !== $score_min_raw && '' !== $score_min_raw ) {
			if ( ! is_numeric( $score_min_raw ) ) {
				return new WP_Error(
					'invalid_score',
					__( 'score_min must be numeric.', 'pressprimer-assignment' ),
					[ 'status' => 400 ]
				);
			}
			$score_min = (float) $score_min_raw;
		}

		$score_max_raw = $request->get_param( 'score_max' );
		$score_max     = null;
		if ( null !== $score_max_raw && '' !== $score_max_raw ) {
			if ( ! is_numeric( $score_max_raw ) ) {
				return new WP_Error(
					'invalid_score',
					__( 'score_max must be numeric.', 'pressprimer-assignment' ),
					[ 'status' => 400 ]
				);
			}
			$score_max = (float) $score_max_raw;
		}

		$has_feedback_raw = $request->get_param( 'has_feedback' );
		$has_feedback     = null;
		if ( null !== $has_feedback_raw && '' !== $has_feedback_raw ) {
			$normalized = strtolower( (string) $has_feedback_raw );
			if ( in_array( $normalized, [ 'true', '1', 'yes' ], true ) ) {
				$has_feedback = true;
			} elseif ( in_array( $normalized, [ 'false', '0', 'no' ], true ) ) {
				$has_feedback = false;
			}
			// Anything else: treated as omitted (per spec).
		}

		$submitted_from_raw = $request->get_param( 'submitted_from' );
		$submitted_from     = null;
		if ( null !== $submitted_from_raw && '' !== $submitted_from_raw ) {
			$ts = strtotime( (string) $submitted_from_raw );
			if ( false === $ts ) {
				return new WP_Error(
					'invalid_date',
					__( 'submitted_from is not a valid date.', 'pressprimer-assignment' ),
					[ 'status' => 400 ]
				);
			}
			$submitted_from = gmdate( 'Y-m-d 00:00:00', $ts );
		}

		$submitted_to_raw = $request->get_param( 'submitted_to' );
		$submitted_to     = null;
		if ( null !== $submitted_to_raw && '' !== $submitted_to_raw ) {
			$ts = strtotime( (string) $submitted_to_raw );
			if ( false === $ts ) {
				return new WP_Error(
					'invalid_date',
					__( 'submitted_to is not a valid date.', 'pressprimer-assignment' ),
					[ 'status' => 400 ]
				);
			}
			// Normalize to end-of-day so the day is fully inclusive.
			$submitted_to = gmdate( 'Y-m-d 23:59:59', $ts );
		}

		// Scope to current user's assignments for manage_own users.
		$author_id = $this->get_author_id();

		/**
		 * Filter the set of user IDs visible to the current user.
		 *
		 * Used by the Educator addon to enforce teacher data isolation.
		 *
		 * @since 2.0.0
		 *
		 * @param null|int[] $user_ids        null by default.
		 * @param int        $current_user_id The user making the request.
		 */
		$visible_user_ids = apply_filters(
			'pressprimer_assignment_visible_user_ids',
			null,
			get_current_user_id()
		);

		if ( null !== $visible_user_ids && empty( $visible_user_ids ) ) {
			return rest_ensure_response( $this->empty_list_response( $page ) );
		}

		// Inverted score range — no rows can match.
		if ( null !== $score_min && null !== $score_max && $score_min > $score_max ) {
			return rest_ensure_response( $this->empty_list_response( $page ) );
		}

		// Build WHERE.
		$where_clauses = [ 's.status != %s' ];
		$where_params  = [ 'draft' ];

		if ( null !== $author_id ) {
			list( $shared_sql, $shared_params ) = PressPrimer_Assignment_Capabilities::get_shared_scope_sql( $author_id, 'a.id', 's.user_id' );

			$where_clauses[] = '' === $shared_sql ? 'a.author_id = %d' : "(a.author_id = %d OR {$shared_sql})";
			$where_params[]  = $author_id;
			$where_params    = array_merge( $where_params, $shared_params );
		}

		if ( null !== $visible_user_ids ) {
			$id_placeholders = implode( ',', array_fill( 0, count( $visible_user_ids ), '%d' ) );
			$where_clauses[] = "s.user_id IN ({$id_placeholders})";
			$where_params    = array_merge( $where_params, array_map( 'absint', $visible_user_ids ) );
		}

		if ( $assignment_id > 0 ) {
			$where_clauses[] = 's.assignment_id = %d';
			$where_params[]  = $assignment_id;
		}

		$valid_statuses = [ 'submitted', 'grading', 'graded', 'returned' ];
		if ( ! empty( $status ) && in_array( $status, $valid_statuses, true ) ) {
			$where_clauses[] = 's.status = %s';
			$where_params[]  = $status;
		}

		// Search by student name/email.
		if ( ! empty( $search ) ) {
			$like_term       = '%' . $wpdb->esc_like( $search ) . '%';
			$where_clauses[] = '(u.display_name LIKE %s OR u.user_email LIKE %s)';
			$where_params[]  = $like_term;
			$where_params[]  = $like_term;
		}

		// 2.1 filters: score range. Either bound excludes un-graded rows
		// (s.score IS NULL) — the >= / <= comparisons against NULL evaluate
		// to NULL, which fails WHERE; the explicit IS NOT NULL is added
		// for clarity and matches the spec.
		$score_constraint_added = false;
		if ( null !== $score_min ) {
			$where_clauses[]        = 's.score >= %f';
			$where_params[]         = $score_min;
			$score_constraint_added = true;
		}
		if ( null !== $score_max ) {
			$where_clauses[]        = 's.score <= %f';
			$where_params[]         = $score_max;
			$score_constraint_added = true;
		}
		if ( $score_constraint_added ) {
			$where_clauses[] = 's.score IS NOT NULL';
		}

		// 2.1 filters: feedback presence. TRIM handles whitespace-only
		// content; HTML wrappers like "<p></p>" are not stripped (rare in
		// practice and stripping HTML in the query would prevent index use).
		if ( true === $has_feedback ) {
			$where_clauses[] = '(s.feedback IS NOT NULL AND TRIM(s.feedback) != %s)';
			$where_params[]  = '';
		} elseif ( false === $has_feedback ) {
			$where_clauses[] = '(s.feedback IS NULL OR TRIM(s.feedback) = %s)';
			$where_params[]  = '';
		}

		// 2.1 filters: submitted_at date range (both bounds inclusive,
		// submitted_to normalized to end-of-day above).
		if ( null !== $submitted_from ) {
			$where_clauses[] = 's.submitted_at >= %s';
			$where_params[]  = $submitted_from;
		}
		if ( null !== $submitted_to ) {
			$where_clauses[] = 's.submitted_at <= %s';
			$where_params[]  = $submitted_to;
		}

		$where_sql = 'WHERE ' . implode( ' AND ', $where_clauses );

		// Validate orderby.
		$orderby_key = isset( self::$allowed_orderby[ $orderby ] ) ? $orderby : 'submitted_at';
		$orderby_col = self::$allowed_orderby[ $orderby_key ];
		$is_asc      = 'ASC' === strtoupper( $order );

		// Count query.
		$count_params = $where_params;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$total = (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$sub_table} s LEFT JOIN {$asg_table} a ON s.assignment_id = a.id LEFT JOIN {$wpdb->users} u ON s.user_id = u.ID {$where_sql}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, WHERE built with placeholders.
				$count_params
			)
		);

		// Data query.
		$select_fields = 's.id, s.uuid, s.assignment_id, s.user_id, s.status,
			s.submitted_at, s.graded_at, s.returned_at, s.created_at,
			s.submission_number, s.score, s.max_points_at_grading, s.passed, s.file_count,
			s.text_content,
			a.title AS assignment_title, a.max_points, a.passing_score,
			u.display_name AS student_name, u.user_email AS student_email';

		$limit_params = array_merge( $where_params, [ $per_page, $offset ] );

		if ( $is_asc ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$rows = $wpdb->get_results(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
				$wpdb->prepare(
					"SELECT {$select_fields} FROM {$sub_table} s LEFT JOIN {$asg_table} a ON s.assignment_id = a.id LEFT JOIN {$wpdb->users} u ON s.user_id = u.ID {$where_sql} ORDER BY {$orderby_col} ASC LIMIT %d OFFSET %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, columns from validated whitelist.
					$limit_params
				)
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$rows = $wpdb->get_results(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
				$wpdb->prepare(
					"SELECT {$select_fields} FROM {$sub_table} s LEFT JOIN {$asg_table} a ON s.assignment_id = a.id LEFT JOIN {$wpdb->users} u ON s.user_id = u.ID {$where_sql} ORDER BY {$orderby_col} DESC LIMIT %d OFFSET %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, columns from validated whitelist.
					$limit_params
				)
			);
		}

		if ( empty( $rows ) ) {
			$rows = [];
		}

		// Same per-row filter the wp-admin submissions list applies, so
		// add-ons mask identity here too (Enterprise anonymous grading).
		/** This filter is documented in includes/admin/class-ppa-admin-submissions.php */
		foreach ( $rows as $i => $row ) {
			$rows[ $i ] = apply_filters( 'pressprimer_assignment_submissions_list_row', $row );
		}

		// Format rows.
		$date_format = get_option( 'date_format' ) . ' ' . get_option( 'time_format' );
		$items       = array_map(
			function ( $row ) use ( $date_format ) {
				$date_value = ! empty( $row->submitted_at ) ? $row->submitted_at : $row->created_at;

				return [
					'id'                    => (int) $row->id,
					'uuid'                  => $row->uuid,
					'assignment_id'         => (int) $row->assignment_id,
					'user_id'               => (int) $row->user_id,
					'status'                => $row->status,
					'submission_number'     => (int) $row->submission_number,
					'score'                 => null !== $row->score ? (float) $row->score : null,
					'max_points_at_grading' => null !== $row->max_points_at_grading ? (float) $row->max_points_at_grading : null,
					'passed'                => null !== $row->passed ? (bool) $row->passed : null,
					'file_count'            => (int) $row->file_count,
					'has_text'              => ! empty( $row->text_content ),
					'submitted_at'          => $row->submitted_at,
					'graded_at'             => $row->graded_at,
					'returned_at'           => $row->returned_at,
					'formatted_date'        => $date_value ? wp_date( $date_format, strtotime( $date_value ) ) : '',
					'time_ago'              => $date_value
						? human_time_diff( strtotime( $date_value ), current_time( 'timestamp' ) )
						: '',
					'student_name'          => $row->student_name ?: __( 'Unknown', 'pressprimer-assignment' ),
					'student_email'         => $row->student_email ?: '',
					'is_anonymous'          => ! empty( $row->is_anonymous ),
					'assignment_title'      => $row->assignment_title ?: '',
					'max_points'            => (float) $row->max_points,
					'passing_score'         => (float) $row->passing_score,
				];
			},
			$rows
		);

		// Summary stats (calculated from full result set, not just current page).
		$stats = $this->get_summary_stats( $assignment_id, $author_id, $visible_user_ids );

		return rest_ensure_response(
			[
				'items' => $items,
				'total' => $total,
				'page'  => $page,
				'pages' => $per_page > 0 ? (int) ceil( $total / $per_page ) : 0,
				'stats' => $stats,
			]
		);
	}

	/**
	 * Get single submission with grading context
	 *
	 * Returns the submission along with assignment details,
	 * files, and sibling IDs for prev/next navigation.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_REST_Response|WP_Error Response or error.
	 */
	public function get_item( $request ) {
		$id         = absint( $request->get_param( 'id' ) );
		$submission = PressPrimer_Assignment_Submission::get( $id );

		if ( ! $submission ) {
			return new WP_Error(
				'pressprimer_assignment_not_found',
				__( 'Submission not found.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		if ( ! $this->can_access_submission( $submission ) ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You do not have permission to view this submission.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		$assignment = $submission->get_assignment();
		$files      = $submission->get_files();
		$user       = get_userdata( $submission->user_id );

		$date_format = get_option( 'date_format' ) . ' ' . get_option( 'time_format' );

		// Get sibling submission IDs for navigation.
		$siblings = $this->get_siblings( $submission );

		// Lateness context (2.2, feature 009). late_penalty is the stored
		// breakdown written at grading time; late_status is the live
		// preview (lateness + covering tier) the grading interface shows
		// before a score exists. Computed only for the penalty policy.
		$late_penalty = $submission->get_meta( 'late_penalty' );
		$late_status  = null;

		if ( $assignment && 'penalty' === $assignment->late_policy && class_exists( 'PressPrimer_Assignment_Grading_Service' ) ) {
			$grading_service = new PressPrimer_Assignment_Grading_Service();
			$late_status     = $grading_service->get_late_status( $submission, $assignment );
		}

		// Surface auto-cleanup notice fields. The Educator addon's data
		// cleanup tool stamps these on the parent submission when it
		// prunes graded-submission attachments, so the My Submissions /
		// detail / grading surfaces can explain why files are missing
		// while the grade and feedback remain.
		$cleanup_pruned_count        = absint( $submission->get_meta( 'cleanup_attachments_pruned_count', 0 ) );
		$cleanup_pruned_at           = absint( $submission->get_meta( 'cleanup_attachments_pruned_at', 0 ) );
		$cleanup_pruned_at_formatted = $cleanup_pruned_at > 0
			? wp_date( $date_format, $cleanup_pruned_at )
			: '';

		// Format files for response.
		$file_data = [];
		foreach ( $files as $file ) {
			$file_data[] = [
				'id'                   => (int) $file->id,
				'original_filename'    => $file->original_filename,
				'file_size'            => (int) $file->file_size,
				'formatted_size'       => size_format( $file->file_size ),
				'file_extension'       => $file->file_extension,
				'mime_type'            => $file->mime_type,
				'download_url'         => $this->get_file_download_url( $file ),
				'extraction_method'    => $file->extraction_method,
				'extraction_quality'   => null !== $file->extraction_quality ? (int) $file->extraction_quality : null,
				'extraction_error'     => $file->extraction_error,
				'extracted_word_count' => null !== $file->extracted_word_count ? (int) $file->extracted_word_count : null,
			];
		}

		$response_data = [
			'submission'  => [
				'id'                                      => (int) $submission->id,
				'uuid'                                    => $submission->uuid,
				'assignment_id'                           => (int) $submission->assignment_id,
				'status'                                  => $submission->status,
				'submitted_at'                            => $submission->submitted_at,
				'graded_at'                               => $submission->graded_at,
				'returned_at'                             => $submission->returned_at,
				'formatted_date'                          => $submission->submitted_at
					? wp_date( $date_format, strtotime( $submission->submitted_at . ' UTC' ) )
					: '',
				'formatted_graded_at'                     => $submission->graded_at
					? wp_date( $date_format, strtotime( $submission->graded_at . ' UTC' ) )
					: '',
				'formatted_returned_at'                   => $submission->returned_at
					? wp_date( $date_format, strtotime( $submission->returned_at . ' UTC' ) )
					: '',
				'submission_number'                       => (int) $submission->submission_number,
				'score'                                   => null !== $submission->score ? (float) $submission->score : null,
				'max_points_at_grading'                   => null !== $submission->max_points_at_grading ? (float) $submission->max_points_at_grading : null,
				'feedback'                                => $submission->feedback,
				'passed'                                  => null !== $submission->passed ? (bool) $submission->passed : null,
				'student_name'                            => $user ? $user->display_name : __( 'Unknown', 'pressprimer-assignment' ),
				'student_email'                           => $user ? $user->user_email : '',
				'student_notes'                           => $submission->student_notes,
				'text_content'                            => $submission->text_content,
				'word_count'                              => $submission->word_count ? (int) $submission->word_count : null,
				'file_count'                              => (int) $submission->file_count,
				'grader_id'                               => $submission->grader_id ? (int) $submission->grader_id : null,
				'cleanup_attachments_pruned_count'        => $cleanup_pruned_count,
				'cleanup_attachments_pruned_at'           => $cleanup_pruned_at,
				'cleanup_attachments_pruned_at_formatted' => $cleanup_pruned_at_formatted,
				'late_penalty'                            => is_array( $late_penalty ) ? $late_penalty : null,
			],
			'assignment'  => $assignment ? [
				'id'                    => (int) $assignment->id,
				'title'                 => $assignment->title,
				'description'           => $assignment->description,
				'instructions'          => $assignment->instructions,
				'max_points'            => (float) $assignment->max_points,
				'passing_score'         => (float) $assignment->passing_score,
				'grading_guidelines'    => $assignment->grading_guidelines,
				'late_policy'           => $assignment->late_policy,
				'late_penalty_schedule' => $assignment->get_late_penalty_schedule(),
			] : null,
			'late_status' => $late_status,
			'files'       => $file_data,
			'siblings'    => $siblings,
		];

		/**
		 * Filters the single-submission REST response.
		 *
		 * Lets addons augment the response with extra data — annotations,
		 * audit log entries, rubric scores, etc. Addons should add their
		 * data under their own response key and never mutate existing
		 * keys, so the React detail/grading screens can rely on a stable
		 * core shape.
		 *
		 * The free plugin's existing access checks (capability + ownership)
		 * have already passed before this filter fires. Addons may apply
		 * additional gating (e.g., role-specific visibility) inside their
		 * callback.
		 *
		 * @since 2.1.0
		 *
		 * @param array                              $response_data Response data array.
		 * @param PressPrimer_Assignment_Submission  $submission    Submission instance.
		 * @param WP_REST_Request                    $request       The REST request.
		 */
		$response_data = apply_filters(
			'pressprimer_assignment_submission_response',
			$response_data,
			$submission,
			$request
		);

		return rest_ensure_response( $response_data );
	}

	/**
	 * Update submission grading data
	 *
	 * Allows setting score, feedback, and status. Uses the
	 * grading service for grade operations and return operations.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_REST_Response|WP_Error Response or error.
	 */
	public function update_item( $request ) {
		$id         = absint( $request->get_param( 'id' ) );
		$submission = PressPrimer_Assignment_Submission::get( $id );

		if ( ! $submission ) {
			return new WP_Error(
				'pressprimer_assignment_not_found',
				__( 'Submission not found.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		if ( ! $this->can_access_submission( $submission ) ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You do not have permission to grade this submission.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		$new_status         = sanitize_text_field( $request->get_param( 'status' ) ?? '' );
		$score              = $request->get_param( 'score' );
		$feedback           = $request->get_param( 'feedback' );
		$grading_time_delta = absint( $request->get_param( 'grading_time_seconds' ) ?? 0 );

		// Handle status change to 'grading' (admin opened the submission).
		if ( 'grading' === $new_status && 'submitted' === $submission->status ) {
			$submission->status = PressPrimer_Assignment_Submission::STATUS_GRADING;
			$result             = $submission->save();

			if ( is_wp_error( $result ) ) {
				return new WP_Error(
					$result->get_error_code(),
					$result->get_error_message(),
					[ 'status' => 500 ]
				);
			}

			/**
			 * Fire audit log event for grading started.
			 *
			 * Enterprise addon listens to this and writes to the audit log.
			 * When Enterprise is not active, this hook fires harmlessly.
			 *
			 * @since 2.0.0
			 *
			 * @param string $event_type  Event identifier.
			 * @param string $object_type Object type affected.
			 * @param int    $object_id   Object ID.
			 * @param array  $data        Additional context.
			 */
			/**
			 * Fires when grading is started on a submission.
			 *
			 * @since 2.0.0
			 *
			 * @param int $id        Submission ID.
			 * @param int $grader_id The user ID of the grader.
			 */
			do_action( 'pressprimer_assignment_submission_grading_started', $id, get_current_user_id() );

			do_action(
				'pressprimer_assignment_log_event',
				'grading.started',
				'submission',
				$id,
				[
					'grader_id' => get_current_user_id(),
				]
			);

			return rest_ensure_response( [ 'status' => 'grading' ] );
		}

		// Handle grading (score provided).
		if ( null !== $score ) {
			$feedback_text = null !== $feedback ? wp_kses_post( wp_unslash( $feedback ) ) : '';

			$grading_service = new PressPrimer_Assignment_Grading_Service();
			$result          = $grading_service->grade( $id, floatval( $score ), $feedback_text, $grading_time_delta );

			if ( is_wp_error( $result ) ) {
				return new WP_Error(
					$result->get_error_code(),
					$result->get_error_message(),
					[ 'status' => 400 ]
				);
			}

			// If status is 'returned', also return to student.
			if ( 'returned' === $new_status ) {
				$return_result = $grading_service->return_submission( $id );

				if ( is_wp_error( $return_result ) ) {
					return new WP_Error(
						$return_result->get_error_code(),
						$return_result->get_error_message(),
						[ 'status' => 400 ]
					);
				}

				$result['status'] = 'returned';
			}

			return rest_ensure_response( $result );
		}

		// Handle return without re-grading.
		if ( 'returned' === $new_status ) {
			$grading_service = new PressPrimer_Assignment_Grading_Service();
			$result          = $grading_service->return_submission( $id );

			if ( is_wp_error( $result ) ) {
				return new WP_Error(
					$result->get_error_code(),
					$result->get_error_message(),
					[ 'status' => 400 ]
				);
			}

			return rest_ensure_response( [ 'status' => 'returned' ] );
		}

		// Handle feedback-only update (no score change).
		if ( null !== $feedback ) {
			$submission->feedback = wp_kses_post( wp_unslash( $feedback ) );

			// Accumulate active grading time.
			if ( $grading_time_delta > 0 ) {
				$existing_time                    = absint( $submission->grading_time_seconds );
				$submission->grading_time_seconds = $existing_time + $grading_time_delta;
			}

			$result = $submission->save();

			if ( is_wp_error( $result ) ) {
				return new WP_Error(
					$result->get_error_code(),
					$result->get_error_message(),
					[ 'status' => 500 ]
				);
			}

			return rest_ensure_response( [ 'status' => $submission->status ] );
		}

		return new WP_Error(
			'pressprimer_assignment_no_changes',
			__( 'No valid changes provided.', 'pressprimer-assignment' ),
			[ 'status' => 400 ]
		);
	}

	/**
	 * Bulk return submissions to students
	 *
	 * Returns multiple graded submissions at once.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_REST_Response|WP_Error Response or error.
	 */
	public function bulk_return( $request ) {
		$ids = $request->get_param( 'ids' );

		if ( ! is_array( $ids ) || empty( $ids ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_ids',
				__( 'No submission IDs provided.', 'pressprimer-assignment' ),
				[ 'status' => 400 ]
			);
		}

		$ids             = array_map( 'absint', $ids );
		$grading_service = new PressPrimer_Assignment_Grading_Service();
		$returned        = 0;
		$errors          = [];

		foreach ( $ids as $submission_id ) {
			$submission = PressPrimer_Assignment_Submission::get( $submission_id );

			if ( ! $submission ) {
				$errors[] = [
					'id'      => $submission_id,
					'message' => __( 'Submission not found.', 'pressprimer-assignment' ),
				];
				continue;
			}

			if ( ! $this->can_access_submission( $submission ) ) {
				$errors[] = [
					'id'      => $submission_id,
					'message' => __( 'You do not have permission to return this submission.', 'pressprimer-assignment' ),
				];
				continue;
			}

			$result = $grading_service->return_submission( $submission_id );

			if ( is_wp_error( $result ) ) {
				$errors[] = [
					'id'      => $submission_id,
					'message' => $result->get_error_message(),
				];
			} else {
				++$returned;
			}
		}

		return rest_ensure_response(
			[
				'returned' => $returned,
				'errors'   => $errors,
			]
		);
	}

	/**
	 * Build the empty-result response shape for the list endpoint.
	 *
	 * Used when an early short-circuit (no visibility, inverted score range,
	 * etc.) means no rows can match.
	 *
	 * @since 2.1.0
	 *
	 * @param int $page Current page number.
	 * @return array Empty list response payload.
	 */
	private function empty_list_response( $page ) {
		return [
			'items' => [],
			'total' => 0,
			'page'  => $page,
			'pages' => 0,
			'stats' => [
				'total'     => 0,
				'submitted' => 0,
				'grading'   => 0,
				'graded'    => 0,
				'returned'  => 0,
			],
		];
	}

	/**
	 * Get summary stats for an assignment's submissions
	 *
	 * Returns count breakdown by status for the filter header.
	 *
	 * @since 1.0.0
	 *
	 * @param int        $assignment_id   Assignment ID (0 for all).
	 * @param int|null   $author_id       Author ID for ownership scoping, or null for all.
	 * @param null|int[] $visible_user_ids Visible user IDs constraint, or null for all.
	 * @return array Stats array with total, pending, grading, graded, returned counts.
	 */
	private function get_summary_stats( $assignment_id, $author_id = null, $visible_user_ids = null ) {
		global $wpdb;

		$table     = $wpdb->prefix . 'ppa_submissions';
		$asg_table = $wpdb->prefix . 'ppa_assignments';

		// Build WHERE with params array.
		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$where  = 'WHERE s.status != %s';
		$params = [ 'draft' ];

		if ( $assignment_id > 0 ) {
			$where   .= ' AND s.assignment_id = %d';
			$params[] = $assignment_id;
		}

		if ( null !== $author_id ) {
			list( $shared_sql, $shared_params ) = PressPrimer_Assignment_Capabilities::get_shared_scope_sql( $author_id, 'a.id', 's.user_id' );

			$where   .= '' === $shared_sql ? ' AND a.author_id = %d' : " AND (a.author_id = %d OR {$shared_sql})";
			$params[] = $author_id;
			$params   = array_merge( $params, $shared_params );
		}

		if ( null !== $visible_user_ids && ! empty( $visible_user_ids ) ) {
			$id_placeholders = implode( ',', array_fill( 0, count( $visible_user_ids ), '%d' ) );
			$where          .= " AND s.user_id IN ({$id_placeholders})";
			$params          = array_merge( $params, array_map( 'absint', $visible_user_ids ) );
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
			$wpdb->prepare(
				"SELECT s.status, COUNT(*) AS cnt FROM {$table} s JOIN {$asg_table} a ON s.assignment_id = a.id {$where} GROUP BY s.status", // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
				$params
			)
		);
		// phpcs:enable WordPress.DB.PreparedSQL.InterpolatedNotPrepared

		$stats = [
			'total'     => 0,
			'submitted' => 0,
			'grading'   => 0,
			'graded'    => 0,
			'returned'  => 0,
		];

		if ( $rows ) {
			foreach ( $rows as $row ) {
				$count           = (int) $row->cnt;
				$stats['total'] += $count;

				if ( isset( $stats[ $row->status ] ) ) {
					$stats[ $row->status ] = $count;
				}
			}
		}

		return $stats;
	}

	/**
	 * Get sibling submission IDs for navigation
	 *
	 * Returns the previous and next submission IDs within
	 * the same assignment, ordered by submitted_at.
	 *
	 * @since 1.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Current submission.
	 * @return array Array with prev and next keys.
	 */
	private function get_siblings( $submission ) {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		// Get previous (submitted before current, excluding drafts).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$prev = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE assignment_id = %d AND status != %s AND id < %d ORDER BY id DESC LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.
				$submission->assignment_id,
				'draft',
				$submission->id
			)
		);

		// Get next (submitted after current, excluding drafts).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$next = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE assignment_id = %d AND status != %s AND id > %d ORDER BY id ASC LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.
				$submission->assignment_id,
				'draft',
				$submission->id
			)
		);

		return [
			'prev' => $prev ? (int) $prev : null,
			'next' => $next ? (int) $next : null,
		];
	}

	/**
	 * Serve file content inline for the grading interface
	 *
	 * Streams the file with appropriate Content-Type for inline viewing
	 * (images, PDFs, text files). Used by the React document viewers.
	 *
	 * @since 1.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_Error Error on failure (exits on success).
	 */
	public function serve_file_content( $request ) {
		$file_id = absint( $request->get_param( 'id' ) );

		$file = PressPrimer_Assignment_Submission_File::get( $file_id );
		if ( ! $file ) {
			return new WP_Error(
				'pressprimer_assignment_file_not_found',
				__( 'File not found.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		// Verify the file's submission belongs to a user-accessible assignment.
		$submission = PressPrimer_Assignment_Submission::get( $file->submission_id );
		if ( ! $submission || ! $this->can_access_submission( $submission ) ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You do not have permission to view this file.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		// Verify the file exists on disk.
		$full_path = $file->get_full_path();

		if ( ! file_exists( $full_path ) ) {
			return new WP_Error(
				'pressprimer_assignment_file_missing',
				__( 'File not found on server.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		// Determine disposition: attachment when ?download=1, inline otherwise.
		$disposition = $request->get_param( 'download' ) ? 'attachment' : 'inline';

		// Same delivery filter the frontend serve path applies — addons may
		// substitute a processed copy (Enterprise serves watermarked
		// downloads through it). Graders download through THIS route, so
		// skipping it here would hand graders the original untouched file.
		/** This filter is documented in includes/services/class-ppa-file-service.php */
		$serve_path = apply_filters(
			'pressprimer_assignment_file_download_path',
			$full_path,
			$file,
			'attachment' === $disposition ? 'download' : 'view'
		);
		if ( ! is_string( $serve_path ) || '' === $serve_path || ! is_readable( $serve_path ) ) {
			$serve_path = $full_path;
		}

		/** This filter is documented in includes/services/class-ppa-file-service.php */
		$filename = apply_filters( 'pressprimer_assignment_file_download_filename', $file->original_filename, $file );

		// Downloads through this route are grader downloads; record them
		// the way the frontend serve path does so audit logs see them.
		// Inline views (the document viewer) are not downloads.
		if ( 'attachment' === $disposition ) {
			/** This action is documented in includes/services/class-ppa-file-service.php */
			do_action( 'pressprimer_assignment_file_downloaded', $file_id, $file->submission_id, $file );

			do_action(
				'pressprimer_assignment_log_event',
				'file.downloaded',
				'file',
				$file_id,
				[
					'submission_id' => $file->submission_id,
					'downloader_id' => get_current_user_id(),
					'file_name'     => $file->original_filename,
				]
			);
		}

		// A substituted copy's size can differ from the stored original's.
		$content_length = file_exists( $serve_path ) ? filesize( $serve_path ) : $file->file_size;

		nocache_headers();
		header( 'Content-Type: ' . $file->mime_type );
		header( 'Content-Length: ' . $content_length );
		header( 'Content-Disposition: ' . $disposition . '; filename="' . $filename . '"' );
		header( 'X-Content-Type-Options: nosniff' );

		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile -- Serving file for inline viewing.
		readfile( $serve_path );
		exit;
	}

	/**
	 * Get file download URL
	 *
	 * Builds the REST API URL for serving file content inline.
	 * Used by the grading interface document viewers.
	 *
	 * @since 1.0.0
	 *
	 * @param object $file Submission file instance.
	 * @return string File content URL.
	 */
	private function get_file_download_url( $file ) {
		return rest_url( self::API_NAMESPACE . '/files/' . $file->id . '/content' );
	}

	/**
	 * Re-extract text from a submission file
	 *
	 * Runs the extraction dispatcher synchronously for a single file
	 * and returns the updated quality and method information. Used by
	 * the admin grading UI's "Re-extract text" button.
	 *
	 * @since 2.0.0
	 *
	 * @param WP_REST_Request $request Full data about the request.
	 * @return WP_REST_Response|WP_Error Response on success, WP_Error on failure.
	 */
	public function re_extract_file_text( $request ) {
		$file_id = absint( $request->get_param( 'id' ) );

		$file = PressPrimer_Assignment_Submission_File::get( $file_id );
		if ( ! $file ) {
			return new WP_Error(
				'pressprimer_assignment_file_not_found',
				__( 'File not found.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		// Verify the file's submission belongs to a user-accessible assignment.
		$submission = PressPrimer_Assignment_Submission::get( $file->submission_id );
		if ( ! $submission || ! $this->can_access_submission( $submission ) ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You do not have permission to re-extract text from this file.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		$result = PressPrimer_Assignment_Extraction_Dispatcher::re_extract( $file_id );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response( $result );
	}
}
