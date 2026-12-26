<?php
/**
 * Submissions admin class
 *
 * Handles the submissions list and detail view.
 *
 * @package PressPrimer_Assignment
 * @subpackage Admin
 * @since 1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Load WP_List_Table if not already loaded.
if ( ! class_exists( 'WP_List_Table' ) ) {
	require_once ABSPATH . 'wp-admin/includes/class-wp-list-table.php';
}

/**
 * Submissions admin class
 *
 * Manages the submissions list table and detail view.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Admin_Submissions {

	/**
	 * List table instance
	 *
	 * @since 1.0.0
	 * @var PressPrimer_Assignment_Submissions_List_Table
	 */
	private $list_table;

	/**
	 * Initialize submissions admin
	 *
	 * @since 1.0.0
	 */
	public function init() {
		add_action( 'admin_init', [ $this, 'handle_actions' ] );
		add_action( 'admin_notices', [ $this, 'admin_notices' ] );
		add_action( 'current_screen', [ $this, 'guard_submission_access' ], 1 );
		add_filter( 'admin_title', [ $this, 'filter_admin_title' ] );
		add_action( 'current_screen', [ $this, 'maybe_add_screen_options' ] );
		add_filter( 'set_screen_option_pressprimer_assignment_submissions_per_page', [ $this, 'set_screen_option' ], 10, 3 );
	}

	/**
	 * Name the submission in the browser tab
	 *
	 * @since 3.0.0
	 *
	 * @param string $admin_title Page title.
	 * @return string Page title.
	 */
	public function filter_admin_title( $admin_title ) {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only routing parameters.
		$page   = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';
		$id     = isset( $_GET['submission'] ) ? absint( wp_unslash( $_GET['submission'] ) ) : 0;
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		if ( 'pressprimer-assignment-submissions' !== $page || 'view' !== $action || ! $id ) {
			return $admin_title;
		}

		return PressPrimer_Assignment_Grading_Data_Service::get_admin_title( $admin_title, $id );
	}

	/**
	 * Maybe add screen options based on current screen
	 *
	 * @since 1.0.0
	 */
	public function maybe_add_screen_options() {
		$screen = get_current_screen();

		if ( ! $screen ) {
			return;
		}

		// Match the screen ID by the submenu slug suffix.
		// WordPress may convert hyphens to underscores in the parent slug portion
		// of the screen ID, so we check for the unique submenu slug instead.
		if ( false !== strpos( $screen->id, 'pressprimer-assignment-submissions' ) ) {
			$this->screen_options();
		}
	}

	/**
	 * Set up screen options
	 *
	 * @since 1.0.0
	 */
	public function screen_options() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only check for display routing.
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';
		if ( 'view' === $action ) {
			return;
		}

		add_screen_option(
			'per_page',
			[
				'label'   => __( 'Submissions per page', 'pressprimer-assignment' ),
				'default' => 20,
				'option'  => 'pressprimer_assignment_submissions_per_page',
			]
		);

		$this->list_table = new PressPrimer_Assignment_Submissions_List_Table();

		// Register columns with the screen for Screen Options column toggles.
		$screen = get_current_screen();
		if ( $screen ) {
			$columns = $this->list_table->get_columns();

			add_filter(
				"manage_{$screen->id}_columns",
				function () use ( $columns ) {
					return $columns;
				}
			);
		}

		add_filter( 'set-screen-option', [ $this, 'set_screen_option' ], 10, 3 );
	}

	/**
	 * Set screen option
	 *
	 * @since 1.0.0
	 *
	 * @param mixed  $status Screen option value.
	 * @param string $option The option name.
	 * @param mixed  $value  The option value.
	 * @return mixed Screen option value.
	 */
	public function set_screen_option( $status, $option, $value ) {
		if ( 'pressprimer_assignment_submissions_per_page' === $option ) {
			return $value;
		}

		return $status;
	}

	/**
	 * Handle actions
	 *
	 * @since 1.0.0
	 */
	public function handle_actions() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Nonce verified in individual handlers.
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
		if ( 'pressprimer-assignment-submissions' !== $page ) {
			return;
		}

		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';

		if ( 'delete' === $action && isset( $_GET['submission'] ) ) {
			$this->handle_delete();
		}

		// Bulk delete.
		$bulk_action = $this->current_bulk_action();
		if ( 'delete' === $bulk_action && isset( $_GET['submissions'] ) ) {
			$this->handle_bulk_delete();
		}
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
	}

	/**
	 * Refuse a submission page to users who may not open the submission
	 *
	 * Runs on current_screen, before any add-on localizes data for the
	 * submission in the URL.
	 *
	 * @since 3.0.0
	 */
	public function guard_submission_access() {
		PressPrimer_Assignment_Grading_Data_Service::guard_admin_page( 'pressprimer-assignment-submissions' );
	}

	/**
	 * Display admin notices
	 *
	 * @since 1.0.0
	 */
	public function admin_notices() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only notice flags from redirect.
		if ( ! isset( $_GET['page'] ) || 'pressprimer-assignment-submissions' !== $_GET['page'] ) {
			return;
		}

		if ( isset( $_GET['deleted'] ) && absint( wp_unslash( $_GET['deleted'] ) ) > 0 ) {
			$count = absint( wp_unslash( $_GET['deleted'] ) );
			?>
			<div class="notice notice-success is-dismissible">
				<p>
					<?php
					printf(
						/* translators: %d: number of submissions deleted */
						esc_html( _n( '%d submission deleted.', '%d submissions deleted.', $count, 'pressprimer-assignment' ) ),
						(int) $count
					);
					?>
				</p>
			</div>
			<?php
		}
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
	}

	/**
	 * Render admin page
	 *
	 * @since 1.0.0
	 */
	public function render() {
		if ( ! current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN ) ) {
			wp_die( esc_html__( 'You do not have permission to access this page.', 'pressprimer-assignment' ) );
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only check for display routing.
		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : '';

		if ( 'view' === $action ) {
			$this->render_view();
		} else {
			$this->render_list();
		}
	}

	/**
	 * Render submissions list
	 *
	 * @since 1.0.0
	 */
	private function render_list() {
		if ( ! $this->list_table ) {
			$this->list_table = new PressPrimer_Assignment_Submissions_List_Table();
		}

		$this->list_table->prepare_items();

		?>
		<div class="wrap">
			<h1 class="wp-heading-inline"><?php esc_html_e( 'Submissions', 'pressprimer-assignment' ); ?></h1>
			<hr class="wp-header-end">

			<form method="get">
				<input type="hidden" name="page" value="pressprimer-assignment-submissions">
				<?php
				$this->list_table->search_box( __( 'Search Submissions', 'pressprimer-assignment' ), 'ppa-submission' );
				$this->list_table->display();
				?>
			</form>
		</div>
		<?php
	}

	/**
	 * Render submission detail view
	 *
	 * Loads the React submission detail interface with document viewers,
	 * editable score/feedback, and admin actions.
	 *
	 * @since 1.0.0
	 */
	private function render_view() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only submission ID for display routing.
		$submission_id = isset( $_GET['submission'] ) ? absint( wp_unslash( $_GET['submission'] ) ) : 0;

		if ( ! $submission_id ) {
			wp_die( esc_html__( 'Invalid submission.', 'pressprimer-assignment' ) );
		}

		$data = PressPrimer_Assignment_Grading_Data_Service::detail( $submission_id, get_current_user_id(), 'admin' );

		if ( is_wp_error( $data ) ) {
			wp_die( esc_html( $data->get_error_message() ) );
		}

		// Enqueue the React bundle.
		$this->enqueue_submission_detail( $data );

		?>
		<!-- React Submission Detail Root -->
		<div class="wrap">
			<div id="ppa-submission-detail-root"></div>
		</div>
		<?php
	}

	/**
	 * Enqueue React submission detail assets
	 *
	 * Loads the compiled submission-detail bundle and passes
	 * the screen's data to JavaScript.
	 *
	 * @since 1.0.0
	 *
	 * @param array $data Screen data.
	 */
	private function enqueue_submission_detail( array $data ) {
		// Enqueue Ant Design CSS.
		$antd_css = PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'assets/css/vendor/antd-reset.css';
		if ( file_exists( $antd_css ) ) {
			wp_enqueue_style(
				'antd',
				PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'assets/css/vendor/antd-reset.css',
				[],
				'5.12.0'
			);
		}

		// Enqueue the built React bundle.
		$asset_file = PRESSPRIMER_ASSIGNMENT_PLUGIN_PATH . 'build/submission-detail.asset.php';
		if ( file_exists( $asset_file ) ) {
			$asset                   = require $asset_file;
			$asset['dependencies'][] = PressPrimer_Assignment_Portable_Bundles::REGISTRIES_HANDLE;

			wp_enqueue_script(
				'ppa-submission-detail',
				PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/submission-detail.js',
				$asset['dependencies'],
				$asset['version'],
				true
			);

			// The styles that its components import.
			wp_enqueue_style(
				'ppa-submission-detail',
				PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/submission-detail.css',
				[],
				$asset['version']
			);
		} else {
			// Fallback: use wp-element, wp-i18n, wp-api-fetch as dependencies.
			wp_enqueue_script(
				'ppa-submission-detail',
				PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/submission-detail.js',
				[ 'wp-element', 'wp-i18n', 'wp-api-fetch', PressPrimer_Assignment_Portable_Bundles::REGISTRIES_HANDLE ],
				PRESSPRIMER_ASSIGNMENT_VERSION,
				true
			);
		}

		PressPrimer_Assignment_Grading_Data_Service::print_data( 'ppa-submission-detail', 'pressprimerAssignmentSubmissionDetailData', $data );
	}

	/**
	 * Handle single submission delete
	 *
	 * @since 1.0.0
	 */
	private function handle_delete() {
		if ( ! isset( $_GET['submission'] ) ) {
			wp_die( esc_html__( 'Invalid request.', 'pressprimer-assignment' ) );
		}

		$submission_id_raw = absint( wp_unslash( $_GET['submission'] ) );
		check_admin_referer( 'delete-submission_' . $submission_id_raw );

		$submission = PressPrimer_Assignment_Submission::get( $submission_id_raw );

		if ( ! $submission ) {
			wp_die( esc_html__( 'Submission not found.', 'pressprimer-assignment' ) );
		}

		if ( ! PressPrimer_Assignment_Access_Service::can_delete_submission( $submission, get_current_user_id() ) ) {
			wp_die( esc_html__( 'You do not have permission to delete submissions.', 'pressprimer-assignment' ) );
		}

		$result = $submission->delete();

		if ( is_wp_error( $result ) ) {
			wp_die( esc_html( $result->get_error_message() ) );
		}

		wp_safe_redirect( add_query_arg( 'deleted', '1', admin_url( 'admin.php?page=pressprimer-assignment-submissions' ) ) );
		exit;
	}

	/**
	 * Get the current bulk action
	 *
	 * @since 1.0.0
	 *
	 * @return string|false The bulk action or false.
	 */
	private function current_bulk_action() {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Nonce verified in individual handlers.
		$action = false;

		if ( isset( $_GET['action'] ) && -1 !== (int) $_GET['action'] && '-1' !== $_GET['action'] ) {
			$action = sanitize_key( wp_unslash( $_GET['action'] ) );
		}

		if ( isset( $_GET['action2'] ) && -1 !== (int) $_GET['action2'] && '-1' !== $_GET['action2'] ) {
			$action = sanitize_key( wp_unslash( $_GET['action2'] ) );
		}

		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		return $action;
	}

	/**
	 * Handle bulk delete
	 *
	 * @since 1.0.0
	 */
	private function handle_bulk_delete() {
		check_admin_referer( 'bulk-submissions' );

		if ( ! current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			wp_die( esc_html__( 'You do not have permission to delete submissions.', 'pressprimer-assignment' ) );
		}

		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotValidated -- Validated above via check_admin_referer.
		$submission_ids = isset( $_GET['submissions'] ) ? array_map( 'absint', wp_unslash( $_GET['submissions'] ) ) : [];
		$deleted        = 0;

		foreach ( $submission_ids as $submission_id ) {
			$submission = PressPrimer_Assignment_Submission::get( $submission_id );

			if ( ! $submission || ! PressPrimer_Assignment_Access_Service::can_delete_submission( $submission, get_current_user_id() ) ) {
				continue;
			}

			$result = $submission->delete();

			if ( ! is_wp_error( $result ) ) {
				++$deleted;
			}
		}

		wp_safe_redirect( add_query_arg( 'deleted', $deleted, admin_url( 'admin.php?page=pressprimer-assignment-submissions' ) ) );
		exit;
	}
}

/**
 * Submissions list table class
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Submissions_List_Table extends WP_List_Table {

	/**
	 * Constructor
	 *
	 * @since 1.0.0
	 */
	public function __construct() {
		parent::__construct(
			[
				'singular' => 'submission',
				'plural'   => 'submissions',
				'ajax'     => false,
			]
		);
	}

	/**
	 * Get columns
	 *
	 * @since 1.0.0
	 *
	 * @return array Column definitions.
	 */
	public function get_columns() {
		return [
			'cb'           => '<input type="checkbox" />',
			'id'           => __( 'ID', 'pressprimer-assignment' ),
			'student'      => __( 'Student', 'pressprimer-assignment' ),
			'assignment'   => __( 'Assignment', 'pressprimer-assignment' ),
			'status'       => __( 'Status', 'pressprimer-assignment' ),
			'files'        => __( 'Files', 'pressprimer-assignment' ),
			'score'        => __( 'Grade', 'pressprimer-assignment' ),
			'submitted_at' => __( 'Submitted', 'pressprimer-assignment' ),
		];
	}

	/**
	 * Get sortable columns
	 *
	 * @since 1.0.0
	 *
	 * @return array Sortable columns.
	 */
	public function get_sortable_columns() {
		return [
			'status'       => [ 'status', false ],
			'submitted_at' => [ 'submitted_at', false ],
			'score'        => [ 'score', false ],
		];
	}

	/**
	 * Get bulk actions
	 *
	 * @since 1.0.0
	 *
	 * @return array Bulk actions.
	 */
	public function get_bulk_actions() {
		return [
			'delete' => __( 'Delete', 'pressprimer-assignment' ),
		];
	}

	/**
	 * Prepare items for display
	 *
	 * @since 1.0.0
	 */
	public function prepare_items() {
		global $wpdb;

		$per_page     = $this->get_items_per_page( 'pressprimer_assignment_submissions_per_page', 20 );
		$current_page = $this->get_pagenum();
		$offset       = ( $current_page - 1 ) * $per_page;

		$sub_table = $wpdb->prefix . 'ppa_submissions';
		$asg_table = $wpdb->prefix . 'ppa_assignments';

		$where_clauses = [];
		$where_values  = [];

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only filter parameters for list table display.

		// Filter by assignment.
		if ( isset( $_GET['assignment'] ) && '' !== $_GET['assignment'] ) {
			$where_clauses[] = 's.assignment_id = %d';
			$where_values[]  = absint( wp_unslash( $_GET['assignment'] ) );
		}

		// Filter by status.
		$get_status = isset( $_GET['status'] ) ? sanitize_key( wp_unslash( $_GET['status'] ) ) : '';
		if ( '' !== $get_status && 'all' !== $get_status ) {
			$where_clauses[] = 's.status = %s';
			$where_values[]  = $get_status;
		}

		// Filter by search (assignment title, or student name or email;
		// a name or email never matches an anonymous submission).
		if ( isset( $_GET['s'] ) && '' !== $_GET['s'] ) {
			$search_term = sanitize_text_field( wp_unslash( $_GET['s'] ) );
			$like_term   = '%' . $wpdb->esc_like( $search_term ) . '%';
			$exclusion   = PressPrimer_Assignment_Access_Service::anonymous_search_exclusion( get_current_user_id(), 's' );

			$where_clauses[] = '' === $exclusion['sql']
				? '(a.title LIKE %s OR u.display_name LIKE %s OR u.user_email LIKE %s)'
				: '(a.title LIKE %s OR ((u.display_name LIKE %s OR u.user_email LIKE %s) AND ' . $exclusion['sql'] . '))';
			$where_values    = array_merge( $where_values, [ $like_term, $like_term, $like_term ], $exclusion['args'] );
		}

		// The one ownership rule (access service): authors see every
		// submission on their assignments; teachers see their own students'
		// work on assignments shared with them.
		$scope           = PressPrimer_Assignment_Access_Service::submission_scope_sql( get_current_user_id(), 's', 'a' );
		$where_clauses[] = $scope['sql'];
		$where_values    = array_merge( $where_values, $scope['args'] );

		// 2.1: Score range filter. Either bound excludes un-graded rows
		// (s.score IS NULL); the explicit IS NOT NULL is added when either
		// bound is set, mirroring the REST endpoint and the 006 spec.
		// Invalid (non-numeric) values are silently ignored — list tables
		// don't surface validation errors for query-string params.
		$score_constraint_added = false;

		$score_min_raw = isset( $_GET['score_min'] ) ? sanitize_text_field( wp_unslash( $_GET['score_min'] ) ) : '';
		if ( '' !== $score_min_raw && is_numeric( $score_min_raw ) ) {
			$where_clauses[]        = 's.score >= %f';
			$where_values[]         = (float) $score_min_raw;
			$score_constraint_added = true;
		}

		$score_max_raw = isset( $_GET['score_max'] ) ? sanitize_text_field( wp_unslash( $_GET['score_max'] ) ) : '';
		if ( '' !== $score_max_raw && is_numeric( $score_max_raw ) ) {
			$where_clauses[]        = 's.score <= %f';
			$where_values[]         = (float) $score_max_raw;
			$score_constraint_added = true;
		}

		if ( $score_constraint_added ) {
			$where_clauses[] = 's.score IS NOT NULL';
		}

		// Result filter: passed, not passed, or one of the selected assignment's results.
		$result = $this->get_result_filter();
		if ( 'passed' === $result ) {
			$where_clauses[] = 's.passed = 1';
		} elseif ( 'not_passed' === $result ) {
			$where_clauses[] = 's.passed = 0';
		} elseif ( '' !== $result ) {
			$where_clauses[] = 's.verdict_key = %s';
			$where_values[]  = substr( $result, strlen( 'result:' ) );
		}

		// Graded by. Grades from before 3.0 don't say, and are teachers'.
		$graded_by = $this->get_graded_by_filter();
		if ( 'ai' === $graded_by ) {
			$where_clauses[] = "s.status IN ('graded', 'returned') AND s.graded_by = 'ai'";
		} elseif ( 'teacher' === $graded_by ) {
			$where_clauses[] = "s.status IN ('graded', 'returned') AND ( s.graded_by IS NULL OR s.graded_by <> 'ai' )";
		}

		// 2.1: Has-feedback filter. TRIM handles whitespace-only content;
		// HTML wrappers like "<p></p>" are not stripped (rare in practice
		// and stripping HTML in the query would prevent index use).
		$has_feedback_raw = isset( $_GET['has_feedback'] ) ? sanitize_key( wp_unslash( $_GET['has_feedback'] ) ) : '';
		if ( in_array( $has_feedback_raw, [ 'yes', '1', 'true' ], true ) ) {
			$where_clauses[] = '(s.feedback IS NOT NULL AND TRIM(s.feedback) != %s)';
			$where_values[]  = '';
		} elseif ( in_array( $has_feedback_raw, [ 'no', '0', 'false' ], true ) ) {
			$where_clauses[] = '(s.feedback IS NULL OR TRIM(s.feedback) = %s)';
			$where_values[]  = '';
		}

		// 2.1: submitted_at date range filter. submitted_to normalized to
		// end-of-day so the day is fully inclusive. Invalid dates are
		// silently ignored.
		$submitted_from_raw = isset( $_GET['submitted_from'] ) ? sanitize_text_field( wp_unslash( $_GET['submitted_from'] ) ) : '';
		if ( '' !== $submitted_from_raw ) {
			$ts = strtotime( $submitted_from_raw );
			if ( false !== $ts ) {
				$where_clauses[] = 's.submitted_at >= %s';
				$where_values[]  = gmdate( 'Y-m-d 00:00:00', $ts );
			}
		}

		$submitted_to_raw = isset( $_GET['submitted_to'] ) ? sanitize_text_field( wp_unslash( $_GET['submitted_to'] ) ) : '';
		if ( '' !== $submitted_to_raw ) {
			$ts = strtotime( $submitted_to_raw );
			if ( false !== $ts ) {
				$where_clauses[] = 's.submitted_at <= %s';
				$where_values[]  = gmdate( 'Y-m-d 23:59:59', $ts );
			}
		}

		// Build orderby and order.
		$allowed_orderby = [ 'id', 'status', 'submitted_at', 'score' ];
		$orderby         = isset( $_GET['orderby'] ) && '' !== $_GET['orderby'] ? sanitize_key( wp_unslash( $_GET['orderby'] ) ) : 'submitted_at';
		$orderby         = in_array( $orderby, $allowed_orderby, true ) ? $orderby : 'submitted_at';
		$order           = isset( $_GET['order'] ) && '' !== $_GET['order'] ? strtoupper( sanitize_key( wp_unslash( $_GET['order'] ) ) ) : 'DESC';
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		if ( ! in_array( $order, [ 'ASC', 'DESC' ], true ) ) {
			$order = 'DESC';
		}

		// Build WHERE SQL.
		$where_sql = ! empty( $where_clauses )
			? 'WHERE ' . implode( ' AND ', $where_clauses )
			: '';

		// Prefix the orderby with s. for the submissions table.
		$order_sql = sanitize_sql_orderby( "s.{$orderby} {$order}" );
		$order_sql = $order_sql ? "ORDER BY {$order_sql}" : 'ORDER BY s.submitted_at DESC';

		// Get total count.
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names and validated clauses safely constructed.
		$count_query = "SELECT COUNT(*) FROM {$sub_table} s LEFT JOIN {$asg_table} a ON s.assignment_id = a.id LEFT JOIN {$wpdb->users} u ON s.user_id = u.ID {$where_sql}";

		if ( ! empty( $where_values ) ) {
			$count_query = $wpdb->prepare( $count_query, $where_values ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$total_items = $wpdb->get_var( $count_query ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared

		// Get items with joins for user and assignment data.
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names and validated clauses safely constructed.
		$items_query  = "SELECT s.*, a.title AS assignment_title, a.max_points, u.display_name AS student_name, u.user_email AS student_email FROM {$sub_table} s LEFT JOIN {$asg_table} a ON s.assignment_id = a.id LEFT JOIN {$wpdb->users} u ON s.user_id = u.ID {$where_sql} {$order_sql} LIMIT %d OFFSET %d";
		$query_values = array_merge( $where_values, [ $per_page, $offset ] );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$items = $wpdb->get_results(
			$wpdb->prepare( $items_query, $query_values ) // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared
		);

		$items = $items ? $items : [];

		// Tags, the row filters (documented in PressPrimer_Assignment_Submission_Rows),
		// then hidden identities masked.
		$items = PressPrimer_Assignment_Submission_Rows::prepare( $items, 'list', get_current_user_id() );

		$this->items = $items;

		$this->set_pagination_args(
			[
				'total_items' => $total_items,
				'per_page'    => $per_page,
				'total_pages' => ceil( $total_items / $per_page ),
			]
		);

		$columns               = $this->get_columns();
		$hidden                = get_hidden_columns( $this->screen );
		$sortable              = $this->get_sortable_columns();
		$this->_column_headers = [ $columns, $hidden, $sortable ];
	}

	/**
	 * Render checkbox column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_cb( $item ) {
		return sprintf( '<input type="checkbox" name="submissions[]" value="%d" />', $item->id );
	}

	/**
	 * Render ID column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_id( $item ) {
		return sprintf( '<strong>%d</strong>', $item->id );
	}

	/**
	 * Render student column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_student( $item ) {
		// Addons can flag a row as anonymous (e.g., Enterprise's anonymous
		// grading mask). In that case render the name as plain bold text
		// — no edit-user anchor, since that would resolve to the
		// student's profile and break the mask.
		if ( ! empty( $item->is_anonymous ) ) {
			$display = ! empty( $item->student_name )
				? $item->student_name
				: __( 'Unknown User', 'pressprimer-assignment' );

			return sprintf( '<strong>%s</strong>', esc_html( $display ) );
		}

		if ( ! empty( $item->student_name ) ) {
			return sprintf(
				'<a href="%s">%s</a>',
				esc_url( get_edit_user_link( $item->user_id ) ),
				esc_html( $item->student_name )
			);
		}

		return esc_html__( 'Unknown User', 'pressprimer-assignment' );
	}

	/**
	 * Render assignment column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_assignment( $item ) {
		if ( ! empty( $item->assignment_title ) ) {
			// Build row actions.
			$actions = [];

			$actions['view'] = sprintf(
				'<a href="%s">%s</a>',
				esc_url(
					add_query_arg(
						[
							'page'       => 'pressprimer-assignment-submissions',
							'action'     => 'view',
							'submission' => $item->id,
						],
						admin_url( 'admin.php' )
					)
				),
				esc_html__( 'View', 'pressprimer-assignment' )
			);

			$actions['delete'] = sprintf(
				'<a href="%s" class="submitdelete" onclick="return confirm(\'%s\')">%s</a>',
				esc_url(
					wp_nonce_url(
						add_query_arg(
							[
								'page'       => 'pressprimer-assignment-submissions',
								'action'     => 'delete',
								'submission' => $item->id,
							],
							admin_url( 'admin.php' )
						),
						'delete-submission_' . $item->id
					)
				),
				esc_js( __( 'Are you sure you want to delete this submission?', 'pressprimer-assignment' ) ),
				esc_html__( 'Delete', 'pressprimer-assignment' )
			);

			return sprintf(
				'<a href="%s">%s</a>%s',
				esc_url(
					add_query_arg(
						[
							'page'       => 'pressprimer-assignment-assignments',
							'action'     => 'edit',
							'assignment' => $item->assignment_id,
						],
						admin_url( 'admin.php' )
					)
				),
				esc_html( $item->assignment_title ),
				$this->row_actions( $actions )
			);
		}

		return '&#8212;';
	}

	/**
	 * Render status column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_status( $item ) {
		$statuses = [
			'draft'     => __( 'Draft', 'pressprimer-assignment' ),
			'submitted' => __( 'Submitted', 'pressprimer-assignment' ),
			'grading'   => __( 'Grading', 'pressprimer-assignment' ),
			'graded'    => __( 'Graded', 'pressprimer-assignment' ),
			'returned'  => __( 'Returned', 'pressprimer-assignment' ),
		];

		$label = isset( $statuses[ $item->status ] ) ? esc_html( $statuses[ $item->status ] ) : '&#8212;';

		return $label . PressPrimer_Assignment_Submission_Rows::render_tags( isset( $item->tags ) ? $item->tags : [] );
	}

	/**
	 * Render files column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_files( $item ) {
		return (int) $item->file_count;
	}

	/**
	 * Render grade column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_score( $item ) {
		$grade = PressPrimer_Assignment_Content_Utils::format_grade( $item, $item );

		return '' === $grade ? '&#8212;' : esc_html( $grade );
	}

	/**
	 * Render submitted_at column
	 *
	 * @since 1.0.0
	 *
	 * @param object $item Submission row object.
	 * @return string Column content.
	 */
	public function column_submitted_at( $item ) {
		if ( empty( $item->submitted_at ) ) {
			return '&#8212;';
		}

		$timestamp = strtotime( $item->submitted_at . ' UTC' );
		$time_diff = time() - $timestamp;

		if ( $time_diff < DAY_IN_SECONDS ) {
			return sprintf(
				'<abbr title="%s">%s</abbr>',
				esc_attr( wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $timestamp ) ),
				/* translators: %s: human-readable time difference */
				sprintf( esc_html__( '%s ago', 'pressprimer-assignment' ), human_time_diff( $timestamp ) )
			);
		}

		return wp_date( get_option( 'date_format' ), $timestamp );
	}

	/**
	 * Render filters above table
	 *
	 * @since 1.0.0
	 *
	 * @param string $which Top or bottom of table.
	 */
	protected function extra_tablenav( $which ) {
		if ( 'top' !== $which ) {
			return;
		}

		?>
		<div class="alignleft actions">
			<?php
			$this->render_status_filter();
			$this->render_assignment_filter();
			$this->render_result_filter();
			$this->render_graded_by_filter();
			$this->render_score_filter();
			$this->render_has_feedback_filter();
			$this->render_date_filter();
			submit_button( __( 'Filter', 'pressprimer-assignment' ), '', 'filter_action', false );
			$this->render_reset_link();
			?>
		</div>
		<?php
	}

	/**
	 * Render status filter dropdown
	 *
	 * @since 1.0.0
	 */
	private function render_status_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$current_status = isset( $_GET['status'] ) && '' !== $_GET['status'] ? sanitize_key( wp_unslash( $_GET['status'] ) ) : 'all';

		$statuses = [
			'all'       => __( 'All Statuses', 'pressprimer-assignment' ),
			'submitted' => __( 'Submitted', 'pressprimer-assignment' ),
			'grading'   => __( 'Grading', 'pressprimer-assignment' ),
			'graded'    => __( 'Graded', 'pressprimer-assignment' ),
			'returned'  => __( 'Returned', 'pressprimer-assignment' ),
		];

		?>
		<label class="screen-reader-text" for="filter-by-status"><?php esc_html_e( 'Filter by status', 'pressprimer-assignment' ); ?></label>
		<select name="status" id="filter-by-status">
			<?php foreach ( $statuses as $value => $label ) : ?>
				<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $current_status, $value ); ?>>
					<?php echo esc_html( $label ); ?>
				</option>
			<?php endforeach; ?>
		</select>
		<?php
	}

	/**
	 * Render assignment filter dropdown
	 *
	 * @since 1.0.0
	 */
	private function render_assignment_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$current_assignment = isset( $_GET['assignment'] ) ? absint( wp_unslash( $_GET['assignment'] ) ) : 0;

		// Get list of assignments (scoped to user's own for manage_own users).
		$find_args = [
			'order_by' => 'title',
			'order'    => 'ASC',
			'where'    => [],
		];

		$shared_ids = [];
		if ( ! current_user_can( PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			$find_args['where']['author_id'] = get_current_user_id();
			$shared_ids                      = PressPrimer_Assignment_Capabilities::get_shared_assignment_ids();
		}

		$assignments = PressPrimer_Assignment_Assignment::find( $find_args );

		// Add assignments shared with this teacher, keeping the title order.
		if ( $shared_ids ) {
			$own_ids = array_map( 'intval', wp_list_pluck( $assignments, 'id' ) );
			foreach ( array_diff( $shared_ids, $own_ids ) as $shared_id ) {
				$shared = PressPrimer_Assignment_Assignment::get( $shared_id );
				if ( $shared ) {
					$assignments[] = $shared;
				}
			}
			usort(
				$assignments,
				static function ( $a, $b ) {
					return strcasecmp( $a->title, $b->title );
				}
			);
		}

		?>
		<label class="screen-reader-text" for="filter-by-assignment"><?php esc_html_e( 'Filter by assignment', 'pressprimer-assignment' ); ?></label>
		<select name="assignment" id="filter-by-assignment">
			<option value=""><?php esc_html_e( 'All Assignments', 'pressprimer-assignment' ); ?></option>
			<?php foreach ( $assignments as $assignment ) : ?>
				<option value="<?php echo esc_attr( $assignment->id ); ?>" <?php selected( $current_assignment, $assignment->id ); ?>>
					<?php echo esc_html( $assignment->title ); ?>
				</option>
			<?php endforeach; ?>
		</select>
		<?php
	}

	/**
	 * Get the results of the assignment the list is filtered by
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Results, or an empty array unless it's a qualitative assignment the user may see.
	 */
	private function get_filtered_scale() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$assignment_id = isset( $_GET['assignment'] ) ? absint( wp_unslash( $_GET['assignment'] ) ) : 0;
		$assignment    = $assignment_id ? PressPrimer_Assignment_Assignment::get( $assignment_id ) : null;

		return $assignment && PressPrimer_Assignment_Access_Service::can_view_assignment( $assignment, get_current_user_id() )
			? $assignment->get_grading_scale()
			: [];
	}

	/**
	 * Get the active result filter
	 *
	 * @since 3.0.0
	 *
	 * @return string 'passed', 'not_passed', 'result:{key}' for a result of the selected assignment, or ''.
	 */
	private function get_result_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$result  = isset( $_GET['result'] ) ? sanitize_text_field( wp_unslash( $_GET['result'] ) ) : '';
		$allowed = [ 'passed', 'not_passed' ];

		foreach ( $this->get_filtered_scale() as $entry ) {
			$allowed[] = 'result:' . $entry['key'];
		}

		return in_array( $result, $allowed, true ) ? $result : '';
	}

	/**
	 * Render result filter dropdown
	 *
	 * @since 3.0.0
	 */
	private function render_result_filter() {
		$current = $this->get_result_filter();
		$scale   = $this->get_filtered_scale();
		$options = [
			''           => __( 'Any result', 'pressprimer-assignment' ),
			'passed'     => __( 'Passed', 'pressprimer-assignment' ),
			'not_passed' => __( 'Not passed', 'pressprimer-assignment' ),
		];

		?>
		<label class="screen-reader-text" for="filter-by-result"><?php esc_html_e( 'Filter by result', 'pressprimer-assignment' ); ?></label>
		<select name="result" id="filter-by-result">
			<?php foreach ( $options as $value => $label ) : ?>
				<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $current, $value ); ?>>
					<?php echo esc_html( $label ); ?>
				</option>
			<?php endforeach; ?>
			<?php if ( $scale ) : ?>
				<optgroup label="<?php esc_attr_e( 'Results of this assignment', 'pressprimer-assignment' ); ?>">
					<?php foreach ( $scale as $entry ) : ?>
						<option value="<?php echo esc_attr( 'result:' . $entry['key'] ); ?>" <?php selected( $current, 'result:' . $entry['key'] ); ?>>
							<?php echo esc_html( $entry['label'] ); ?>
						</option>
					<?php endforeach; ?>
				</optgroup>
			<?php endif; ?>
		</select>
		<?php
	}

	/**
	 * Get the active "graded by" filter
	 *
	 * @since 3.0.0
	 *
	 * @return string 'teacher', 'ai' or ''.
	 */
	private function get_graded_by_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$graded_by = isset( $_GET['graded_by'] ) ? sanitize_key( wp_unslash( $_GET['graded_by'] ) ) : '';

		return in_array( $graded_by, [ 'teacher', 'ai' ], true ) ? $graded_by : '';
	}

	/**
	 * Render "graded by" filter dropdown
	 *
	 * @since 3.0.0
	 */
	private function render_graded_by_filter() {
		$current = $this->get_graded_by_filter();
		$options = [
			''        => __( 'Graded by anyone', 'pressprimer-assignment' ),
			'teacher' => __( 'Graded by teachers', 'pressprimer-assignment' ),
			'ai'      => __( 'Graded by AI', 'pressprimer-assignment' ),
		];

		?>
		<label class="screen-reader-text" for="filter-by-graded-by"><?php esc_html_e( 'Filter by who graded', 'pressprimer-assignment' ); ?></label>
		<select name="graded_by" id="filter-by-graded-by">
			<?php foreach ( $options as $value => $label ) : ?>
				<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $current, $value ); ?>>
					<?php echo esc_html( $label ); ?>
				</option>
			<?php endforeach; ?>
		</select>
		<?php
	}

	/**
	 * Render score range filter (min/max number inputs)
	 *
	 * @since 2.1.0
	 */
	private function render_score_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$score_min = isset( $_GET['score_min'] ) ? sanitize_text_field( wp_unslash( $_GET['score_min'] ) ) : '';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$score_max = isset( $_GET['score_max'] ) ? sanitize_text_field( wp_unslash( $_GET['score_max'] ) ) : '';

		?>
		<label class="screen-reader-text" for="filter-by-score-min"><?php esc_html_e( 'Filter by minimum score', 'pressprimer-assignment' ); ?></label>
		<input type="number" name="score_min" id="filter-by-score-min" class="small-text" value="<?php echo esc_attr( $score_min ); ?>" placeholder="<?php esc_attr_e( 'Min', 'pressprimer-assignment' ); ?>" min="0">

		<label class="screen-reader-text" for="filter-by-score-max"><?php esc_html_e( 'Filter by maximum score', 'pressprimer-assignment' ); ?></label>
		<input type="number" name="score_max" id="filter-by-score-max" class="small-text" value="<?php echo esc_attr( $score_max ); ?>" placeholder="<?php esc_attr_e( 'Max', 'pressprimer-assignment' ); ?>" min="0">
		<?php
	}

	/**
	 * Render has-feedback filter dropdown
	 *
	 * @since 2.1.0
	 */
	private function render_has_feedback_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$current = isset( $_GET['has_feedback'] ) ? sanitize_key( wp_unslash( $_GET['has_feedback'] ) ) : '';

		$options = [
			''    => __( 'Any feedback', 'pressprimer-assignment' ),
			'yes' => __( 'Has feedback', 'pressprimer-assignment' ),
			'no'  => __( 'No feedback', 'pressprimer-assignment' ),
		];

		?>
		<label class="screen-reader-text" for="filter-by-has-feedback"><?php esc_html_e( 'Filter by feedback presence', 'pressprimer-assignment' ); ?></label>
		<select name="has_feedback" id="filter-by-has-feedback">
			<?php foreach ( $options as $value => $label ) : ?>
				<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $current, $value ); ?>>
					<?php echo esc_html( $label ); ?>
				</option>
			<?php endforeach; ?>
		</select>
		<?php
	}

	/**
	 * Render submitted-date range filter (from/to date inputs)
	 *
	 * @since 2.1.0
	 */
	private function render_date_filter() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$from = isset( $_GET['submitted_from'] ) ? sanitize_text_field( wp_unslash( $_GET['submitted_from'] ) ) : '';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only filter state.
		$to = isset( $_GET['submitted_to'] ) ? sanitize_text_field( wp_unslash( $_GET['submitted_to'] ) ) : '';

		?>
		<label for="filter-by-submitted-from"><?php esc_html_e( 'Submitted:', 'pressprimer-assignment' ); ?></label>
		<input type="date" name="submitted_from" id="filter-by-submitted-from" value="<?php echo esc_attr( $from ); ?>" aria-label="<?php esc_attr_e( 'Filter by submitted date (from)', 'pressprimer-assignment' ); ?>">

		<label for="filter-by-submitted-to">
			<?php
			echo esc_html_x(
				'to',
				'date range separator between the from and to date filters',
				'pressprimer-assignment'
			);
			?>
		</label>
		<input type="date" name="submitted_to" id="filter-by-submitted-to" value="<?php echo esc_attr( $to ); ?>" aria-label="<?php esc_attr_e( 'Filter by submitted date (to)', 'pressprimer-assignment' ); ?>">
		<?php
	}

	/**
	 * Render the Reset Filters link, only when at least one filter is active.
	 *
	 * @since 2.1.0
	 */
	private function render_reset_link() {
		$filter_keys = [ 'status', 'assignment', 'result', 'graded_by', 'score_min', 'score_max', 'has_feedback', 'submitted_from', 'submitted_to', 's' ];
		$has_filter  = false;
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only filter state for display.
		foreach ( $filter_keys as $key ) {
			if ( ! isset( $_GET[ $key ] ) ) {
				continue;
			}
			$value = sanitize_text_field( wp_unslash( $_GET[ $key ] ) );
			if ( '' !== $value && 'all' !== $value ) {
				$has_filter = true;
				break;
			}
		}
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		if ( ! $has_filter ) {
			return;
		}

		$reset_url = admin_url( 'admin.php?page=pressprimer-assignment-submissions' );
		?>
		<a href="<?php echo esc_url( $reset_url ); ?>" class="button">
			<?php esc_html_e( 'Reset Filters', 'pressprimer-assignment' ); ?>
		</a>
		<?php
	}
}
