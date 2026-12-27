<?php
/**
 * Statistics service
 *
 * Provides dashboard statistics and chart data for PressPrimer Assignment.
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
 * Statistics service class
 *
 * Queries the database for assignment and submission metrics,
 * caching results with WordPress transients for performance.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Statistics_Service {

	/**
	 * Cache duration for dashboard stats (in seconds)
	 *
	 * @since 1.0.0
	 * @var int
	 */
	const STATS_CACHE_DURATION = 300; // 5 minutes.

	/**
	 * Cache duration for chart data (in seconds)
	 *
	 * @since 1.0.0
	 * @var int
	 */
	const CHART_CACHE_DURATION = 900; // 15 minutes.

	/**
	 * Cache duration for overview stats (in seconds)
	 *
	 * @since 1.0.0
	 * @var int
	 */
	const OVERVIEW_CACHE_DURATION = 3600; // 1 hour.

	/**
	 * Option with the caches' version
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const CACHE_VERSION_OPTION = 'pressprimer_assignment_statistics_version';

	/**
	 * Get the name of a cache
	 *
	 * It has the version in it, so a new version leaves every cache behind.
	 * They can't be deleted by name: with a persistent object cache, they
	 * aren't in the options table.
	 *
	 * @since 3.0.0
	 *
	 * @param string $name What's in it, such as 'overview_all'.
	 * @return string Transient name.
	 */
	private static function get_cache_key( $name ) {
		return 'pressprimer_assignment_' . $name . '_' . get_option( self::CACHE_VERSION_OPTION, '0' );
	}

	/**
	 * Clear all statistics caches
	 *
	 * Call this when assignments or submissions change, so the next request
	 * gets fresh numbers. The old caches expire within an hour.
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Ignores its argument. Also works with a persistent object cache.
	 */
	public static function clear_all_caches() {
		update_option( self::CACHE_VERSION_OPTION, uniqid( '', true ), false );
	}

	/**
	 * Clear the dashboard's statistics
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Clears all statistics caches.
	 */
	public static function clear_dashboard_cache() {
		self::clear_all_caches();
	}

	/**
	 * Clear the activity chart's data
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Clears all statistics caches.
	 */
	public static function clear_activity_chart_cache() {
		self::clear_all_caches();
	}

	/**
	 * Clear the reports' overview
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Clears all statistics caches.
	 */
	public static function clear_overview_cache() {
		self::clear_all_caches();
	}

	/**
	 * Build the submission filter for a user's statistics
	 *
	 * The access service's scope: for a teacher, every submission on the
	 * assignments they created, plus their own students' submissions on
	 * assignments shared with them; for an administrator, every submission
	 * less any add-on conditions. Written against the `s` alias without
	 * joining the assignments table.
	 *
	 * @since 2.2.4
	 * @since 3.0.0 Uses the access service; never null.
	 *
	 * @param int $author_id User ID.
	 * @return array {
	 *     @type string $0 Filter SQL starting with " AND ", with placeholders.
	 *     @type array  $1 Values for the placeholders.
	 * }
	 */
	private function get_teacher_filter( $author_id ) {
		$scope = PressPrimer_Assignment_Access_Service::submission_scope_sql( absint( $author_id ), 's', '' );

		// Always carry a placeholder, so queries with no other values
		// never call prepare() without one.
		if ( empty( $scope['args'] ) ) {
			$scope['sql'] .= ' AND 1 = %d';
			$scope['args'] = [ 1 ];
		}

		return [ ' AND (' . $scope['sql'] . ')', $scope['args'] ];
	}

	/**
	 * Build the submission filter for a statistics query
	 *
	 * Teachers get get_teacher_filter(). Administrators (no author) see
	 * every submission, but conditions added through
	 * pressprimer_assignment_submission_scope_conditions still apply, as on
	 * every list. Results are cached once for all administrators, so those
	 * conditions mustn't depend on which administrator asks.
	 *
	 * @since 3.0.0
	 *
	 * @param int|null $author_id Teacher's user ID, or null for the current
	 *                            user, who has manage_all.
	 * @return array Same as get_teacher_filter().
	 */
	private function get_scope_filter( $author_id ) {
		return $this->get_teacher_filter( $author_id ? $author_id : get_current_user_id() );
	}

	/**
	 * Check whether any assignment a user's statistics cover is graded with results
	 *
	 * Average scores leave those out, so the screens say so.
	 *
	 * @since 3.0.0
	 *
	 * @param int|null $author_id Teacher's user ID, or null for every assignment.
	 * @return bool True when there is one.
	 */
	private function has_qualitative_assignments( $author_id ) {
		global $wpdb;

		$table  = $wpdb->prefix . 'ppa_assignments';
		$filter = '';
		$params = [ 'qualitative' ];

		if ( $author_id ) {
			$shared_ids = PressPrimer_Assignment_Access_Service::get_shared_assignment_ids( absint( $author_id ) );
			$shared_or  = $shared_ids ? ' OR id IN (' . implode( ',', array_fill( 0, count( $shared_ids ), '%d' ) ) . ')' : '';
			$filter     = " AND (author_id = %d{$shared_or})";
			$params     = array_merge( $params, [ absint( $author_id ) ], $shared_ids );
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return (bool) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from shared assignment IDs.
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE grading_type = %s{$filter} LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$params
			)
		);
	}

	/**
	 * Get overview statistics for reports page
	 *
	 * Returns all-time aggregate metrics for the reports overview cards.
	 * Results are cached with a 1-hour transient.
	 *
	 * @since 1.0.0
	 *
	 * @param int|null $author_id Filter by assignment author (null for all).
	 * @return array Overview statistics.
	 */
	public function get_overview_stats( $author_id = null ) {
		$cache_key = self::get_cache_key( 'overview_' . ( $author_id ? absint( $author_id ) : 'all' ) );
		$cached    = get_transient( $cache_key );

		if ( false !== $cached ) {
			return $cached;
		}

		global $wpdb;

		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$submissions_table = $wpdb->prefix . 'ppa_submissions';

		// Build the submission filter (always carries a placeholder).
		list( $assignment_filter, $assignment_params ) = $this->get_scope_filter( $author_id );

		// Total submissions (non-draft).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$total_submissions = (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions_table} s WHERE s.status != 'draft'{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$assignment_params
			)
		);

		// Average score (points only) and pass rate (graded/returned submissions only).
		$score_params = $assignment_params;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$score_row = $wpdb->get_row(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT
					ROUND(AVG( (s.score / NULLIF(COALESCE(s.max_points_at_grading, a.max_points), 0)) * 100 ), 1) AS avg_score,
					ROUND( AVG(s.passed = 1) * 100, 1 ) AS pass_rate
				FROM {$submissions_table} s
				INNER JOIN {$assignments_table} a ON s.assignment_id = a.id
				WHERE s.status IN ('graded', 'returned')
					{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$score_params
			)
		);

		$has_qualitative = $this->has_qualitative_assignments( $author_id );
		$avg_score       = isset( $score_row->avg_score ) ? (float) $score_row->avg_score : 0;
		$pass_rate       = isset( $score_row->pass_rate ) ? (float) $score_row->pass_rate : 0;

		// Results only: there's no average, rather than one of 0%.
		if ( $has_qualitative && ! isset( $score_row->avg_score ) ) {
			$avg_score = null;
		}

		// Average grading turnaround time (submitted_at to graded_at, in hours).
		$time_params = $assignment_params;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$avg_grading_seconds = $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT ROUND(AVG(TIMESTAMPDIFF(SECOND, s.submitted_at, s.graded_at)))
				FROM {$submissions_table} s
				WHERE s.status IN ('graded', 'returned')
					AND s.submitted_at IS NOT NULL
					AND s.graded_at IS NOT NULL
					AND s.graded_at > s.submitted_at
					{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$time_params
			)
		);

		$avg_grading_hours = $avg_grading_seconds ? round( (float) $avg_grading_seconds / 3600, 1 ) : 0;

		$stats = [
			'total_submissions'      => $total_submissions,
			'avg_score'              => $avg_score,
			'pass_rate'              => $pass_rate,
			'avg_grading_time_hours' => $avg_grading_hours,
			'has_qualitative'        => $has_qualitative,
		];

		set_transient( $cache_key, $stats, self::OVERVIEW_CACHE_DURATION );

		return $stats;
	}

	/**
	 * Get assignment performance report data
	 *
	 * Returns per-assignment performance metrics with date range filtering,
	 * search, server-side sorting, and pagination. Mirrors Quiz's
	 * get_quiz_performance() method adapted for assignment data.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args {
	 *     Query arguments.
	 *
	 *     @type string   $date_from Date range start (YYYY-MM-DD).
	 *     @type string   $date_to   Date range end (YYYY-MM-DD).
	 *     @type string   $search    Search term for assignment title.
	 *     @type string   $orderby   Sort column key.
	 *     @type string   $order     Sort direction (ASC/DESC).
	 *     @type int      $per_page  Items per page.
	 *     @type int      $page      Current page number.
	 *     @type int|null $author_id Filter by assignment author.
	 * }
	 * @return array {
	 *     Report data.
	 *
	 *     @type array $items       Array of assignment performance rows.
	 *     @type int   $total       Total matching assignments.
	 *     @type int   $total_pages Total pages.
	 *     @type int   $page        Current page.
	 *     @type bool  $has_qualitative Whether any assignment is graded with results.
	 * }
	 */
	public function get_assignment_performance( $args = [] ) {
		global $wpdb;

		$defaults = [
			'date_from' => null,
			'date_to'   => null,
			'search'    => '',
			'orderby'   => 'submissions',
			'order'     => 'DESC',
			'per_page'  => 20,
			'page'      => 1,
			'author_id' => null,
		];

		$args = wp_parse_args( $args, $defaults );

		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$submissions_table = $wpdb->prefix . 'ppa_submissions';

		$where = [ "a.status = 'published'" ];

		// Author filtering: a teacher's own assignments plus the ones shared
		// with them, counted over the submissions the access service's scope
		// lets them see (their own students' only, on shared ones).
		if ( $args['author_id'] ) {
			$author_id  = absint( $args['author_id'] );
			$shared_ids = PressPrimer_Assignment_Access_Service::get_shared_assignment_ids( $author_id );

			if ( $shared_ids ) {
				$placeholders = implode( ',', array_fill( 0, count( $shared_ids ), '%d' ) );

				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- $placeholders is a generated string of %d tokens.
				$where[] = $wpdb->prepare( "(a.author_id = %d OR a.id IN ({$placeholders}))", array_merge( [ $author_id ], $shared_ids ) );
			} else {
				$where[] = $wpdb->prepare( 'a.author_id = %d', $author_id );
			}
		}

		// Administrators (no author) count every submission, less any
		// add-on scope conditions; see get_scope_filter().
		$scope = PressPrimer_Assignment_Access_Service::submission_scope_sql( $args['author_id'] ? absint( $args['author_id'] ) : get_current_user_id(), 's', 'a' );

		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- The scope is built with placeholders.
		$join_scope = $scope['args'] ? $wpdb->prepare( " AND ({$scope['sql']})", $scope['args'] ) : " AND ({$scope['sql']})";

		// Search by title.
		if ( ! empty( $args['search'] ) ) {
			$where[] = $wpdb->prepare( 'a.title LIKE %s', '%' . $wpdb->esc_like( $args['search'] ) . '%' );
		}

		$where_sql = implode( ' AND ', $where );

		// The dates are the site's days.
		$date_sql  = '';
		$date_from = PressPrimer_Assignment_Content_Utils::site_day_to_utc( $args['date_from'] );
		$date_to   = PressPrimer_Assignment_Content_Utils::site_day_to_utc( $args['date_to'], true );
		if ( $date_from ) {
			$date_sql .= $wpdb->prepare( ' AND s.submitted_at >= %s', $date_from );
		}
		if ( $date_to ) {
			$date_sql .= $wpdb->prepare( ' AND s.submitted_at <= %s', $date_to );
		}

		// All but drafts, and the graded ones for scores and passes.
		$date_where   = "s.status != 'draft'" . $date_sql;
		$graded_where = "s.status IN ('graded', 'returned')" . $date_sql;

		// Column aliases of the query below.
		$sortable = [ 'title', 'submissions', 'avg_score', 'pass_rate', 'awaiting_grading', 'avg_grading_time' ];
		$orderby  = in_array( $args['orderby'], $sortable, true ) ? $args['orderby'] : 'submissions';

		$args['per_page'] = min( 100, max( 1, absint( $args['per_page'] ) ) );
		$args['page']     = max( 1, absint( $args['page'] ) );

		$offset = ( $args['page'] - 1 ) * $args['per_page'];

		// COALESCE: pre-1.10 graded rows have NULL max_points_at_grading
		// and fall back to the live a.max_points value.
		// Main query: LEFT JOIN to include assignments with zero submissions.
		$sql = "SELECT
				a.id,
				a.title,
				a.grading_type,
				a.grading_scale_json,
				COUNT(CASE WHEN {$date_where} THEN s.id END) AS submissions,
				ROUND(AVG(CASE WHEN {$graded_where} THEN (s.score / NULLIF(COALESCE(s.max_points_at_grading, a.max_points), 0)) * 100 END), 1) AS avg_score,
				ROUND(
					(SUM(CASE WHEN {$graded_where} AND s.passed = 1 THEN 1 ELSE 0 END) /
					NULLIF(COUNT(CASE WHEN {$graded_where} THEN s.passed END), 0)) * 100,
				1) AS pass_rate,
				COUNT(CASE WHEN s.status IN ('submitted', 'grading') THEN s.id END) AS awaiting_grading,
				ROUND(AVG(
					CASE WHEN {$graded_where}
						AND s.submitted_at IS NOT NULL
						AND s.graded_at IS NOT NULL
						AND s.graded_at > s.submitted_at
						THEN TIMESTAMPDIFF(SECOND, s.submitted_at, s.graded_at)
					END
				)) AS avg_grading_time
			FROM {$assignments_table} a
			LEFT JOIN {$submissions_table} s ON a.id = s.assignment_id{$join_scope}
			WHERE {$where_sql}
			GROUP BY a.id";

		// Equal rows go by ID, so none shows on two pages.
		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- Table names and prepared conditions.
		if ( 'ASC' === strtoupper( $args['order'] ) ) {
			$results = $wpdb->get_results( $wpdb->prepare( "{$sql} ORDER BY %i ASC, a.id ASC LIMIT %d OFFSET %d", $orderby, $args['per_page'], $offset ) );
		} else {
			$results = $wpdb->get_results( $wpdb->prepare( "{$sql} ORDER BY %i DESC, a.id DESC LIMIT %d OFFSET %d", $orderby, $args['per_page'], $offset ) );
		}
		// phpcs:enable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare

		// Get total count of matching assignments.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Dynamic report queries.
		$total = (int) $wpdb->get_var(
			"SELECT COUNT(*) FROM {$assignments_table} a WHERE {$where_sql}" // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name and validated where clause.
		);

		$distributions = $this->get_verdict_distributions( $results ? $results : [], $graded_where, $scope );

		// Format results.
		$items = [];
		if ( $results ) {
			foreach ( $results as $row ) {
				$items[] = [
					'id'                   => (int) $row->id,
					'title'                => $row->title,
					'submissions'          => (int) $row->submissions,
					'avg_score'            => null !== $row->avg_score ? (float) $row->avg_score : null,
					'pass_rate'            => null !== $row->pass_rate ? (float) $row->pass_rate : null,
					'awaiting_grading'     => (int) $row->awaiting_grading,
					'avg_grading_time'     => null !== $row->avg_grading_time ? (int) $row->avg_grading_time : null,
					'grading_type'         => $row->grading_type,
					'verdict_distribution' => $distributions[ (int) $row->id ] ?? null,
				];
			}
		}

		return [
			'items'           => $items,
			'total'           => $total,
			'total_pages'     => (int) ceil( $total / $args['per_page'] ),
			'page'            => $args['page'],
			'has_qualitative' => $this->has_qualitative_assignments( $args['author_id'] ),
		];
	}

	/**
	 * Count how often each result was given
	 *
	 * @since 3.0.0
	 *
	 * @param object[] $assignments  Rows with id, grading_type and grading_scale_json.
	 * @param string   $graded_where Prepared condition for the submissions to count, on the `s` alias.
	 * @param array    $scope        Submission scope (sql, args) on the `s` and `a` aliases.
	 * @return array[] For each qualitative assignment, by ID: its results in the scale's order, then ones
	 *                 no longer in it, each with key, label, passing and count.
	 */
	private function get_verdict_distributions( $assignments, $graded_where, $scope ) {
		global $wpdb;

		$distributions = [];

		foreach ( $assignments as $row ) {
			if ( 'qualitative' !== $row->grading_type ) {
				continue;
			}

			$scale = json_decode( (string) $row->grading_scale_json, true );

			$distributions[ (int) $row->id ] = [];
			foreach ( is_array( $scale ) ? $scale : [] as $entry ) {
				$distributions[ (int) $row->id ][ $entry['key'] ] = [
					'key'     => $entry['key'],
					'label'   => $entry['label'],
					'passing' => (bool) $entry['passing'],
					'count'   => 0,
				];
			}
		}

		if ( ! $distributions ) {
			return [];
		}

		$ids          = array_keys( $distributions );
		$placeholders = implode( ',', array_fill( 0, count( $ids ), '%d' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$counts = $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT s.assignment_id, s.verdict_key, MAX(s.verdict_label) AS label, MAX(s.passed) AS passed, COUNT(*) AS total
				FROM {$wpdb->prefix}ppa_submissions s
				INNER JOIN {$wpdb->prefix}ppa_assignments a ON s.assignment_id = a.id
				WHERE {$graded_where}
					AND s.verdict_key IS NOT NULL
					AND s.assignment_id IN ({$placeholders})
					AND ({$scope['sql']})
				GROUP BY s.assignment_id, s.verdict_key
				ORDER BY s.verdict_key ASC", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Tables from $wpdb->prefix, conditions built with placeholders.
				array_merge( $ids, $scope['args'] )
			)
		);

		foreach ( $counts ? $counts : [] as $count ) {
			$id  = (int) $count->assignment_id;
			$key = $count->verdict_key;

			if ( ! isset( $distributions[ $id ][ $key ] ) ) {
				$distributions[ $id ][ $key ] = [
					'key'     => $key,
					'label'   => $count->label ? $count->label : $key,
					'passing' => (bool) $count->passed,
				];
			}

			$distributions[ $id ][ $key ]['count'] = (int) $count->total;
		}

		return array_map( 'array_values', $distributions );
	}

	/**
	 * Get dashboard statistics
	 *
	 * Returns summary metrics for the dashboard page.
	 * Results are cached with a 5-minute transient.
	 *
	 * @since 1.0.0
	 *
	 * @param int|null $author_id Filter by assignment author (null for all).
	 * @return array Dashboard statistics.
	 */
	public function get_dashboard_stats( $author_id = null ) {
		$cache_key = self::get_cache_key( 'dashboard_stats_' . ( $author_id ? absint( $author_id ) : 'all' ) );
		$cached    = get_transient( $cache_key );

		if ( false !== $cached ) {
			return $cached;
		}

		global $wpdb;

		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$submissions_table = $wpdb->prefix . 'ppa_submissions';

		$seven_days_ago  = gmdate( 'Y-m-d H:i:s', time() - ( 7 * DAY_IN_SECONDS ) );
		$thirty_days_ago = gmdate( 'Y-m-d H:i:s', time() - ( 30 * DAY_IN_SECONDS ) );

		// --- Total published assignments ---
		if ( $author_id ) {
			$shared_ids = PressPrimer_Assignment_Access_Service::get_shared_assignment_ids( $author_id );
			$shared_or  = $shared_ids ? ' OR id IN (' . implode( ',', array_fill( 0, count( $shared_ids ), '%d' ) ) . ')' : '';

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$total_assignments = (int) $wpdb->get_var(
				// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from shared assignment IDs.
				$wpdb->prepare(
					"SELECT COUNT(*) FROM {$assignments_table} WHERE status = 'published' AND (author_id = %d{$shared_or})", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, $shared_or is a generated string of %d tokens.
					array_merge( [ $author_id ], $shared_ids )
				)
			);
		} else {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$total_assignments = (int) $wpdb->get_var(
				"SELECT COUNT(*) FROM {$assignments_table} WHERE status = 'published'" // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.
			);
		}

		// --- Build the submission filter (always carries a placeholder) ---
		list( $assignment_filter, $assignment_params ) = $this->get_scope_filter( $author_id );

		// --- Recent submissions (7 days) ---
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$recent_submissions = (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions_table} s WHERE s.status != 'draft' AND s.submitted_at >= %s{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				array_merge( [ $seven_days_ago ], $assignment_params )
			)
		);

		// The same number as the Grading menu's badge: the caller's own queue.
		$awaiting_grading = PressPrimer_Assignment_Grading_Queue_Service::get_pending_count();

		// --- Graded in last 7 days ---
		$graded_params   = [];
		$graded_params[] = $seven_days_ago;
		$graded_params   = array_merge( $graded_params, $assignment_params );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$recent_graded = (int) $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions_table} s WHERE s.status IN ('graded', 'returned') AND s.graded_at >= %s{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$graded_params
			)
		);

		// --- Average score (points only) and return rate (7 days) ---
		$avg_params   = [];
		$avg_params[] = $seven_days_ago;
		$avg_params   = array_merge( $avg_params, $assignment_params );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$avg_row = $wpdb->get_row(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT ROUND(AVG( (s.score / NULLIF(COALESCE(s.max_points_at_grading, a.max_points), 0)) * 100 ), 1) AS avg_score,
					COUNT(s.passed) AS total_graded,
					COUNT(CASE WHEN s.status = 'returned' THEN s.passed END) AS total_returned
				FROM {$submissions_table} s
				INNER JOIN {$assignments_table} a ON s.assignment_id = a.id
				WHERE s.status IN ('graded', 'returned')
					AND s.graded_at >= %s
					{$assignment_filter}", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$avg_params
			)
		);

		$has_qualitative    = $this->has_qualitative_assignments( $author_id );
		$recent_avg_score   = isset( $avg_row->avg_score ) ? (float) $avg_row->avg_score : 0;
		$recent_return_rate = 0;

		// Results only: there's no average, rather than one of 0%.
		if ( $has_qualitative && ! isset( $avg_row->avg_score ) ) {
			$recent_avg_score = null;
		}

		if ( $avg_row && $avg_row->total_graded > 0 ) {
			$recent_return_rate = round(
				( (int) $avg_row->total_returned / (int) $avg_row->total_graded ) * 100,
				1
			);
		}

		// --- Popular assignments (top 5 by submissions in last 30 days) ---
		$popular_params   = [];
		$popular_params[] = $thirty_days_ago;
		$popular_params   = array_merge( $popular_params, $assignment_params );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$popular_assignments = $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT a.id, a.title, COUNT(s.id) AS submission_count
				FROM {$assignments_table} a
				INNER JOIN {$submissions_table} s ON a.id = s.assignment_id
				WHERE s.status != 'draft'
					AND s.submitted_at >= %s
					{$assignment_filter}
				GROUP BY a.id, a.title
				ORDER BY submission_count DESC
				LIMIT 5", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$popular_params
			)
		);

		// Format popular assignments.
		$popular = [];
		if ( $popular_assignments ) {
			foreach ( $popular_assignments as $row ) {
				$popular[] = [
					'id'               => (int) $row->id,
					'title'            => $row->title,
					'submission_count' => (int) $row->submission_count,
				];
			}
		}

		$stats = [
			'total_assignments'   => $total_assignments,
			'recent_submissions'  => $recent_submissions,
			'awaiting_grading'    => $awaiting_grading,
			'recent_graded'       => $recent_graded,
			'recent_avg_score'    => $recent_avg_score,
			'recent_return_rate'  => $recent_return_rate,
			'has_qualitative'     => $has_qualitative,
			'popular_assignments' => $popular,
		];

		set_transient( $cache_key, $stats, self::STATS_CACHE_DURATION );

		return $stats;
	}

	/**
	 * Get activity chart data
	 *
	 * Returns daily aggregated submission and score data for the dashboard chart.
	 * Fills in complete date range with zeros for missing days.
	 * Results are cached with a 15-minute transient.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args {
	 *     Optional arguments.
	 *
	 *     @type int      $days      Number of days to include (default 90, max 730).
	 *     @type int|null $author_id Filter by assignment author.
	 * }
	 * @return array {
	 *     Chart data.
	 *
	 *     @type array $data Array of daily data points with date, submissions, avg_score.
	 * }
	 */
	public function get_activity_chart_data( $args = [] ) {
		$days      = isset( $args['days'] ) ? min( absint( $args['days'] ), 730 ) : 90;
		$author_id = isset( $args['author_id'] ) ? $args['author_id'] : null;

		$cache_key = self::get_cache_key( 'chart_' . $days . '_' . ( $author_id ? absint( $author_id ) : 'all' ) );
		$cached    = get_transient( $cache_key );

		if ( false !== $cached ) {
			return $cached;
		}

		global $wpdb;

		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$submissions_table = $wpdb->prefix . 'ppa_submissions';

		// The site's days. The stored times are UTC.
		$today      = new DateTimeImmutable( 'today', wp_timezone() );
		$end_date   = $today->format( 'Y-m-d' );
		$start_date = $today->modify( "-{$days} days" )->format( 'Y-m-d' );
		$start_utc  = PressPrimer_Assignment_Content_Utils::site_day_to_utc( $start_date );
		$end_utc    = PressPrimer_Assignment_Content_Utils::site_day_to_utc( $end_date, true );

		list( $offset_sql, $offset_params ) = $this->get_utc_offset_sql( strtotime( $start_utc . ' UTC' ), strtotime( $end_utc . ' UTC' ) );

		// Build the submission filter (always carries a placeholder).
		list( $assignment_filter, $assignment_params ) = $this->get_scope_filter( $author_id );

		$query_params = array_merge( $offset_params, [ $start_utc, $end_utc ], $assignment_params );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs.
			$wpdb->prepare(
				"SELECT DATE(DATE_ADD(s.submitted_at, INTERVAL {$offset_sql} SECOND)) AS site_day,
					COUNT(*) AS submissions,
					ROUND(AVG(
						CASE WHEN s.score IS NOT NULL AND COALESCE(s.max_points_at_grading, a.max_points) > 0
							THEN (s.score / COALESCE(s.max_points_at_grading, a.max_points)) * 100
							ELSE NULL
						END
					), 1) AS avg_score
				FROM {$submissions_table} s
				INNER JOIN {$assignments_table} a ON s.assignment_id = a.id
				WHERE s.status != 'draft'
					AND s.submitted_at >= %s
					AND s.submitted_at <= %s
					{$assignment_filter}
				GROUP BY site_day
				ORDER BY site_day ASC", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$query_params
			)
		);

		// Index results by date.
		$data_by_date = [];
		if ( $rows ) {
			foreach ( $rows as $row ) {
				$data_by_date[ $row->site_day ] = [
					'submissions' => (int) $row->submissions,
					'avg_score'   => $row->avg_score !== null ? (float) $row->avg_score : null,
				];
			}
		}

		// Fill complete date range.
		$data = $this->fill_date_range( $start_date, $end_date, $data_by_date );

		$result = [
			'data'            => $data,
			'start_date'      => $start_date,
			'end_date'        => $end_date,
			'days'            => $days,
			'has_qualitative' => $this->has_qualitative_assignments( $author_id ),
		];
		set_transient( $cache_key, $result, self::CHART_CACHE_DURATION );

		return $result;
	}

	/**
	 * Get recent submissions
	 *
	 * Returns the most recent submissions for the dashboard activity table.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args {
	 *     Optional arguments.
	 *
	 *     @type int      $per_page  Number of items to return (default 10, max 50).
	 *     @type int|null $author_id Filter by assignment author.
	 * }
	 * @return array {
	 *     @type array $items Array of recent submission data.
	 * }
	 */
	public function get_recent_submissions( $args = [] ) {
		$per_page  = isset( $args['per_page'] ) ? min( absint( $args['per_page'] ), 50 ) : 10;
		$author_id = isset( $args['author_id'] ) ? $args['author_id'] : null;

		global $wpdb;

		$assignments_table = $wpdb->prefix . 'ppa_assignments';
		$submissions_table = $wpdb->prefix . 'ppa_submissions';

		// Build the submission filter (always carries a placeholder).
		list( $assignment_filter, $assignment_params ) = $this->get_scope_filter( $author_id );

		$query_params   = $assignment_params;
		$query_params[] = $per_page;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic param count from assignment IDs + per_page.
			$wpdb->prepare(
				"SELECT s.id, s.assignment_id, s.user_id, s.status,
					s.score, s.max_points_at_grading, s.passed, s.verdict_key, s.verdict_label,
					s.graded_by, s.submitted_at, s.text_content, s.file_count,
					a.title AS assignment_title, a.max_points, a.grading_type
				FROM {$submissions_table} s
				INNER JOIN {$assignments_table} a ON s.assignment_id = a.id
				WHERE s.status != 'draft'
					{$assignment_filter}
				ORDER BY s.submitted_at DESC
				LIMIT %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table from $wpdb->prefix, filter built with placeholders.
				$query_params
			)
		);

		$items = [];

		if ( $rows ) {
			foreach ( $rows as $row ) {
				$user               = get_userdata( (int) $row->user_id );
				$row->student_name  = $user ? $user->display_name : __( 'Unknown', 'pressprimer-assignment' );
				$row->student_email = $user ? $user->user_email : '';
			}

			// The submissions lists' pipeline: tags, the list-row filter,
			// then hidden identities masked.
			$rows = PressPrimer_Assignment_Submission_Rows::prepare( $rows, 'statistics', get_current_user_id() );

			foreach ( $rows as $row ) {
				// Snapshot the per-row max at grading time when present;
				// fall back to live max_points for pre-1.10 rows.
				$effective_max = null !== $row->max_points_at_grading
					? (float) $row->max_points_at_grading
					: (float) $row->max_points;

				$score_percent = null;
				$passed        = null;
				if ( null !== $row->score && $effective_max > 0 ) {
					$score_percent = round( ( (float) $row->score / $effective_max ) * 100, 1 );
				}
				// The result stored at grading time: the assignment's own
				// passing score, after any add-on filters.
				if ( null !== $row->passed ) {
					$passed = (bool) $row->passed;
				}

				// Determine submission type.
				$submission_type = 'file';
				if ( ! empty( $row->text_content ) ) {
					$submission_type = 'text';
				} elseif ( (int) $row->file_count === 0 && empty( $row->text_content ) ) {
					$submission_type = 'file'; // Default fallback.
				}

				$items[] = [
					'id'               => (int) $row->id,
					'assignment_id'    => (int) $row->assignment_id,
					'assignment_title' => $row->assignment_title,
					'user_id'          => (int) $row->user_id,
					'student_name'     => $row->student_name,
					'is_anonymous'     => ! empty( $row->is_anonymous ),
					'identity_hidden'  => ! empty( $row->identity_hidden ),
					'tags'             => $row->tags,
					'score'            => $row->score !== null ? (float) $row->score : null,
					'max_points'       => (float) $row->max_points,
					'score_percent'    => $score_percent,
					'passed'           => $passed,
					'grading_type'     => $row->grading_type,
					'verdict_key'      => $row->verdict_key,
					'verdict_label'    => $row->verdict_label,
					'grade_display'    => PressPrimer_Assignment_Content_Utils::format_grade( $row, $row ),
					'status'           => $row->status,
					'submission_type'  => $submission_type,
					'submitted_at'     => $row->submitted_at,
				];
			}
		}

		return [ 'items' => $items ];
	}

	/**
	 * Build SQL for the site's offset from UTC when a submission came in
	 *
	 * It changes with daylight saving time, and MySQL may not know the time
	 * zones by name.
	 *
	 * @since 3.0.0
	 *
	 * @param int $start Start of the range, as a timestamp.
	 * @param int $end   End of the range.
	 * @return array {
	 *     @type string $0 Expression in seconds on the `s` alias, with placeholders.
	 *     @type array  $1 Values for the placeholders.
	 * }
	 */
	private function get_utc_offset_sql( $start, $end ) {
		$timezone = wp_timezone();
		$offset   = $timezone->getOffset( new DateTimeImmutable( '@' . $start ) );
		$changes  = $timezone->getTransitions( $start, $end );
		$sql      = '';
		$params   = [];

		// The first one is the start of the range. A fixed offset has none.
		foreach ( array_slice( $changes ? $changes : [], 1 ) as $change ) {
			$sql     .= ' WHEN s.submitted_at < %s THEN %d';
			$params[] = gmdate( 'Y-m-d H:i:s', $change['ts'] );
			$params[] = $offset;
			$offset   = $change['offset'];
		}

		$params[] = $offset;

		return [ $sql ? "(CASE{$sql} ELSE %d END)" : '%d', $params ];
	}

	/**
	 * Fill a date range with data
	 *
	 * Creates an array of daily data points for the given range,
	 * filling in zeros for dates with no data.
	 *
	 * @since 1.0.0
	 *
	 * @param string $start_date  Start date (YYYY-MM-DD).
	 * @param string $end_date    End date (YYYY-MM-DD).
	 * @param array  $data_by_date Existing data indexed by date.
	 * @return array Array of data points.
	 */
	private function fill_date_range( $start_date, $end_date, $data_by_date = [] ) {
		$data    = [];
		$current = new DateTime( $start_date, new DateTimeZone( 'UTC' ) );
		$end     = new DateTime( $end_date, new DateTimeZone( 'UTC' ) );

		while ( $current <= $end ) {
			$date_str = $current->format( 'Y-m-d' );

			if ( isset( $data_by_date[ $date_str ] ) ) {
				$data[] = [
					'date'        => $date_str,
					'submissions' => $data_by_date[ $date_str ]['submissions'],
					'avg_score'   => $data_by_date[ $date_str ]['avg_score'],
				];
			} else {
				$data[] = [
					'date'        => $date_str,
					'submissions' => 0,
					'avg_score'   => null,
				];
			}

			$current->modify( '+1 day' );
		}

		return $data;
	}
}
