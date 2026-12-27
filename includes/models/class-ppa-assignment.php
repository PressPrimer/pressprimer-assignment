<?php
/**
 * Assignment model
 *
 * Represents an assignment with file settings and grading configuration.
 *
 * @package PressPrimer_Assignment
 * @subpackage Models
 * @since 1.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Assignment model class
 *
 * Handles CRUD operations for assignments, including validation
 * and file type configuration.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Assignment extends PressPrimer_Assignment_Model {

	/**
	 * Option that marks a partly deleted assignment, followed by its ID.
	 * REST_My_Submissions reads it in its queries.
	 */
	const DELETING_OPTION_PREFIX = 'pressprimer_assignment_deleting_';

	/**
	 * Submissions deleted per request when an assignment is
	 */
	const DELETE_BATCH_SIZE = 25;

	/**
	 * Assignment UUID
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $uuid = '';

	/**
	 * Assignment title
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $title = '';

	/**
	 * Short description
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $description = null;

	/**
	 * Detailed instructions (HTML allowed)
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $instructions = null;

	/**
	 * Grading guidelines
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $grading_guidelines = null;

	/**
	 * Maximum points
	 *
	 * @since 1.0.0
	 * @var float
	 */
	public $max_points = 100.00;

	/**
	 * Passing score
	 *
	 * @since 1.0.0
	 * @var float
	 */
	public $passing_score = 60.00;

	/**
	 * How it's graded
	 *
	 * With 'qualitative', the teacher picks a result from the scale, and
	 * max_points and passing_score keep their values but mean nothing.
	 *
	 * @since 3.0.0
	 * @var string points|qualitative
	 */
	public $grading_type = 'points';

	/**
	 * Results to choose from (JSON), null when graded with points
	 *
	 * Shape: [{"key":"competent","label":"Competent","description":"","passing":true},…]
	 * Read it with get_grading_scale(). Always rebuilt from validated fields.
	 *
	 * @since 3.0.0
	 * @var string|null
	 */
	public $grading_scale_json = null;

	/**
	 * Whether resubmission is allowed
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $allow_resubmission = 0;

	/**
	 * Maximum number of resubmissions
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $max_resubmissions = 1;

	/**
	 * Allowed file types (JSON)
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $allowed_file_types = null;

	/**
	 * Maximum file size in bytes
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $max_file_size = 5242880;

	/**
	 * Maximum number of files per submission
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $max_files = 5;

	/**
	 * Submission type
	 *
	 * @since 1.0.0
	 * @var string file|text|either
	 */
	public $submission_type = 'file';

	/**
	 * Due date (UTC), or null when the assignment has no due date
	 *
	 * MySQL DATETIME string. Stored in UTC like the other datetime
	 * columns (submitted_at, graded_at). When null, nothing is ever
	 * late and the late policy is inert.
	 *
	 * @since 2.2.0
	 * @var string|null
	 */
	public $due_at = null;

	/**
	 * Late submission policy
	 *
	 * - accept:  late submissions accepted with no penalty (default —
	 *            matches pre-2.2 behavior, where lateness didn't exist)
	 * - penalty: late submissions accepted within the config's window; a penalty
	 *            (late_penalty_schedule_json) is applied at grading time
	 * - reject:  late submissions refused at submission time
	 *
	 * @since 2.2.0
	 * @var string accept|penalty|reject
	 */
	public $late_policy = 'accept';

	/**
	 * Late policy config (JSON): cutoff_hours, penalty_percent, basis
	 *
	 * Shape: {"cutoff_hours":96,"penalty_percent":10,"basis":"max_points"}
	 * - penalty policy: both values set — late by up to the cutoff window,
	 *   deduct the percentage; submissions refused beyond the cutoff
	 * - accept policy: optional cutoff only (no percentage) — late work is
	 *   accepted penalty-free until the cutoff, or indefinitely without one
	 * - basis: what the percentage deducts from — 'max_points' (default,
	 *   percent of the assignment's maximum points) or 'raw_score'
	 *   (percent of the student's earned score)
	 *
	 * Always rebuilt server-side from validated numeric fields before
	 * storage — raw client JSON is never stored as-is.
	 *
	 * @since 2.2.0
	 * @var string|null
	 */
	public $late_penalty_schedule_json = null;

	/**
	 * Assignment status
	 *
	 * @since 1.0.0
	 * @var string draft|published|archived
	 */
	public $status = 'draft';

	/**
	 * Display theme
	 *
	 * Per-assignment theme override. When set to 'default', the global
	 * theme setting is used instead.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $theme = 'default';

	/**
	 * Whether AI auto-grading is enabled
	 *
	 * When enabled and the School addon is active with a configured
	 * AI provider, new submissions are automatically queued for
	 * background AI grading suggestions.
	 *
	 * @since 2.0.0
	 * @var int
	 */
	public $ai_auto_grade = 0;

	/**
	 * Author user ID
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $author_id = 0;

	/**
	 * Notification email addresses (comma-separated)
	 *
	 * Additional email addresses that receive new submission notifications
	 * alongside the assignment author.
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $notification_email = null;

	/**
	 * Cached submission count
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $submission_count = 0;

	/**
	 * Cached graded count
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $graded_count = 0;

	/**
	 * Created timestamp
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $created_at = '';

	/**
	 * Last updated timestamp
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $updated_at = '';

	/**
	 * Cached categories
	 *
	 * @since 1.0.0
	 * @var array|null
	 */
	private $_categories = null;

	/**
	 * Get table name
	 *
	 * @since 1.0.0
	 *
	 * @return string Table name without prefix.
	 */
	protected static function get_table_name() {
		return 'ppa_assignments';
	}

	/**
	 * Get fillable fields
	 *
	 * @since 1.0.0
	 *
	 * @return array Field names that can be mass-assigned.
	 */
	protected static function get_fillable_fields() {
		return [
			'uuid',
			'title',
			'description',
			'instructions',
			'grading_guidelines',
			'max_points',
			'passing_score',
			'grading_type',
			'grading_scale_json',
			'allow_resubmission',
			'max_resubmissions',
			'allowed_file_types',
			'max_file_size',
			'max_files',
			'submission_type',
			'due_at',
			'late_policy',
			'late_penalty_schedule_json',
			'status',
			'theme',
			'ai_auto_grade',
			'author_id',
			'notification_email',
			'submission_count',
			'graded_count',
		];
	}

	/**
	 * Create new assignment
	 *
	 * Validates input and creates a new assignment record.
	 *
	 * @since 1.0.0
	 *
	 * @param array $data Assignment data.
	 * @return int|WP_Error Assignment ID on success, WP_Error on failure.
	 */
	public static function create( array $data ) {
		// Validate data.
		$validation = self::validate_data( $data );
		if ( is_wp_error( $validation ) ) {
			return $validation;
		}

		$grading = self::prepare_grading(
			isset( $data['grading_type'] ) ? $data['grading_type'] : 'points',
			isset( $data['grading_scale_json'] ) ? $data['grading_scale_json'] : null,
			isset( $data['late_policy'] ) ? $data['late_policy'] : 'accept'
		);
		if ( is_wp_error( $grading ) ) {
			return $grading;
		}
		$data = array_merge( $data, $grading );

		// Generate UUID if not provided.
		if ( empty( $data['uuid'] ) ) {
			$data['uuid'] = wp_generate_uuid4();
		}

		// Set author to current user if not provided.
		if ( empty( $data['author_id'] ) ) {
			$data['author_id'] = get_current_user_id();
		}

		// Set default status if not provided.
		if ( empty( $data['status'] ) ) {
			$data['status'] = 'draft';
		}

		// Call parent create.
		$assignment_id = parent::create( $data );

		// Fire action hook for addons.
		if ( ! is_wp_error( $assignment_id ) ) {
			/**
			 * Fires after an assignment is created.
			 *
			 * @since 1.0.0
			 *
			 * @param int   $assignment_id The assignment ID.
			 * @param array $data          The assignment data.
			 */
			do_action( 'pressprimer_assignment_created', $assignment_id, $data );
		}

		return $assignment_id;
	}

	/**
	 * Save changes to database
	 *
	 * Updates the record in the database with hook for addons.
	 *
	 * @since 1.0.0
	 *
	 * @return bool|WP_Error True on success, WP_Error on failure.
	 */
	public function save() {
		if ( $this->id && $this->is_deleting() ) {
			return new WP_Error(
				'pressprimer_assignment_deleting',
				__( 'This assignment is being deleted, so it can\'t be changed.', 'pressprimer-assignment' ),
				[ 'status' => 409 ]
			);
		}

		// Cross-field validation on the live instance. The REST update
		// path skips validate_data(), so this guards updates as well as
		// any non-REST save() call. Both fields exist as properties on
		// the instance, so we always have something to compare.
		$validation = self::validate_data(
			array(
				'max_points'    => $this->max_points,
				'passing_score' => $this->passing_score,
			)
		);
		if ( is_wp_error( $validation ) ) {
			return $validation;
		}

		$grading = $this->check_grading_change();
		if ( is_wp_error( $grading ) ) {
			return $grading;
		}

		$result = parent::save();

		// Fire action hook for addons when something was written.
		if ( true === $result && $this->get_saved_fields() ) {
			/**
			 * Fires after an assignment is updated.
			 *
			 * Since 3.0.0 it fires only when a field changed.
			 *
			 * @since 1.0.0
			 *
			 * @param PressPrimer_Assignment_Assignment $assignment The assignment instance.
			 */
			do_action( 'pressprimer_assignment_updated', $this );
		}

		return $result;
	}

	/**
	 * Check a grading type with its scale and late policy, and rebuild the scale
	 *
	 * @since 3.0.0
	 *
	 * @param mixed  $type        Grading type.
	 * @param mixed  $scale_json  Scale as JSON, or null.
	 * @param string $late_policy Late policy.
	 * @return array|WP_Error 'grading_type' and 'grading_scale_json' to store, or a WP_Error (status 400).
	 */
	private static function prepare_grading( $type, $scale_json, $late_policy ) {
		if ( ! in_array( $type, PressPrimer_Assignment_Grading_Scale::TYPES, true ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_grading_type',
				__( 'Invalid grading type. Must be points or qualitative.', 'pressprimer-assignment' ),
				[
					'status' => 400,
					'field'  => 'grading_type',
				]
			);
		}

		$has_scale = null !== $scale_json && '' !== $scale_json;

		if ( 'points' === $type ) {
			if ( $has_scale ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_grading_scale',
					__( 'Only a qualitative assignment has a result scale.', 'pressprimer-assignment' ),
					[
						'status' => 400,
						'field'  => 'grading_scale',
					]
				);
			}

			return [
				'grading_type'       => $type,
				'grading_scale_json' => null,
			];
		}

		$scale = PressPrimer_Assignment_Grading_Scale::validate( $has_scale ? json_decode( (string) $scale_json, true ) : null );

		if ( is_wp_error( $scale ) ) {
			return $scale;
		}

		if ( 'penalty' === $late_policy ) {
			return new WP_Error(
				'pressprimer_assignment_penalty_needs_points',
				__( 'Late penalties need points. Choose Accept or Reject late submissions.', 'pressprimer-assignment' ),
				[
					'status' => 400,
					'field'  => 'late_policy',
				]
			);
		}

		return [
			'grading_type'       => $type,
			'grading_scale_json' => wp_json_encode( $scale ),
		];
	}

	/**
	 * Check a change to how this assignment is graded, before it's saved
	 *
	 * @since 3.0.0
	 *
	 * @return true|WP_Error True, or a WP_Error with a status (400 or 409).
	 */
	private function check_grading_change() {
		$changed = array_intersect( [ 'grading_type', 'grading_scale_json', 'late_policy' ], $this->get_changed_fields() );

		if ( ! $changed ) {
			return true;
		}

		// Back to points: the old scale goes.
		if ( 'points' === $this->grading_type && ! in_array( 'grading_scale_json', $changed, true ) ) {
			$this->grading_scale_json = null;
		}

		$grading = self::prepare_grading( $this->grading_type, $this->grading_scale_json, $this->late_policy );

		if ( is_wp_error( $grading ) ) {
			return $grading;
		}

		$this->grading_scale_json = $grading['grading_scale_json'];

		return $this->check_grading_locks();
	}

	/**
	 * Refuse changes that would contradict grades already given
	 *
	 * The type can't change once a submission is graded. A result that was
	 * given can't be removed, or start or stop passing. Its label can change.
	 *
	 * @since 3.0.0
	 *
	 * @return true|WP_Error True, or a WP_Error (status 409).
	 */
	private function check_grading_locks() {
		// What's stored now, not what this request loaded.
		$stored = self::get( $this->id );

		if ( ! $stored ) {
			return true;
		}

		if ( $stored->grading_type !== $this->grading_type ) {
			$graded = $this->count_graded_submissions();

			return 0 === $graded ? true : new WP_Error(
				'pressprimer_assignment_grading_type_locked',
				sprintf(
					/* translators: %s: number of submissions */
					_n(
						'This assignment has %s graded submission, so its grading type can’t change.',
						'This assignment has %s graded submissions, so its grading type can’t change.',
						$graded,
						'pressprimer-assignment'
					),
					number_format_i18n( $graded )
				),
				[
					'status' => 409,
					'field'  => 'grading_type',
					'count'  => $graded,
				]
			);
		}

		if ( ! $this->is_qualitative() ) {
			return true;
		}

		foreach ( $stored->get_verdict_counts() as $key => $count ) {
			$before = $stored->get_scale_entry( $key );
			$after  = $this->get_scale_entry( $key );

			if ( ! $before || ( $after && $after['passing'] === $before['passing'] ) ) {
				continue;
			}

			$message = $after
				/* translators: 1: result, such as "Competent", 2: number of submissions */
				? _n(
					'“%1$s” was given to %2$s submission, so whether it counts as passing can’t change.',
					'“%1$s” was given to %2$s submissions, so whether it counts as passing can’t change.',
					$count,
					'pressprimer-assignment'
				)
				/* translators: 1: result, such as "Competent", 2: number of submissions */
				: _n(
					'“%1$s” was given to %2$s submission, so it can’t be removed.',
					'“%1$s” was given to %2$s submissions, so it can’t be removed.',
					$count,
					'pressprimer-assignment'
				);

			return new WP_Error(
				'pressprimer_assignment_result_in_use',
				sprintf( $message, $before['label'], number_format_i18n( $count ) ),
				[
					'status' => 409,
					'field'  => 'grading_scale',
					'key'    => $before['key'],
					'count'  => $count,
				]
			);
		}

		return true;
	}

	/**
	 * Count the graded and returned submissions, which lock the grading type
	 *
	 * @since 3.0.0
	 *
	 * @return int Count.
	 */
	public function count_graded_submissions() {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM %i WHERE assignment_id = %d AND status IN ('graded', 'returned')",
				$wpdb->prefix . 'ppa_submissions',
				$this->id
			)
		);
	}

	/**
	 * Count the submissions each result was given to
	 *
	 * @since 3.0.0
	 *
	 * @return int[] Counts by result key.
	 */
	public function get_verdict_counts() {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT verdict_key, COUNT(*) AS total FROM %i WHERE assignment_id = %d AND verdict_key IS NOT NULL GROUP BY verdict_key',
				$wpdb->prefix . 'ppa_submissions',
				$this->id
			)
		);

		return array_map( 'intval', wp_list_pluck( (array) $rows, 'total', 'verdict_key' ) );
	}

	/**
	 * Validate assignment data
	 *
	 * @since 1.0.0
	 *
	 * @param array $data Assignment data to validate.
	 * @return true|WP_Error True on success, WP_Error on validation failure.
	 */
	protected static function validate_data( array $data ) {
		// Validate title (required for meaningful assignments).
		if ( isset( $data['title'] ) ) {
			$clean_title = trim( sanitize_text_field( $data['title'] ) );
			if ( '' === $clean_title ) {
				return new WP_Error(
					'pressprimer_assignment_empty_title',
					__( 'Assignment title cannot be empty.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate submission_type.
		if ( ! empty( $data['submission_type'] ) && ! in_array( $data['submission_type'], [ 'file', 'text', 'either' ], true ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_submission_type',
				__( 'Invalid submission type. Must be file, text, or either.', 'pressprimer-assignment' )
			);
		}

		// Validate status.
		if ( ! empty( $data['status'] ) && ! in_array( $data['status'], [ 'draft', 'published', 'archived' ], true ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_status',
				__( 'Invalid status. Must be draft, published, or archived.', 'pressprimer-assignment' )
			);
		}

		// Validate late_policy.
		if ( ! empty( $data['late_policy'] ) && ! in_array( $data['late_policy'], [ 'accept', 'penalty', 'reject' ], true ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_late_policy',
				__( 'Invalid late policy. Must be accept, penalty, or reject.', 'pressprimer-assignment' )
			);
		}

		// Validate due_at (null clears; otherwise a parseable MySQL datetime).
		if ( isset( $data['due_at'] ) && null !== $data['due_at'] && '' !== $data['due_at'] ) {
			$due_timestamp = strtotime( (string) $data['due_at'] );
			if ( false === $due_timestamp ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_due_at',
					__( 'Invalid due date format.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate max_points.
		if ( isset( $data['max_points'] ) ) {
			$points = floatval( $data['max_points'] );
			if ( $points < 0.01 || $points > 100000.00 ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_max_points',
					__( 'Max points must be between 0.01 and 100,000.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate passing_score.
		if ( isset( $data['passing_score'] ) ) {
			$score = floatval( $data['passing_score'] );
			if ( $score < 0.00 || $score > 100000.00 ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_passing_score',
					__( 'Passing score must be between 0 and 100,000.', 'pressprimer-assignment' )
				);
			}
		}

		// Cross-field: passing_score must not exceed max_points. Only
		// enforced when both fields are present in $data, so partial
		// updates that touch only one of the two still validate against
		// their own bounds without false positives.
		if ( isset( $data['max_points'] ) && isset( $data['passing_score'] ) ) {
			if ( floatval( $data['passing_score'] ) > floatval( $data['max_points'] ) ) {
				return new WP_Error(
					'pressprimer_assignment_passing_score_exceeds_max',
					__( 'Passing score cannot be greater than maximum points.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate max_file_size.
		if ( isset( $data['max_file_size'] ) ) {
			$size = absint( $data['max_file_size'] );
			if ( $size < 1024 || $size > 104857600 ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_file_size',
					__( 'Max file size must be between 1 KB and 100 MB.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate max_files.
		if ( isset( $data['max_files'] ) ) {
			$max = absint( $data['max_files'] );
			if ( $max < 1 || $max > 50 ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_max_files',
					__( 'Max files must be between 1 and 50.', 'pressprimer-assignment' )
				);
			}
		}

		// Validate max_resubmissions (0 = unlimited, 1-100 = limited retakes).
		if ( isset( $data['max_resubmissions'] ) ) {
			$max = absint( $data['max_resubmissions'] );
			if ( $max > 100 ) {
				return new WP_Error(
					'pressprimer_assignment_invalid_max_resubmissions',
					__( 'Max resubmissions must be between 0 and 100.', 'pressprimer-assignment' )
				);
			}
		}

		return true;
	}

	/**
	 * Get published assignments
	 *
	 * Retrieves assignments with status 'published'.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args Optional query arguments.
	 *                    - order_by: column to order by (default: created_at).
	 *                    - order: ASC or DESC (default: DESC).
	 *                    - limit: number of records to return.
	 *                    - offset: number of records to skip.
	 * @return array Array of Assignment instances.
	 */
	public static function get_published( array $args = [] ) {
		$defaults = [
			'where'    => [ 'status' => 'published' ],
			'order_by' => 'created_at',
			'order'    => 'DESC',
		];

		$args = wp_parse_args( $args, $defaults );

		// Ensure we always filter by published status.
		$args['where']['status'] = 'published';

		return static::find( $args );
	}

	/**
	 * Get allowed file types as array
	 *
	 * Decodes the JSON-stored file types. Returns default types if null.
	 *
	 * @since 1.0.0
	 *
	 * @return array Array of file extension strings.
	 */
	public function get_allowed_file_types() {
		if ( null === $this->allowed_file_types || '' === $this->allowed_file_types ) {
			// Default allowed types when none specified.
			return [ 'pdf', 'docx', 'txt', 'rtf', 'jpg', 'jpeg', 'png', 'gif' ];
		}

		$types = json_decode( $this->allowed_file_types, true );

		if ( ! is_array( $types ) ) {
			return [ 'pdf', 'docx', 'txt', 'rtf', 'jpg', 'jpeg', 'png', 'gif' ];
		}

		return $types;
	}

	/**
	 * Check whether it's graded with a result instead of points
	 *
	 * @since 3.0.0
	 *
	 * @return bool True when it is.
	 */
	public function is_qualitative() {
		return 'qualitative' === $this->grading_type;
	}

	/**
	 * Get the results it can be graded with, in display order
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Results with key, label, description and passing. Empty when it's graded with points.
	 */
	public function get_grading_scale() {
		$scale = $this->is_qualitative() ? json_decode( (string) $this->grading_scale_json, true ) : null;

		return is_array( $scale ) ? $scale : [];
	}

	/**
	 * Get a result from the scale
	 *
	 * @since 3.0.0
	 *
	 * @param string $key Result key.
	 * @return array|null Result with key, label, description and passing, or null.
	 */
	public function get_scale_entry( $key ) {
		foreach ( $this->get_grading_scale() as $entry ) {
			if ( (string) $key === $entry['key'] ) {
				return $entry;
			}
		}

		return null;
	}

	/**
	 * Get the decoded late policy configuration
	 *
	 * Decodes late_penalty_schedule_json and normalizes its shape: a single
	 * penalty percentage and/or a submission cutoff. Under the 'penalty'
	 * policy both are set ("late by up to X, deduct Y%, closed after X");
	 * under 'accept' only the optional cutoff applies. Returns null when
	 * nothing usable is stored — callers treat null as "no penalty, no
	 * cutoff".
	 *
	 * @since 2.2.0
	 *
	 * @return array|null Array with 'cutoff_hours' (float|null),
	 *                    'penalty_percent' (float|null), and 'basis'
	 *                    ('max_points'|'raw_score'), or null.
	 */
	public function get_late_penalty_schedule() {
		if ( null === $this->late_penalty_schedule_json || '' === $this->late_penalty_schedule_json ) {
			return null;
		}

		$decoded = json_decode( $this->late_penalty_schedule_json, true );

		if ( ! is_array( $decoded ) ) {
			return null;
		}

		$cutoff  = isset( $decoded['cutoff_hours'] ) && is_numeric( $decoded['cutoff_hours'] ) && (float) $decoded['cutoff_hours'] > 0
			? (float) $decoded['cutoff_hours']
			: null;
		$percent = isset( $decoded['penalty_percent'] ) && is_numeric( $decoded['penalty_percent'] )
			? (float) $decoded['penalty_percent']
			: null;

		// An empty config carries no policy at all.
		if ( null === $cutoff && null === $percent ) {
			return null;
		}

		return [
			'cutoff_hours'    => $cutoff,
			'penalty_percent' => $percent,
			'basis'           => isset( $decoded['basis'] ) && 'raw_score' === $decoded['basis']
				? 'raw_score'
				: 'max_points',
		];
	}

	/**
	 * Get the effective due date for a specific user
	 *
	 * Starts from the assignment's own due date and lets addons supersede
	 * it: Educator's per-group dates already hook this filter, and
	 * Educator 2.2's per-student overrides will use the same path. This
	 * is the single effective-due-date calculation path — every lateness
	 * decision (penalty resolution, cutoff enforcement, display) must go
	 * through it. No addon-specific branches.
	 *
	 * @since 2.2.0
	 *
	 * @param int $user_id User ID.
	 * @return string|null Effective due date as a UTC MySQL datetime, or
	 *                     null when the user has no due date.
	 */
	public function get_due_date_for_user( $user_id ) {
		/**
		 * Filters the effective due date for a user on an assignment.
		 *
		 * The default is the assignment's own due_at (UTC MySQL datetime,
		 * or null when the assignment has no due date). Addons return a
		 * superseding date for users they manage — Educator returns
		 * per-group distribution dates (the latest wins when the user is
		 * in several groups); per-student overrides arrive in Educator
		 * 2.2 through this same filter.
		 *
		 * @since 2.2.0
		 *
		 * @param string|null $due_date      Due date (UTC MySQL datetime) or null.
		 * @param int         $assignment_id Assignment ID.
		 * @param int         $user_id       User ID.
		 */
		return apply_filters(
			'pressprimer_assignment_due_date_for_user',
			$this->due_at,
			(int) $this->id,
			absint( $user_id )
		);
	}

	/**
	 * Get submissions for this assignment
	 *
	 * Retrieves all submissions associated with this assignment.
	 * Delegates to the Submission model when available.
	 *
	 * @since 1.0.0
	 *
	 * @param array $args Optional query arguments passed to Submission::find().
	 * @return array Array of Submission instances.
	 */
	public function get_submissions( array $args = [] ) {
		if ( ! class_exists( 'PressPrimer_Assignment_Submission' ) ) {
			return [];
		}

		$defaults = [
			'where'    => [ 'assignment_id' => $this->id ],
			'order_by' => 'created_at',
			'order'    => 'DESC',
		];

		$args = wp_parse_args( $args, $defaults );

		// Ensure we always filter by this assignment.
		$args['where']['assignment_id'] = $this->id;

		return PressPrimer_Assignment_Submission::find( $args );
	}

	/**
	 * Get categories for this assignment
	 *
	 * Lazy-loads and caches the category relationships.
	 *
	 * @since 1.0.0
	 *
	 * @param bool $force Force reload from database.
	 * @return array Array of Category instances.
	 */
	public function get_categories( $force = false ) {
		if ( null !== $this->_categories && ! $force ) {
			return $this->_categories;
		}

		if ( ! class_exists( 'PressPrimer_Assignment_Category' ) ) {
			return [];
		}

		global $wpdb;

		$tax_table      = $wpdb->prefix . 'ppa_assignment_tax';
		$category_table = $wpdb->prefix . 'ppa_categories';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				"SELECT c.* FROM {$category_table} c INNER JOIN {$tax_table} t ON c.id = t.category_id WHERE t.assignment_id = %d ORDER BY c.name ASC",
				$this->id
			)
		);

		$this->_categories = [];
		if ( $rows ) {
			foreach ( $rows as $row ) {
				$this->_categories[] = PressPrimer_Assignment_Category::from_row( $row );
			}
		}

		return $this->_categories;
	}

	/**
	 * Check that category and tag IDs exist
	 *
	 * @since 3.0.0
	 *
	 * @param int[] $category_ids Category and tag IDs.
	 * @return true|WP_Error True, or a WP_Error (status 400) naming the first bad ID.
	 */
	public static function validate_category_ids( array $category_ids ) {
		global $wpdb;

		$category_ids = array_values( array_unique( array_filter( array_map( 'absint', $category_ids ) ) ) );

		if ( empty( $category_ids ) ) {
			return true;
		}

		$table        = $wpdb->prefix . 'ppa_categories';
		$placeholders = implode( ',', array_fill( 0, count( $category_ids ), '%d' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$found = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE id IN ({$placeholders}) AND taxonomy IN ('category', 'tag')", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix, $placeholders is a generated string of %d tokens.
				$category_ids
			)
		);

		$missing = array_diff( $category_ids, array_map( 'intval', $found ) );

		if ( $missing ) {
			return new WP_Error(
				'ppa_invalid_category',
				sprintf(
					/* translators: %d: category or tag ID */
					__( 'Category or tag %d doesn\'t exist.', 'pressprimer-assignment' ),
					(int) reset( $missing )
				),
				[ 'status' => 400 ]
			);
		}

		return true;
	}

	/**
	 * Set categories for this assignment
	 *
	 * Replaces the assignment's category and tag links with the given IDs.
	 * With a user, only categories that user may use are attached, and
	 * existing links to categories they may not use are kept, so a teacher's
	 * save never removes an administrator's category.
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Validates the IDs; takes the user whose rules apply.
	 *
	 * @param array    $category_ids Array of category and tag IDs.
	 * @param int|null $user_id      User whose usable-category rule applies, or null for none.
	 * @return true|WP_Error True on success, or a WP_Error (status 400) for an unknown ID.
	 */
	public function set_categories( array $category_ids, $user_id = null ) {
		global $wpdb;

		$category_ids = array_values( array_unique( array_filter( array_map( 'absint', $category_ids ) ) ) );
		$valid        = self::validate_category_ids( $category_ids );

		if ( is_wp_error( $valid ) ) {
			return $valid;
		}

		$tax_table = $wpdb->prefix . 'ppa_assignment_tax';

		// Get old category IDs before removing (for count updates).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$old_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT category_id FROM {$tax_table} WHERE assignment_id = %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$this->id
			)
		);
		$old_ids = array_map( 'absint', $old_ids );

		$new_ids = $category_ids;

		if ( null !== $user_id ) {
			$user_id = absint( $user_id );
			$usable  = [];

			foreach ( $category_ids as $category_id ) {
				if ( PressPrimer_Assignment_Access_Service::can_use_category( $category_id, $user_id ) ) {
					$usable[] = $category_id;
				}
			}

			$kept = [];
			foreach ( $old_ids as $category_id ) {
				if ( ! PressPrimer_Assignment_Access_Service::can_use_category( $category_id, $user_id ) ) {
					$kept[] = $category_id;
				}
			}

			$new_ids = array_values( array_unique( array_merge( $usable, $kept ) ) );
		}

		// Remove existing relationships.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->delete(
			$tax_table,
			[ 'assignment_id' => $this->id ],
			[ '%d' ]
		);

		// Insert new relationships.
		foreach ( $new_ids as $category_id ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery
			$wpdb->insert(
				$tax_table,
				[
					'assignment_id' => $this->id,
					'category_id'   => $category_id,
				],
				[ '%d', '%d' ]
			);
		}

		// Clear cached categories.
		$this->_categories = null;

		// Update counts for all affected categories.
		if ( class_exists( 'PressPrimer_Assignment_Category' ) ) {
			$affected_ids = array_unique( array_merge( $old_ids, $new_ids ) );
			foreach ( $affected_ids as $cat_id ) {
				PressPrimer_Assignment_Category::update_counts( $cat_id );
			}
		}

		return true;
	}

	/**
	 * Delete assignment and clean up relationships
	 *
	 * Removes taxonomy relationships and updates category counts
	 * before deleting the assignment record.
	 *
	 * @since 1.0.0
	 *
	 * @return bool|WP_Error True on success, WP_Error on failure.
	 */
	public function delete() {
		global $wpdb;

		$tax_table = $wpdb->prefix . 'ppa_assignment_tax';

		// Get category IDs before removing relationships.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$category_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT category_id FROM {$tax_table} WHERE assignment_id = %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$this->id
			)
		);

		// Remove taxonomy relationships.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->delete(
			$tax_table,
			[ 'assignment_id' => $this->id ],
			[ '%d' ]
		);

		// Delete the assignment.
		$result = parent::delete();

		// Update counts for affected categories.
		if ( true === $result && ! empty( $category_ids ) && class_exists( 'PressPrimer_Assignment_Category' ) ) {
			foreach ( $category_ids as $cat_id ) {
				PressPrimer_Assignment_Category::update_counts( absint( $cat_id ) );
			}
		}

		return $result;
	}

	/**
	 * Delete the assignment with everything submitted to it, as a user
	 *
	 * Runs until everything is gone. Where a request could time out, use
	 * delete_batch_for_user().
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User deleting it.
	 * @return true|WP_Error True when it's deleted, WP_Error (403, 409 or 500) otherwise.
	 */
	public function delete_for_user( $user_id ) {
		do {
			$remaining = $this->delete_batch_for_user( $user_id );

			if ( is_wp_error( $remaining ) ) {
				return $remaining;
			}
		} while ( $remaining > 0 );

		return true;
	}

	/**
	 * Delete the next batch of the assignment's submissions, as a user
	 *
	 * Call it until it returns 0: the assignment itself goes with the last
	 * batch. The first call makes it a draft, so nothing new comes in, and
	 * marks it. If the calls stop halfway, the next one goes on where they
	 * stopped.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User deleting it.
	 * @param int $limit   Submissions to delete.
	 * @return int|WP_Error How many submissions are left, or WP_Error (403, 409 or 500).
	 */
	public function delete_batch_for_user( $user_id, $limit = self::DELETE_BATCH_SIZE ) {
		global $wpdb;

		$allowed = PressPrimer_Assignment_Access_Service::can_delete_assignment( $this, absint( $user_id ) );

		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		if ( true !== $allowed ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You do not have permission to delete this assignment.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		$id    = (int) $this->id;
		$title = $this->title;
		$table = $wpdb->prefix . 'ppa_submissions';

		if ( ! $this->is_deleting() ) {
			/**
			 * Fires before an assignment and its submissions are deleted.
			 *
			 * @since 1.0.0
			 *
			 * @param PressPrimer_Assignment_Assignment $assignment The assignment being deleted.
			 */
			do_action( 'pressprimer_assignment_before_delete', $this );

			update_option( self::DELETING_OPTION_PREFIX . $id, time(), false );

			// Not save(): this isn't an edit, and old settings that no longer
			// validate must not stop it.
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$wpdb->update( $wpdb->prefix . 'ppa_assignments', [ 'status' => 'draft' ], [ 'id' => $id ], [ '%s' ], [ '%d' ] );
			$this->set_stored_value( 'status', 'draft' );
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$submission_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE assignment_id = %d ORDER BY id ASC LIMIT %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.
				$id,
				max( 1, absint( $limit ) )
			)
		);

		foreach ( $submission_ids as $submission_id ) {
			$submission = PressPrimer_Assignment_Submission::get( (int) $submission_id );
			$result     = $submission ? $submission->delete( 'assignment' ) : true;

			if ( is_wp_error( $result ) ) {
				$result->add_data( [ 'status' => 500 ] );
				return $result;
			}
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$remaining = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE assignment_id = %d", $id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.

		if ( $remaining > 0 ) {
			return $remaining;
		}

		$result = $this->delete();

		if ( is_wp_error( $result ) ) {
			$result->add_data( [ 'status' => 500 ] );
			return $result;
		}

		delete_option( self::DELETING_OPTION_PREFIX . $id );

		/**
		 * Fires after an assignment is deleted.
		 *
		 * @since 1.0.0
		 *
		 * @param int $id The deleted assignment ID.
		 */
		do_action( 'pressprimer_assignment_deleted', $id );

		/** This action is documented in includes/services/class-ppa-grading-service.php */
		do_action(
			'pressprimer_assignment_log_event',
			'assignment.deleted',
			'assignment',
			$id,
			[
				'title' => $title,
			]
		);

		if ( class_exists( 'PressPrimer_Assignment_Statistics_Service' ) ) {
			PressPrimer_Assignment_Statistics_Service::clear_all_caches();
		}

		return 0;
	}

	/**
	 * Whether the assignment is partly deleted
	 *
	 * It can't be edited or published then, and learners don't see it.
	 *
	 * @since 3.0.0
	 *
	 * @return bool True from the first batch until it's gone.
	 */
	public function is_deleting() {
		return (bool) get_option( self::DELETING_OPTION_PREFIX . (int) $this->id );
	}

	/**
	 * Count the submissions of several assignments, without drafts
	 *
	 * @since 3.0.0
	 *
	 * @param int[] $assignment_ids Assignment IDs.
	 * @return array<int, int> Counts by assignment ID. Those with none aren't in it.
	 */
	public static function count_submissions( array $assignment_ids ) {
		global $wpdb;

		$assignment_ids = array_values( array_filter( array_map( 'absint', $assignment_ids ) ) );

		if ( ! $assignment_ids ) {
			return [];
		}

		$table        = $wpdb->prefix . 'ppa_submissions';
		$placeholders = implode( ', ', array_fill( 0, count( $assignment_ids ), '%d' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT assignment_id, COUNT(*) AS total FROM {$table} WHERE status != 'draft' AND assignment_id IN ( {$placeholders} ) GROUP BY assignment_id", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- Table name from $wpdb->prefix, one %d per ID.
				$assignment_ids
			)
		);

		return array_map( 'intval', wp_list_pluck( (array) $rows, 'total', 'assignment_id' ) );
	}

	/**
	 * Duplicate an assignment.
	 *
	 * Creates a new draft assignment with all settings and taxonomy relationships
	 * copied from the source. Submissions, submission files, and cached counts are
	 * not copied. The duplicate is owned by the duplicating user regardless of the
	 * source author, and gets only the categories and tags that user may use.
	 * Wraps the row insert and taxonomy copy in a single transaction so a partial
	 * failure leaves no orphan rows. Permission is the caller's check
	 * (pressprimer_assignment_can_edit_assignment()).
	 *
	 * @since 2.1.0
	 * @since 3.0.0 Takes the duplicating user; reports skipped categories.
	 *
	 * @param int        $source_id          Source assignment ID.
	 * @param int        $user_id            Duplicating user. Default 0, the current user.
	 * @param int[]|null $skipped_categories Optional. Receives the IDs of categories and tags
	 *                                       the user may not use, which the copy leaves out.
	 * @return int|WP_Error New assignment ID on success, WP_Error on failure.
	 */
	public static function duplicate( int $source_id, int $user_id = 0, &$skipped_categories = null ) {
		global $wpdb;

		$source = self::get( $source_id );
		if ( ! $source ) {
			return new WP_Error(
				'not_found',
				__( 'Source assignment not found.', 'pressprimer-assignment' )
			);
		}

		// Build the new row from the source. parent::create() filters by
		// fillable fields, so id/created_at/updated_at are dropped automatically;
		// the DB sets created_at and updated_at via DEFAULT CURRENT_TIMESTAMP.
		$data = $source->to_array();

		$data['uuid']  = wp_generate_uuid4();
		$data['title'] = sprintf(
			/* translators: %s: source assignment title */
			__( '%s (Copy)', 'pressprimer-assignment' ),
			$source->title
		);
		$user_id                  = $user_id ? $user_id : get_current_user_id();
		$skipped_categories       = [];
		$data['status']           = 'draft';
		$data['author_id']        = $user_id;
		$data['submission_count'] = 0;
		$data['graded_count']     = 0;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->query( 'START TRANSACTION' );

		$new_id = self::create( $data );
		if ( is_wp_error( $new_id ) ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$wpdb->query( 'ROLLBACK' );
			return $new_id;
		}

		// Copy taxonomy relationships from the source.
		$tax_table = $wpdb->prefix . 'ppa_assignment_tax';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$category_ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT category_id FROM {$tax_table} WHERE assignment_id = %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				$source_id
			)
		);

		$copied_ids = [];
		foreach ( array_map( 'absint', $category_ids ) as $category_id ) {
			if ( ! PressPrimer_Assignment_Access_Service::can_use_category( $category_id, $user_id ) ) {
				$skipped_categories[] = $category_id;
				continue;
			}

			$copied_ids[] = $category_id;

			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$wpdb->insert(
				$tax_table,
				[
					'assignment_id' => $new_id,
					'category_id'   => absint( $category_id ),
				],
				[ '%d', '%d' ]
			);
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->query( 'COMMIT' );

		// Bump category counts for the newly attached categories.
		if ( ! empty( $copied_ids ) && class_exists( 'PressPrimer_Assignment_Category' ) ) {
			foreach ( $copied_ids as $cat_id ) {
				PressPrimer_Assignment_Category::update_counts( absint( $cat_id ) );
			}
		}

		/**
		 * Fires after an assignment is duplicated.
		 *
		 * Addons hook this to copy their own per-assignment data, e.g.
		 * Educator copies the rubric attachment, Enterprise records an audit
		 * event. The hook signature is stable for the lifetime of the suite.
		 *
		 * @since 2.1.0
		 * @since 3.0.0 Third argument: the duplicating user.
		 *
		 * @param int $new_assignment_id    The duplicate's assignment ID.
		 * @param int $source_assignment_id The source assignment's ID.
		 * @param int $user_id              The user who made the copy.
		 */
		do_action( 'pressprimer_assignment_assignment_duplicated', $new_id, $source_id, $user_id );

		return $new_id;
	}

	/**
	 * Find assignments for an LMS editor's assignment picker
	 *
	 * Published assignments the user wrote, or every published assignment
	 * for a manage_all user. Without a search term, the most recent.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $user_id User the picker is for.
	 * @param string $search  Title search, or '' for the most recent.
	 * @return array Rows with id and title.
	 */
	public static function find_for_lms_picker( $user_id, $search = '' ) {
		global $wpdb;

		$table   = $wpdb->prefix . 'ppa_assignments';
		$user_id = absint( $user_id );
		$all     = $user_id && user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL );

		if ( ! $all && ! $user_id ) {
			return [];
		}

		$search = (string) $search;

		// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Editor search results, not suitable for caching.
		if ( '' === $search ) {
			$rows = $all
				? $wpdb->get_results( "SELECT id, title FROM {$table} WHERE status = 'published' ORDER BY id DESC LIMIT 50" ) // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix.
				: $wpdb->get_results( $wpdb->prepare( "SELECT id, title FROM {$table} WHERE status = 'published' AND author_id = %d ORDER BY id DESC LIMIT 50", $user_id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix.
		} else {
			$like = '%' . $wpdb->esc_like( $search ) . '%';
			$rows = $all
				? $wpdb->get_results( $wpdb->prepare( "SELECT id, title FROM {$table} WHERE title LIKE %s AND status = 'published' ORDER BY title ASC LIMIT 20", $like ) ) // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix.
				: $wpdb->get_results( $wpdb->prepare( "SELECT id, title FROM {$table} WHERE title LIKE %s AND status = 'published' AND author_id = %d ORDER BY title ASC LIMIT 20", $like, $user_id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $table from $wpdb->prefix.
		}
		// phpcs:enable WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching

		return $rows ? $rows : [];
	}

	/**
	 * Check if assignment accepts submissions
	 *
	 * @since 1.0.0
	 *
	 * @return bool True if assignment is published.
	 */
	public function accepts_submissions() {
		return 'published' === $this->status;
	}

	/**
	 * Check if assignment accepts text submissions
	 *
	 * @since 1.0.0
	 *
	 * @return bool True if text submissions are allowed.
	 */
	public function accepts_text_submission() {
		return in_array( $this->submission_type, [ 'text', 'either' ], true );
	}

	/**
	 * Check if assignment accepts file uploads
	 *
	 * @since 1.0.0
	 *
	 * @return bool True if file uploads are allowed.
	 */
	public function accepts_file_upload() {
		return in_array( $this->submission_type, [ 'file', 'either' ], true );
	}

	/**
	 * Update cached submission count
	 *
	 * Recalculates and stores the submission count for this assignment.
	 *
	 * @since 1.0.0
	 *
	 * @return int Updated count.
	 */
	public function update_submission_count() {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		$assignments = $wpdb->prefix . 'ppa_assignments';

		// One atomic statement, never save(): a submission arriving while
		// this assignment is being edited can't lose its count, and the
		// recount doesn't fire pressprimer_assignment_updated.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->query(
			$wpdb->prepare(
				"UPDATE {$assignments} SET submission_count = (SELECT COUNT(*) FROM {$table} WHERE assignment_id = %d AND status != %s) WHERE id = %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix.
				$this->id,
				'draft',
				$this->id
			)
		);

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT submission_count FROM {$assignments} WHERE id = %d", $this->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.

		$this->set_stored_value( 'submission_count', $count );

		return $count;
	}

	/**
	 * Update cached graded count
	 *
	 * Recalculates and stores the graded submission count for this assignment.
	 *
	 * @since 1.0.0
	 *
	 * @return int Updated count.
	 */
	public function update_graded_count() {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		$assignments = $wpdb->prefix . 'ppa_assignments';

		// One atomic statement, never save() (see update_submission_count()).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->query(
			$wpdb->prepare(
				"UPDATE {$assignments} SET graded_count = (SELECT COUNT(*) FROM {$table} WHERE assignment_id = %d AND status = %s) WHERE id = %d", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table names from $wpdb->prefix.
				$this->id,
				'graded',
				$this->id
			)
		);

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT graded_count FROM {$assignments} WHERE id = %d", $this->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix.

		$this->set_stored_value( 'graded_count', $count );

		return $count;
	}
}
