<?php
/**
 * Access Service
 *
 * One rule for who may see and change assignments, submissions and
 * categories, shared by the REST API, the wp-admin pages and the add-ons.
 *
 * The rule (R23, as in PressPrimer Quiz):
 * - A user with pressprimer_assignment_manage_all may see and change
 *   everything.
 * - An assignment's author sees every submission on it, whoever the
 *   student is.
 * - A teacher sees a submission on someone else's assignment when the
 *   assignment is shared with them (pressprimer_assignment_shared_assignment_ids,
 *   which Educator fills with the assignments distributed to their groups)
 *   and the student is one of theirs (pressprimer_assignment_visible_user_ids).
 *   Without a list of the teacher's students, nothing shared is visible.
 * - Only the author, or a manage_all user, changes an assignment. Sharing
 *   grants grading, never editing.
 * - A teacher uses only the categories and tags they created.
 *
 * Every method takes an explicit user ID and never reads the current user,
 * so the same rule holds in REST requests, wp-admin pages, cron jobs and
 * wp-cli.
 *
 * @package PressPrimer_Assignment
 * @subpackage Services
 * @since 3.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Access service class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Access_Service {

	/**
	 * Per-request memoization of the visibility filter, keyed by user ID.
	 *
	 * @since 3.0.0
	 * @var array<int, int[]|null>
	 */
	private static $visible_user_ids = [];

	/**
	 * Per-request memoization of the sharing filter, keyed by user ID.
	 *
	 * @since 3.0.0
	 * @var array<int, int[]>
	 */
	private static $shared_assignment_ids = [];

	/**
	 * Per-request memoization of the anonymized assignments, keyed by user ID.
	 *
	 * @since 3.0.0
	 * @var array<int, int[]>
	 */
	private static $anonymized_assignment_ids = [];

	/**
	 * Enterprise 2.x's anonymous assignments, or null before they're read.
	 *
	 * @since 3.0.0
	 * @var int[]|null
	 */
	private static $legacy_anonymized_ids = null;

	/**
	 * Forget the memoized visibility and sharing lists.
	 *
	 * Call it after changing group membership or distributions in the same
	 * request as a later access check (tests, imports, bulk tools).
	 *
	 * @since 3.0.0
	 */
	public static function flush_cache() {
		self::$visible_user_ids          = [];
		self::$shared_assignment_ids     = [];
		self::$anonymized_assignment_ids = [];
		self::$legacy_anonymized_ids     = null;
	}

	/**
	 * Check whether a user may edit an assignment.
	 *
	 * Editing covers the assignment's content and settings, its rubric and
	 * its distributions.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|object|int $assignment Assignment or ID.
	 * @param int                                          $user_id    User ID.
	 * @return bool True when the user may edit the assignment.
	 */
	public static function can_edit_assignment( $assignment, $user_id ) {
		$user_id    = absint( $user_id );
		$assignment = self::resolve_assignment( $assignment );

		if ( ! $user_id || ! $assignment ) {
			return false;
		}

		if ( self::can_manage_all( $user_id ) ) {
			return true;
		}

		return self::can_manage_own( $user_id ) && (int) $assignment->author_id === $user_id;
	}

	/**
	 * Check whether a user may link an assignment to an LMS lesson or topic.
	 *
	 * The caller has already checked that the user may edit the lesson.
	 * Unlinking (0) and keeping the assignment already linked are always
	 * allowed; linking a different one needs can_edit_assignment(), so a
	 * teacher links only their own assignments.
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id The assignment being saved; 0 unlinks.
	 * @param int $current_id    The assignment linked now; 0 for none.
	 * @param int $user_id       User ID.
	 * @return bool True when the save may go ahead.
	 */
	public static function can_link_assignment( $assignment_id, $current_id, $user_id ) {
		$assignment_id = absint( $assignment_id );

		if ( 0 === $assignment_id || absint( $current_id ) === $assignment_id ) {
			return true;
		}

		return self::can_edit_assignment( $assignment_id, $user_id );
	}

	/**
	 * Check whether a user may view an assignment.
	 *
	 * Viewing covers reading the assignment and grading its submissions
	 * within can_access_submission()'s limits. Authors and manage_all users
	 * may view; so may teachers the assignment is shared with.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|object|int $assignment Assignment or ID.
	 * @param int                                          $user_id    User ID.
	 * @return bool True when the user may view the assignment.
	 */
	public static function can_view_assignment( $assignment, $user_id ) {
		$user_id    = absint( $user_id );
		$assignment = self::resolve_assignment( $assignment );

		if ( ! $user_id || ! $assignment ) {
			return false;
		}

		if ( self::can_edit_assignment( $assignment, $user_id ) ) {
			return true;
		}

		return self::can_manage_own( $user_id )
			&& in_array( (int) $assignment->id, self::get_shared_assignment_ids( $user_id ), true );
	}

	/**
	 * Check whether a user may see and grade a submission.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission or ID.
	 * @param int                                          $user_id    User ID.
	 * @return bool True when the user may access the submission.
	 */
	public static function can_access_submission( $submission, $user_id ) {
		$user_id    = absint( $user_id );
		$submission = self::resolve_submission( $submission );

		if ( ! $user_id || ! $submission ) {
			return false;
		}

		if ( self::can_manage_all( $user_id ) ) {
			return true;
		}

		if ( ! self::can_manage_own( $user_id ) ) {
			return false;
		}

		$assignment = self::resolve_assignment( (int) $submission->assignment_id );

		if ( ! $assignment ) {
			return false;
		}

		if ( (int) $assignment->author_id === $user_id ) {
			return true;
		}

		return self::is_shared_with_student( (int) $assignment->id, (int) $submission->user_id, $user_id );
	}

	/**
	 * Check whether a user may delete an assignment.
	 *
	 * A user with manage_all may delete any assignment; the caller confirms
	 * the number of submissions that go with it. An author may delete their own
	 * assignment only while it has no submissions other than drafts.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|object|int $assignment Assignment or ID.
	 * @param int                                          $user_id    User ID.
	 * @return bool|WP_Error True when allowed, false when not, or a WP_Error
	 *                       (status 409) when the author's assignment has submissions.
	 */
	public static function can_delete_assignment( $assignment, $user_id ) {
		$user_id    = absint( $user_id );
		$assignment = self::resolve_assignment( $assignment );

		if ( ! $user_id || ! $assignment ) {
			return false;
		}

		if ( self::can_manage_all( $user_id ) ) {
			return true;
		}

		if ( ! self::can_edit_assignment( $assignment, $user_id ) ) {
			return false;
		}

		$count = self::count_non_draft_submissions( (int) $assignment->id );

		if ( $count > 0 ) {
			return new WP_Error(
				'ppa_assignment_has_submissions',
				sprintf(
					/* translators: %s: number of submissions */
					_n(
						'This assignment has %s submission. Unpublish it instead, or ask an administrator to delete it.',
						'This assignment has %s submissions. Unpublish it instead, or ask an administrator to delete it.',
						$count,
						'pressprimer-assignment'
					),
					number_format_i18n( $count )
				),
				[
					'status'           => 409,
					'submission_count' => $count,
				]
			);
		}

		return true;
	}

	/**
	 * Check whether a user may delete a submission.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission or ID.
	 * @param int                                          $user_id    User ID.
	 * @return bool True when the user may delete the submission.
	 */
	public static function can_delete_submission( $submission, $user_id ) {
		$user_id = absint( $user_id );

		if ( ! $user_id || ! self::resolve_submission( $submission ) ) {
			return false;
		}

		return self::can_manage_all( $user_id );
	}

	/**
	 * Check whether a user may attach a category or tag to an assignment.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Category|object|int $category Category or ID.
	 * @param int                                        $user_id  User ID.
	 * @return bool True when the user may use the category.
	 */
	public static function can_use_category( $category, $user_id ) {
		$user_id  = absint( $user_id );
		$category = self::resolve_category( $category );

		if ( ! $user_id || ! $category ) {
			return false;
		}

		if ( self::can_manage_all( $user_id ) ) {
			return true;
		}

		return self::can_manage_own( $user_id ) && (int) $category->created_by === $user_id;
	}

	/**
	 * Check whether a user may edit or delete a category or tag.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Category|object|int $category Category or ID.
	 * @param int                                        $user_id  User ID.
	 * @return bool True when the user may edit the category.
	 */
	public static function can_edit_category( $category, $user_id ) {
		return self::can_use_category( $category, $user_id );
	}

	/**
	 * Get the students whose work a user may see on shared assignments.
	 *
	 * Wraps the pressprimer_assignment_visible_user_ids filter.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID.
	 * @return int[]|null Student IDs, or null when nothing limits the user
	 *                    (no add-on, or a user who sees everything).
	 */
	public static function get_visible_user_ids( $user_id ) {
		$user_id = absint( $user_id );

		if ( array_key_exists( $user_id, self::$visible_user_ids ) ) {
			return self::$visible_user_ids[ $user_id ];
		}

		/**
		 * Filters the students whose data a user may see.
		 *
		 * Educator returns the students in the user's groups for teachers,
		 * null for users who see everything, and an empty array for users
		 * who see nobody.
		 *
		 * @since 2.0.0
		 *
		 * @param int[]|null $user_ids Student IDs, or null for no limit.
		 * @param int        $user_id  The user whose access is being checked.
		 */
		$ids = apply_filters( 'pressprimer_assignment_visible_user_ids', null, $user_id );

		if ( null !== $ids ) {
			$ids = array_values( array_unique( array_filter( array_map( 'absint', (array) $ids ) ) ) );
		}

		self::$visible_user_ids[ $user_id ] = $ids;

		return $ids;
	}

	/**
	 * Get the assignments shared with a teacher beyond their own.
	 *
	 * Wraps the pressprimer_assignment_shared_assignment_ids filter.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID.
	 * @return int[] Shared assignment IDs.
	 */
	public static function get_shared_assignment_ids( $user_id ) {
		$user_id = absint( $user_id );

		if ( ! $user_id ) {
			return [];
		}

		if ( isset( self::$shared_assignment_ids[ $user_id ] ) ) {
			return self::$shared_assignment_ids[ $user_id ];
		}

		/**
		 * Filters the assignments shared with a teacher for grading.
		 *
		 * The teacher sees and grades submissions on these assignments,
		 * limited to the students returned by the
		 * pressprimer_assignment_visible_user_ids filter.
		 *
		 * @since 2.2.4
		 *
		 * @param int[] $assignment_ids Shared assignment IDs. Default empty.
		 * @param int   $user_id        Teacher's user ID.
		 */
		$ids = apply_filters( 'pressprimer_assignment_shared_assignment_ids', [], $user_id );
		$ids = array_values( array_unique( array_filter( array_map( 'absint', (array) $ids ) ) ) );

		self::$shared_assignment_ids[ $user_id ] = $ids;

		return $ids;
	}

	/**
	 * Check whether a student's identity is hidden from a viewer.
	 *
	 * Free asks; an add-on answers through
	 * pressprimer_assignment_hide_student_identity (Enterprise's anonymous
	 * grading). A student is never hidden from themselves, whatever the
	 * filter returns.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission, list row (with id,
	 *                                                                 assignment_id, user_id, status) or ID.
	 * @param int                                          $viewer_id  The person who will see it; 0 for
	 *                                                                 someone without an account.
	 * @return bool True when the identity must be hidden.
	 */
	public static function is_identity_hidden( $submission, $viewer_id ) {
		$submission = self::resolve_submission( $submission );

		if ( ! $submission ) {
			return false;
		}

		$viewer_id = absint( $viewer_id );

		if ( $viewer_id && (int) $submission->user_id === $viewer_id ) {
			return false;
		}

		/**
		 * Filters whether a student's identity is hidden from a viewer.
		 *
		 * Free calls this wherever it shows a student's name, email or
		 * avatar on a teacher surface. It's never consulted for the student
		 * themselves.
		 *
		 * @since 3.0.0
		 *
		 * @param bool   $hidden     Whether to hide the identity. Default false, or
		 *                           Enterprise 2.x's anonymous grading setting.
		 * @param object $submission Submission, or a list row with id, assignment_id, user_id and status.
		 * @param int    $viewer_id  The person who will see it; 0 for someone without an account.
		 */
		return (bool) apply_filters( 'pressprimer_assignment_hide_student_identity', self::is_legacy_anonymous( $submission ), $submission, $viewer_id );
	}

	/**
	 * Get what to call a submission's student for a viewer.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission, list row or ID.
	 * @param int                                          $viewer_id  The person who will see it.
	 * @return string The student's display name, or the anonymous label when hidden.
	 */
	public static function get_student_label( $submission, $viewer_id ) {
		$submission = self::resolve_submission( $submission );

		if ( ! $submission ) {
			return __( 'Unknown', 'pressprimer-assignment' );
		}

		if ( self::is_identity_hidden( $submission, $viewer_id ) ) {
			return self::get_anonymous_label( $submission );
		}

		$user = get_userdata( (int) $submission->user_id );

		return $user ? $user->display_name : __( 'Unknown', 'pressprimer-assignment' );
	}

	/**
	 * Get the label shown in place of a hidden student's name.
	 *
	 * @since 3.0.0
	 *
	 * @param object $submission Submission or list row with an id.
	 * @return string The label.
	 */
	public static function get_anonymous_label( $submission ) {
		/**
		 * Filters the label shown in place of a hidden student's name.
		 *
		 * @since 3.0.0
		 *
		 * @param string $label      The label. Default "Submission #{id}".
		 * @param object $submission Submission or list row.
		 */
		return (string) apply_filters(
			'pressprimer_assignment_anonymous_student_label',
			/* translators: %d: submission ID */
			sprintf( __( 'Submission #%d', 'pressprimer-assignment' ), (int) $submission->id ),
			$submission
		);
	}

	/**
	 * Get the file name used for a file when its student is hidden.
	 *
	 * Includes the file's ID, so every file of a submission has its own
	 * name and the names don't change when one is deleted.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $submission_id Submission ID.
	 * @param int    $file_id       File ID.
	 * @param string $extension     File extension.
	 * @return string File name, e.g. "submission-142-388.pdf".
	 */
	public static function get_anonymous_file_name( $submission_id, $file_id, $extension ) {
		$extension = strtolower( preg_replace( '/[^a-z0-9]/i', '', (string) $extension ) );

		return sprintf( 'submission-%d-%d', absint( $submission_id ), absint( $file_id ) ) . ( '' !== $extension ? '.' . $extension : '' );
	}

	/**
	 * Build the condition matching anonymous submissions that aren't returned.
	 *
	 * Sorting by name uses it to put those rows after the named ones.
	 *
	 * @since 3.0.0
	 *
	 * @throws InvalidArgumentException When the alias isn't one to three lowercase letters.
	 *
	 * @param int    $user_id          The user listing.
	 * @param string $submission_alias Alias of the submissions table.
	 * @return array Condition as [ 'sql' => string, 'args' => array ]; sql is '' when nothing is anonymous.
	 */
	public static function anonymous_rows_condition( $user_id, $submission_alias = 's' ) {
		self::assert_alias( $submission_alias, false );

		$ids = self::get_anonymized_assignment_ids( $user_id );

		if ( empty( $ids ) ) {
			return [
				'sql'  => '',
				'args' => [],
			];
		}

		$s = $submission_alias;

		return [
			'sql'  => '(' . $s . '.assignment_id IN (' . implode( ',', array_fill( 0, count( $ids ), '%d' ) ) . ') AND ' . $s . '.status <> %s)',
			'args' => array_merge( $ids, [ PressPrimer_Assignment_Submission::STATUS_RETURNED ] ),
		];
	}

	/**
	 * Get the assignments whose submissions stay anonymous until returned.
	 *
	 * Wraps the pressprimer_assignment_anonymized_assignment_ids filter,
	 * which Enterprise 3.0 answers. Searches and sorts use it so a student's
	 * name can't single out an anonymous submission.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id The user searching.
	 * @return int[] Assignment IDs.
	 */
	public static function get_anonymized_assignment_ids( $user_id ) {
		$user_id = absint( $user_id );

		if ( isset( self::$anonymized_assignment_ids[ $user_id ] ) ) {
			return self::$anonymized_assignment_ids[ $user_id ];
		}

		/**
		 * Filters the assignments whose submissions stay anonymous until returned.
		 *
		 * List and queue searches don't match a student's name or email on
		 * those submissions while they aren't returned.
		 *
		 * @since 3.0.0
		 *
		 * @param int[] $assignment_ids Assignment IDs.
		 * @param int   $user_id        The user searching.
		 */
		$ids = apply_filters( 'pressprimer_assignment_anonymized_assignment_ids', self::get_legacy_anonymized_assignment_ids(), $user_id );
		$ids = array_values( array_unique( array_filter( array_map( 'absint', (array) $ids ) ) ) );

		self::$anonymized_assignment_ids[ $user_id ] = $ids;

		return $ids;
	}

	/**
	 * Build the condition that keeps a name search off anonymous submissions.
	 *
	 * AND it with the name and email match: rows on anonymized assignments
	 * that aren't returned yet never match.
	 *
	 * @since 3.0.0
	 *
	 * @throws InvalidArgumentException When the alias isn't one to three lowercase letters.
	 *
	 * @param int    $user_id          The user searching.
	 * @param string $submission_alias Alias of the submissions table.
	 * @return array Condition as [ 'sql' => string, 'args' => array ]; sql is '' when nothing is anonymous.
	 */
	public static function anonymous_search_exclusion( $user_id, $submission_alias = 's' ) {
		$condition = self::anonymous_rows_condition( $user_id, $submission_alias );

		if ( '' !== $condition['sql'] ) {
			$condition['sql'] = 'NOT ' . $condition['sql'];
		}

		return $condition;
	}

	/**
	 * Check whether Enterprise 2.x keeps a submission anonymous.
	 *
	 * Its rule: until the submission is returned. Remove in 4.0.
	 *
	 * @since 3.0.0
	 *
	 * @param object $submission Submission or list row.
	 * @return bool True when it's anonymous.
	 */
	private static function is_legacy_anonymous( $submission ) {
		return PressPrimer_Assignment_Submission::STATUS_RETURNED !== $submission->status
			&& in_array( (int) $submission->assignment_id, self::get_legacy_anonymized_assignment_ids(), true );
	}

	/**
	 * Read Enterprise 2.x's anonymous-grading flag.
	 *
	 * Enterprise 2.x masks names itself, but only where 2.x showed them, and
	 * doesn't answer the 3.0 filters. Until Enterprise is updated, its
	 * per-assignment flag hides names on 3.0's own surfaces and keeps
	 * searches off anonymous work, as 2.2.5's search over masked rows did.
	 * Remove in 4.0.
	 *
	 * @since 3.0.0
	 *
	 * @return int[] Assignment IDs, or none when Enterprise 3.0+ or no Enterprise.
	 */
	private static function get_legacy_anonymized_assignment_ids() {
		if ( ! defined( 'PRESSPRIMER_ASSIGNMENT_ENTERPRISE_VERSION' )
			|| version_compare( PRESSPRIMER_ASSIGNMENT_ENTERPRISE_VERSION, '3.0.0-dev', '>=' ) ) {
			return [];
		}

		if ( null !== self::$legacy_anonymized_ids ) {
			return self::$legacy_anonymized_ids;
		}

		self::$legacy_anonymized_ids = [];

		global $wpdb;

		$table = $wpdb->prefix . 'ppa_assignments';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Once per request, for a column only Enterprise adds.
		$has_column = $wpdb->get_var( $wpdb->prepare( 'SHOW COLUMNS FROM %i LIKE %s', $table, 'anonymize_grading' ) );

		if ( ! $has_column ) {
			return [];
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Once per request.
		self::$legacy_anonymized_ids = array_map( 'intval', $wpdb->get_col( $wpdb->prepare( 'SELECT id FROM %i WHERE anonymize_grading = %d', $table, 1 ) ) );

		return self::$legacy_anonymized_ids;
	}

	/**
	 * Build the SQL condition that limits submissions to what a user may see.
	 *
	 * Every list, count, queue, statistic, search and sibling query uses
	 * this, so they all follow can_access_submission()'s rule. The query
	 * must select submissions under $submission_alias; when it also joins
	 * the assignments table, pass that alias, otherwise pass '' and the
	 * condition uses a subquery.
	 *
	 * @since 3.0.0
	 *
	 * @throws InvalidArgumentException When an alias isn't one to three lowercase letters.
	 *
	 * @param int    $user_id          User ID.
	 * @param string $submission_alias Alias of the submissions table. Default 's'.
	 * @param string $assignment_alias Alias of the joined assignments table, or ''. Default 'a'.
	 * @return array {
	 *     @type string $sql  Condition with placeholders, for $wpdb->prepare().
	 *     @type array  $args Values for the placeholders.
	 * }
	 */
	public static function submission_scope_sql( $user_id, $submission_alias = 's', $assignment_alias = 'a' ) {
		self::assert_alias( $submission_alias, false );
		self::assert_alias( $assignment_alias, true );

		$user_id    = absint( $user_id );
		$conditions = [];

		if ( ! self::can_manage_all( $user_id ) ) {
			$conditions[] = self::ownership_condition( $user_id, $submission_alias, $assignment_alias );
		}

		/**
		 * Filters the conditions that limit submission lists, counts, queues and statistics.
		 *
		 * Each entry is [ 'sql' => string, 'args' => array ] for
		 * $wpdb->prepare(); entries are joined with AND. The list is empty
		 * for users who see everything, so an added condition applies to
		 * them too.
		 *
		 * @since 3.0.0
		 *
		 * @param array  $conditions The conditions.
		 * @param int    $user_id    The user the lists are for.
		 * @param string $alias      The submissions table alias.
		 */
		$conditions = apply_filters( 'pressprimer_assignment_submission_scope_conditions', $conditions, $user_id, $submission_alias );

		return self::join_conditions( $conditions );
	}

	/**
	 * Add the parameters add-ons accept to a submission list route's own
	 *
	 * @since 3.0.0
	 *
	 * @param array  $args  The route's own parameters. Add-ons can't replace them.
	 * @param string $route '/submissions', '/grading-queue', '/grading-queue/count' or '/grading-queue/adjacent'.
	 * @return array Parameters for register_rest_route().
	 */
	public static function add_list_args( array $args, string $route ) {
		/**
		 * Filters the add-on parameters a submission list route accepts.
		 *
		 * Declare the same ones on every route, so a filter in the grading
		 * queue also applies to its count and to Prev and Next. Use them in
		 * pressprimer_assignment_submissions_list_conditions.
		 *
		 * @since 3.0.0
		 *
		 * @param array  $args  Parameter name => definition for register_rest_route(), with a type or sanitize and validate callbacks. Empty to begin with.
		 * @param string $route '/submissions', '/grading-queue', '/grading-queue/count' or '/grading-queue/adjacent'.
		 */
		return $args + (array) apply_filters( 'pressprimer_assignment_submissions_list_args', [], $route );
	}

	/**
	 * Get the conditions add-ons' parameters add to a submission list
	 *
	 * @since 3.0.0
	 *
	 * @param WP_REST_Request $request Request to a route with add_list_args().
	 * @param int             $user_id The user the list is for.
	 * @return array [ 'sql' => string, 'args' => array ] for $wpdb->prepare(). '1=1' without any.
	 */
	public static function get_list_conditions( $request, int $user_id ) {
		/**
		 * Filters the conditions a request's add-on parameters add to a submission list.
		 *
		 * Each entry is [ 'sql' => string, 'args' => array ] for
		 * $wpdb->prepare(); entries are joined with AND, inside what the user
		 * may see. The submissions table's alias is s, the assignments
		 * table's a.
		 *
		 * @since 3.0.0
		 *
		 * @param array           $conditions The conditions. Empty to begin with.
		 * @param WP_REST_Request $request    Request, with the parameters from pressprimer_assignment_submissions_list_args.
		 * @param int             $user_id    The user the list is for.
		 */
		return self::join_conditions( apply_filters( 'pressprimer_assignment_submissions_list_conditions', [], $request, $user_id ) );
	}

	/**
	 * Join SQL conditions with AND
	 *
	 * @since 3.0.0
	 *
	 * @param array $conditions Entries of [ 'sql' => string, 'args' => array ]. Others are left out.
	 * @return array [ 'sql' => string, 'args' => array ]. '1=1' without any.
	 */
	private static function join_conditions( $conditions ) {
		$parts = [];
		$args  = [];

		foreach ( (array) $conditions as $condition ) {
			if ( ! is_array( $condition ) || ! isset( $condition['sql'] ) || ! is_string( $condition['sql'] ) || '' === trim( $condition['sql'] ) ) {
				continue;
			}

			$parts[] = '(' . $condition['sql'] . ')';
			$args    = array_merge( $args, isset( $condition['args'] ) ? array_values( (array) $condition['args'] ) : [] );
		}

		if ( empty( $parts ) ) {
			return [
				'sql'  => '1=1',
				'args' => [],
			];
		}

		return [
			'sql'  => implode( ' AND ', $parts ),
			'args' => $args,
		];
	}

	/**
	 * Build the ownership condition for a user without manage_all.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $user_id          User ID.
	 * @param string $submission_alias Validated submissions alias.
	 * @param string $assignment_alias Validated assignments alias, or ''.
	 * @return array Condition as [ 'sql' => string, 'args' => array ].
	 */
	private static function ownership_condition( $user_id, $submission_alias, $assignment_alias ) {
		global $wpdb;

		if ( ! $user_id || ! self::can_manage_own( $user_id ) ) {
			return [
				'sql'  => '1=0',
				'args' => [],
			];
		}

		$s = $submission_alias;

		if ( '' !== $assignment_alias ) {
			$own = $assignment_alias . '.author_id = %d';
		} else {
			$own = $s . '.assignment_id IN (SELECT id FROM ' . $wpdb->prefix . 'ppa_assignments WHERE author_id = %d)';
		}

		$sql  = $own;
		$args = [ $user_id ];

		$shared_ids  = self::get_shared_assignment_ids( $user_id );
		$student_ids = $shared_ids ? self::get_visible_user_ids( $user_id ) : null;

		if ( $shared_ids && ! empty( $student_ids ) ) {
			$sql .= ' OR (' . $s . '.assignment_id IN (' . implode( ',', array_fill( 0, count( $shared_ids ), '%d' ) ) . ')'
				. ' AND ' . $s . '.user_id IN (' . implode( ',', array_fill( 0, count( $student_ids ), '%d' ) ) . '))';
			$args = array_merge( $args, $shared_ids, $student_ids );
		}

		return [
			'sql'  => $sql,
			'args' => $args,
		];
	}

	/**
	 * Check whether an assignment is shared with a teacher for one of their students.
	 *
	 * Fails closed: without a list of the teacher's students (the
	 * visibility filter returning null), nothing shared is visible.
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id Assignment ID.
	 * @param int $student_id    The submission's student.
	 * @param int $user_id       The teacher.
	 * @return bool True when the submission is visible through sharing.
	 */
	public static function is_shared_with_student( $assignment_id, $student_id, $user_id ) {
		$user_id = absint( $user_id );

		if ( ! in_array( absint( $assignment_id ), self::get_shared_assignment_ids( $user_id ), true ) ) {
			return false;
		}

		$student_ids = self::get_visible_user_ids( $user_id );

		return is_array( $student_ids ) && in_array( absint( $student_id ), $student_ids, true );
	}

	/**
	 * Check the manage_all capability for a user.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID.
	 * @return bool True when the user has manage_all.
	 */
	private static function can_manage_all( $user_id ) {
		return $user_id && user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL );
	}

	/**
	 * Check the manage_own capability for a user.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID.
	 * @return bool True when the user has manage_own.
	 */
	private static function can_manage_own( $user_id ) {
		return $user_id && user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN );
	}

	/**
	 * Count an assignment's submissions that aren't drafts.
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id Assignment ID.
	 * @return int Number of submissions.
	 */
	private static function count_non_draft_submissions( $assignment_id ) {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Live count for a permission decision.
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$table} WHERE assignment_id = %d AND status <> %s", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix.
				$assignment_id,
				PressPrimer_Assignment_Submission::STATUS_DRAFT
			)
		);
	}

	/**
	 * Make sure a table alias is one to three lowercase letters.
	 *
	 * @since 3.0.0
	 *
	 * @throws InvalidArgumentException When the alias is invalid.
	 *
	 * @param string $alias       Alias to check.
	 * @param bool   $allow_empty Whether '' is allowed.
	 */
	private static function assert_alias( $alias, $allow_empty ) {
		if ( $allow_empty && '' === $alias ) {
			return;
		}

		if ( ! is_string( $alias ) || ! preg_match( '/^[a-z]{1,3}$/', $alias ) ) {
			throw new InvalidArgumentException( esc_html__( 'Table aliases must be one to three lowercase letters.', 'pressprimer-assignment' ) );
		}
	}

	/**
	 * Resolve an assignment from an instance, a row or an ID.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $assignment Assignment instance, row object or ID.
	 * @return object|null Object with id and author_id, or null.
	 */
	private static function resolve_assignment( $assignment ) {
		if ( is_object( $assignment ) && isset( $assignment->id, $assignment->author_id ) ) {
			return $assignment;
		}

		if ( is_numeric( $assignment ) && (int) $assignment > 0 ) {
			return PressPrimer_Assignment_Assignment::get( (int) $assignment );
		}

		return null;
	}

	/**
	 * Resolve a submission from an instance, a row or an ID.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $submission Submission instance, row object or ID.
	 * @return object|null Object with id, assignment_id and user_id, or null.
	 */
	private static function resolve_submission( $submission ) {
		if ( is_object( $submission ) && isset( $submission->id, $submission->assignment_id, $submission->user_id ) ) {
			return $submission;
		}

		if ( is_numeric( $submission ) && (int) $submission > 0 ) {
			return PressPrimer_Assignment_Submission::get( (int) $submission );
		}

		return null;
	}

	/**
	 * Resolve a category from an instance, a row or an ID.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $category Category instance, row object or ID.
	 * @return object|null Object with id and created_by, or null.
	 */
	private static function resolve_category( $category ) {
		if ( is_object( $category ) && isset( $category->id, $category->created_by ) ) {
			return $category;
		}

		if ( is_numeric( $category ) && (int) $category > 0 ) {
			return PressPrimer_Assignment_Category::get( (int) $category );
		}

		return null;
	}
}
