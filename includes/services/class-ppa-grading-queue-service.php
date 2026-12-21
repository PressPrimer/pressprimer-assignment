<?php
/**
 * Grading queue service
 *
 * Provides data access for the cross-assignment grading queue,
 * including pending submission retrieval with filters, badge count,
 * and sequential grading navigation.
 *
 * @package PressPrimer_Assignment
 * @subpackage Services
 * @since 1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Grading queue service class
 *
 * Retrieves submissions awaiting grading across all assignments,
 * respecting teacher ownership filters for the Educator addon.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Grading_Queue_Service {

	/**
	 * Allowed order-by fields mapping
	 *
	 * Maps API parameter names to safe SQL column references.
	 *
	 * @since 1.0.0
	 * @var array
	 */
	private static $allowed_orderby = [
		'submitted_at'     => 's.submitted_at',
		'assignment_title' => 'a.title',
		'status'           => 's.status',
	];

	/**
	 * Get pending submissions for grading queue
	 *
	 * Retrieves submissions with status "submitted" or "grading"
	 * across all accessible assignments. Supports filtering by
	 * assignment, status, and student search.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args {
	 *     Query arguments.
	 *
	 *     @type int|null $assignment_id Filter by assignment ID.
	 *     @type array    $status        Status filter. Default ['submitted', 'grading'].
	 *     @type string   $search        Search by student name or email.
	 *     @type string   $orderby       Order by field. Default 'submitted_at'.
	 *     @type string   $order         Sort direction. Default 'ASC'.
	 *     @type int      $per_page      Items per page. Default 50.
	 *     @type int      $page          Page number. Default 1.
	 * }
	 * @return array {
	 *     @type array $items Array of submission objects.
	 *     @type int   $total Total count of matching submissions.
	 *     @type int   $page  Current page.
	 *     @type int   $pages Total pages.
	 * }
	 */
	public static function get_queue( $args = [] ) {
		global $wpdb;

		$defaults = [
			'assignment_id' => null,
			'status'        => [ 'submitted', 'grading', 'graded' ],
			'search'        => '',
			'orderby'       => 'submitted_at',
			'order'         => 'ASC',
			'per_page'      => 50,
			'page'          => 1,
		];

		$args    = wp_parse_args( $args, $defaults );
		$user_id = get_current_user_id();

		$submissions_table = $wpdb->prefix . 'ppa_submissions';
		$assignments_table = $wpdb->prefix . 'ppa_assignments';

		$assignment_id = ! empty( $args['assignment_id'] ) ? absint( $args['assignment_id'] ) : 0;
		$latest        = self::get_latest_join( $assignment_id );

		if ( null === $latest ) {
			return [
				'items' => [],
				'total' => 0,
				'page'  => 1,
				'pages' => 0,
			];
		}

		// Status filter.
		$statuses       = (array) $args['status'];
		$valid_statuses = [ 'submitted', 'grading', 'graded', 'returned' ];
		$statuses       = array_intersect( $statuses, $valid_statuses );

		if ( empty( $statuses ) ) {
			$statuses = [ 'submitted', 'grading', 'graded' ];
		}

		$status_placeholders = implode( ',', array_fill( 0, count( $statuses ), '%s' ) );
		$where_sql           = "WHERE s.status IN ({$status_placeholders})";
		$where_params        = array_values( $statuses );
		$user_join           = '';

		// Search by student name or email, in SQL so paging and the total
		// are right. Anonymous submissions never match.
		$search = isset( $args['search'] ) ? sanitize_text_field( $args['search'] ) : '';
		if ( '' !== $search ) {
			$like_term = '%' . $wpdb->esc_like( $search ) . '%';
			$exclusion = PressPrimer_Assignment_Access_Service::anonymous_search_exclusion( $user_id, 's' );
			$user_join = "LEFT JOIN {$wpdb->users} u ON u.ID = s.user_id";

			$where_sql   .= ' AND (u.display_name LIKE %s OR u.user_email LIKE %s)';
			$where_params = array_merge( $where_params, [ $like_term, $like_term ] );

			if ( '' !== $exclusion['sql'] ) {
				$where_sql   .= ' AND ' . $exclusion['sql'];
				$where_params = array_merge( $where_params, $exclusion['args'] );
			}
		}

		// Pagination.
		$per_page = min( absint( $args['per_page'] ), 100 );
		$page     = max( 1, absint( $args['page'] ) );
		$offset   = ( $page - 1 ) * $per_page;

		// Validate orderby.
		$orderby_key = isset( self::$allowed_orderby[ $args['orderby'] ] )
			? $args['orderby']
			: 'submitted_at';

		$is_asc = 'ASC' === strtoupper( $args['order'] );

		// Params follow placeholder order: the latest-submission join first, then the outer WHERE.
		$count_params = array_merge( $latest['params'], $where_params );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$total = (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic (scope + statuses + search).
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions_table} s JOIN {$assignments_table} a ON s.assignment_id = a.id {$latest['sql']} {$user_join} {$where_sql}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, JOIN and WHERE built with placeholders.
				$count_params
			)
		);

		// Main query with explicit ASC/DESC branches.
		$select_fields = 's.id, s.uuid, s.assignment_id, s.user_id, s.status,
			s.submitted_at, s.created_at, s.submission_number,
			a.title AS assignment_title, a.max_points';

		$limit_params = array_merge( $latest['params'], $where_params, [ $per_page, $offset ] );
		$orderby_col  = self::$allowed_orderby[ $orderby_key ];

		if ( $is_asc ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$rows = $wpdb->get_results(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic (scope + statuses + search + pagination).
				$wpdb->prepare(
					"SELECT {$select_fields} FROM {$submissions_table} s JOIN {$assignments_table} a ON s.assignment_id = a.id {$latest['sql']} {$user_join} {$where_sql} ORDER BY {$orderby_col} ASC LIMIT %d OFFSET %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, columns from validated whitelist.
					$limit_params
				)
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$rows = $wpdb->get_results(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic (scope + statuses + search + pagination).
				$wpdb->prepare(
					"SELECT {$select_fields} FROM {$submissions_table} s JOIN {$assignments_table} a ON s.assignment_id = a.id {$latest['sql']} {$user_join} {$where_sql} ORDER BY {$orderby_col} DESC LIMIT %d OFFSET %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix, columns from validated whitelist.
					$limit_params
				)
			);
		}

		if ( empty( $rows ) ) {
			$rows = [];
		}

		// Enrich rows with user data.
		$items = self::enrich_with_user_data( $rows );

		/**
		 * Filters a row in the grading queue list before rendering.
		 *
		 * Addons can rewrite identity fields (`student_name`, `student_email`,
		 * `user_id`) and set `is_anonymous = true` to signal that the row
		 * should render without identity-revealing affordances. Mirrors the
		 * submissions-list filter; used by the Enterprise addon to apply
		 * per-assignment anonymous grading masking.
		 *
		 * @since 2.1.0
		 * @since 2.2.5 Applied in the queue service instead of the list table.
		 *
		 * @param object $item Grading queue row object.
		 */
		foreach ( $items as $i => $item ) {
			$items[ $i ] = apply_filters( 'pressprimer_assignment_grading_queue_row', $item );
		}

		return [
			'items' => $items,
			'total' => $total,
			'page'  => $page,
			'pages' => $per_page > 0 ? (int) ceil( $total / $per_page ) : 0,
		];
	}

	/**
	 * Get count of pending submissions for menu badge
	 *
	 * Returns the number of submissions waiting in the grading queue
	 * that the current user may open.
	 *
	 * @since 1.0.0
	 *
	 * @return int Pending submission count.
	 */
	public static function get_pending_count() {
		global $wpdb;

		$submissions_table = $wpdb->prefix . 'ppa_submissions';
		$latest            = self::get_latest_join( 0 );

		if ( null === $latest ) {
			return 0;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic (scope + 3 statuses).
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions_table} s {$latest['sql']} WHERE s.status IN (%s, %s, %s)", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, JOIN built with placeholders.
				array_merge( $latest['params'], [ 'submitted', 'grading', 'graded' ] )
			)
		);
	}

	/**
	 * Get next submission in queue after grading
	 *
	 * Returns the next oldest pending submission ID the current user may
	 * open, for sequential grading.
	 *
	 * @since 1.0.0
	 *
	 * @param int $current_id Current submission ID being graded.
	 * @return int|null Next submission ID or null if queue is empty.
	 */
	public static function get_next_in_queue( $current_id ) {
		global $wpdb;

		$submissions_table = $wpdb->prefix . 'ppa_submissions';
		$current_id        = absint( $current_id );
		$latest            = self::get_latest_join( 0 );

		if ( null === $latest ) {
			return null;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$next_id = $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic (scope + statuses + current_id).
			$wpdb->prepare(
				"SELECT s.id FROM {$submissions_table} s {$latest['sql']} WHERE s.status IN (%s, %s) AND s.id != %d ORDER BY s.submitted_at ASC, s.created_at ASC LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, JOIN built with placeholders.
				array_merge( $latest['params'], [ 'submitted', 'grading', $current_id ] )
			)
		);

		return $next_id ? (int) $next_id : null;
	}

	/**
	 * Build the join that keeps each student's latest submission per assignment
	 *
	 * Only the latest non-draft submission of each (student, assignment)
	 * pair counts, on published assignments, within the current user's
	 * scope (the access service's rule). Once the latest is graded or
	 * returned, older attempts don't resurface.
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id Limit to one assignment, or 0.
	 * @return array|null {
	 *     Null when the legacy accessible-assignments filter leaves nothing.
	 *
	 *     @type string $sql    JOIN clause on the `s` alias, with placeholders.
	 *     @type array  $params Values for its placeholders.
	 * }
	 */
	private static function get_latest_join( $assignment_id ) {
		global $wpdb;

		$submissions_table = $wpdb->prefix . 'ppa_submissions';
		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$scope             = PressPrimer_Assignment_Access_Service::submission_scope_sql( get_current_user_id(), 'sl', 'al' );

		$where  = "al.status = 'published' AND sl.status != 'draft' AND " . $scope['sql'];
		$params = $scope['args'];

		if ( $assignment_id > 0 ) {
			$where   .= ' AND sl.assignment_id = %d';
			$params[] = $assignment_id;
		}

		// The 1.0 filter on accessible assignment IDs still narrows the queue
		// when something hooks it.
		if ( has_filter( 'pressprimer_assignment_accessible_assignment_ids' ) ) {
			$ids = self::get_accessible_assignment_ids();

			if ( empty( $ids ) ) {
				return null;
			}

			$where .= ' AND sl.assignment_id IN (' . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ')';
			$params = array_merge( $params, $ids );
		}

		return [
			'sql'    => "JOIN (SELECT MAX(sl.id) AS latest_id FROM {$submissions_table} sl JOIN {$assignments_table} al ON al.id = sl.assignment_id WHERE {$where} GROUP BY sl.user_id, sl.assignment_id) latest ON s.id = latest.latest_id",
			'params' => $params,
		];
	}

	/**
	 * Get accessible assignment IDs for current user
	 *
	 * Returns the published assignments the current user may view: all of
	 * them for manage_all users, otherwise their own plus those shared with
	 * them.
	 *
	 * @since 1.0.0
	 * @since 2.2.4 Includes assignments shared with teachers.
	 * @since 3.0.0 Uses the access service.
	 *
	 * @return array Array of integer assignment IDs.
	 */
	private static function get_accessible_assignment_ids() {
		global $wpdb;

		$table   = $wpdb->prefix . 'ppa_assignments';
		$user_id = get_current_user_id();

		if ( user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ) ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$ids = $wpdb->get_col(
				"SELECT id FROM {$table} WHERE status = 'published'" // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.
			);
		} elseif ( user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN ) ) {
			$shared_ids = PressPrimer_Assignment_Access_Service::get_shared_assignment_ids( $user_id );
			$shared_sql = $shared_ids ? ' OR id IN (' . implode( ',', array_fill( 0, count( $shared_ids ), '%d' ) ) . ')' : '';

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$ids = $wpdb->get_col(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from shared assignment IDs.
				$wpdb->prepare(
					"SELECT id FROM {$table} WHERE status = 'published' AND (author_id = %d{$shared_sql})", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, $shared_sql is a generated string of %d tokens.
					array_merge( [ $user_id ], $shared_ids )
				)
			);
		} else {
			$ids = [];
		}

		$ids = array_map( 'intval', $ids );

		/**
		 * Filters the list of accessible assignment IDs.
		 *
		 * Addons (e.g., Educator) can use this to further restrict
		 * which assignments a user can access in the grading queue.
		 *
		 * @since 1.0.0
		 *
		 * @param int[] $ids     Array of assignment IDs.
		 * @param int   $user_id Current user ID.
		 */
		return array_values( array_map( 'absint', (array) apply_filters( 'pressprimer_assignment_accessible_assignment_ids', $ids, $user_id ) ) );
	}

	/**
	 * Get assignment list for filter dropdown
	 *
	 * Returns a simplified list of accessible assignments for
	 * use in the queue filter UI.
	 *
	 * @since 1.0.0
	 *
	 * @return array Array of objects with id and title properties.
	 */
	public static function get_assignments_for_filter() {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_assignments';

		// Reuse the accessible IDs logic (includes ownership scoping + addon filter).
		$accessible_ids = self::get_accessible_assignment_ids();

		if ( empty( $accessible_ids ) ) {
			return [];
		}

		$placeholders = implode( ',', array_fill( 0, count( $accessible_ids ), '%d' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, title FROM {$table} WHERE id IN ({$placeholders}) ORDER BY title ASC", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix, $placeholders is a generated string of %d tokens.
				$accessible_ids
			)
		);
	}

	/**
	 * Enrich submission rows with user data
	 *
	 * Adds student name, email, formatted date, and time-ago strings
	 * to each submission row.
	 *
	 * @since 1.0.0
	 *
	 * @param array $rows Array of database row objects.
	 * @return array Enriched row objects.
	 */
	private static function enrich_with_user_data( $rows ) {
		if ( empty( $rows ) ) {
			return [];
		}

		// Collect unique user IDs to batch-load.
		$user_ids = array_unique( array_map( 'intval', wp_list_pluck( $rows, 'user_id' ) ) );

		// Pre-load user data in a single query.
		$users = [];
		foreach ( $user_ids as $uid ) {
			$user_data = get_userdata( $uid );
			if ( $user_data ) {
				$users[ $uid ] = $user_data;
			}
		}

		$date_format = get_option( 'date_format' ) . ' ' . get_option( 'time_format' );

		foreach ( $rows as $row ) {
			$uid  = (int) $row->user_id;
			$user = isset( $users[ $uid ] ) ? $users[ $uid ] : null;

			$row->student_name  = $user ? $user->display_name : __( 'Unknown', 'pressprimer-assignment' );
			$row->student_email = $user ? $user->user_email : '';

			// Use submitted_at if available, fall back to created_at.
			$date_value          = ! empty( $row->submitted_at ) ? $row->submitted_at : $row->created_at;
			$row->formatted_date = $date_value ? wp_date( $date_format, strtotime( $date_value ) ) : '';
			$row->time_ago       = $date_value
				? human_time_diff( strtotime( $date_value ), current_time( 'timestamp' ) )
				: '';

			// Cast numeric fields.
			$row->id                = (int) $row->id;
			$row->assignment_id     = (int) $row->assignment_id;
			$row->user_id           = (int) $row->user_id;
			$row->max_points        = (float) $row->max_points;
			$row->submission_number = (int) $row->submission_number;
		}

		return $rows;
	}
}
