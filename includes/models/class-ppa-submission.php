<?php
/**
 * Submission model
 *
 * Represents a student's submission for an assignment.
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
 * Submission model class
 *
 * Handles CRUD operations for submissions, including status workflow,
 * grading, and file management.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Submission extends PressPrimer_Assignment_Model {

	/**
	 * Status: Student has started but not submitted.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const STATUS_DRAFT = 'draft';

	/**
	 * Status: Student has submitted, awaiting grading.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const STATUS_SUBMITTED = 'submitted';

	/**
	 * Status: Grader has opened the submission.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const STATUS_GRADING = 'grading';

	/**
	 * Status: Grader has assigned a score and feedback.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const STATUS_GRADED = 'graded';

	/**
	 * Status: Feedback has been released to student.
	 *
	 * @since 1.0.0
	 * @var string
	 */
	const STATUS_RETURNED = 'returned';

	/**
	 * A teacher gave the grade
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const GRADED_BY_TEACHER = 'teacher';

	/**
	 * AI gave the grade
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const GRADED_BY_AI = 'ai';

	/**
	 * Submission UUID
	 *
	 * @since 1.0.0
	 * @var string
	 */
	public $uuid = '';

	/**
	 * Assignment ID
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $assignment_id = 0;

	/**
	 * User ID
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $user_id = 0;

	/**
	 * Submission number (for resubmissions)
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $submission_number = 1;

	/**
	 * Submission status
	 *
	 * @since 1.0.0
	 * @var string draft|submitted|grading|graded|returned
	 */
	public $status = 'draft';

	/**
	 * Student notes (context provided with upload)
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $student_notes = null;

	/**
	 * Text content for text-based submissions
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $text_content = null;

	/**
	 * Word count for text-based submissions
	 *
	 * @since 1.0.0
	 * @var int|null
	 */
	public $word_count = null;

	/**
	 * Submitted timestamp
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $submitted_at = null;

	/**
	 * Graded timestamp
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $graded_at = null;

	/**
	 * Returned timestamp
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $returned_at = null;

	/**
	 * Grader user ID
	 *
	 * @since 1.0.0
	 * @var int|null
	 */
	public $grader_id = null;

	/**
	 * What graded it
	 *
	 * Null when ungraded, or graded before 3.0 (by a teacher).
	 *
	 * @since 3.0.0
	 * @var string|null teacher|ai
	 */
	public $graded_by = null;

	/**
	 * Active grading time in seconds
	 *
	 * Cumulative time the grader spent actively grading this submission.
	 *
	 * @since 1.0.0
	 * @var int|null
	 */
	public $grading_time_seconds = null;

	/**
	 * Score
	 *
	 * @since 1.0.0
	 * @var float|null
	 */
	public $score = null;

	/**
	 * Assignment max_points snapshot recorded at grade time
	 *
	 * Captured by the grading service so a later edit to the assignment's
	 * max_points doesn't retroactively shift the displayed score. Null on
	 * rows graded before this column existed; consumers should fall back
	 * to the live assignment max_points in that case.
	 *
	 * @since 2.1.0
	 * @var float|null
	 */
	public $max_points_at_grading = null;

	/**
	 * Grader feedback
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $feedback = null;

	/**
	 * Whether submission passed
	 *
	 * @since 1.0.0
	 * @var int|null
	 */
	public $passed = null;

	/**
	 * Key of the result it was given, on a qualitative assignment
	 *
	 * @since 3.0.0
	 * @var string|null
	 */
	public $verdict_key = null;

	/**
	 * Label of that result when it was given
	 *
	 * A snapshot, so renaming the result later doesn't change grades already given.
	 *
	 * @since 3.0.0
	 * @var string|null
	 */
	public $verdict_label = null;

	/**
	 * Cached file count
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $file_count = 0;

	/**
	 * Cached total file size
	 *
	 * @since 1.0.0
	 * @var int
	 */
	public $total_file_size = 0;

	/**
	 * Metadata JSON
	 *
	 * @since 1.0.0
	 * @var string|null
	 */
	public $meta_json = null;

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
	 * Cached files
	 *
	 * @since 1.0.0
	 * @var array|null
	 */
	private $_files = null;

	/**
	 * Cached assignment
	 *
	 * @since 1.0.0
	 * @var PressPrimer_Assignment_Assignment|null
	 */
	private $_assignment = null;

	/**
	 * Get table name
	 *
	 * @since 1.0.0
	 *
	 * @return string Table name without prefix.
	 */
	protected static function get_table_name() {
		return 'ppa_submissions';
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
			'assignment_id',
			'user_id',
			'submission_number',
			'status',
			'student_notes',
			'text_content',
			'word_count',
			'submitted_at',
			'graded_at',
			'returned_at',
			'grader_id',
			'graded_by',
			'grading_time_seconds',
			'score',
			'max_points_at_grading',
			'feedback',
			'passed',
			'verdict_key',
			'verdict_label',
			'file_count',
			'total_file_size',
			'meta_json',
		];
	}

	/**
	 * Get valid statuses
	 *
	 * @since 1.0.0
	 *
	 * @return array Valid status values.
	 */
	public static function get_valid_statuses() {
		return [
			self::STATUS_DRAFT,
			self::STATUS_SUBMITTED,
			self::STATUS_GRADING,
			self::STATUS_GRADED,
			self::STATUS_RETURNED,
		];
	}

	/**
	 * Create new submission
	 *
	 * Validates input and creates a new submission record.
	 *
	 * @since 1.0.0
	 *
	 * @param array $data Submission data.
	 * @return int|WP_Error Submission ID on success, WP_Error on failure.
	 */
	public static function create( array $data ) {
		// Validate required fields.
		if ( empty( $data['assignment_id'] ) ) {
			return new WP_Error(
				'pressprimer_assignment_missing_assignment',
				__( 'Assignment ID is required.', 'pressprimer-assignment' )
			);
		}

		// Validate status.
		if ( ! empty( $data['status'] ) && ! in_array( $data['status'], self::get_valid_statuses(), true ) ) {
			return new WP_Error(
				'pressprimer_assignment_invalid_status',
				__( 'Invalid submission status.', 'pressprimer-assignment' )
			);
		}

		// Generate UUID if not provided.
		if ( empty( $data['uuid'] ) ) {
			$data['uuid'] = wp_generate_uuid4();
		}

		// Set user to current user if not provided.
		if ( empty( $data['user_id'] ) ) {
			$data['user_id'] = get_current_user_id();
		}

		// Set default status if not provided.
		if ( empty( $data['status'] ) ) {
			$data['status'] = self::STATUS_DRAFT;
		}

		// Call parent create.
		$submission_id = parent::create( $data );

		// Fire action hook for addons.
		if ( ! is_wp_error( $submission_id ) ) {
			/**
			 * Fires after a submission is created.
			 *
			 * @since 1.0.0
			 *
			 * @param int   $submission_id The submission ID.
			 * @param array $data          The submission data.
			 */
			do_action( 'pressprimer_assignment_submission_created', $submission_id, $data );
		}

		return $submission_id;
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
		$result = parent::save();

		// Fire action hook for addons when something was written.
		if ( true === $result && $this->get_saved_fields() ) {
			/**
			 * Fires after a submission is updated.
			 *
			 * Since 3.0.0 it fires only when a field changed.
			 *
			 * @since 1.0.0
			 *
			 * @param PressPrimer_Assignment_Submission $submission The submission instance.
			 */
			do_action( 'pressprimer_assignment_submission_updated', $this );
		}

		return $result;
	}

	/**
	 * Change the status only if it's still one of the expected ones
	 *
	 * One conditional UPDATE, so a status that changed since this
	 * submission was loaded (another teacher, a background grade) is never
	 * overwritten.
	 *
	 * @since 3.0.0
	 *
	 * @param string   $new_status        Status to set.
	 * @param string[] $expected_statuses Statuses the submission must still have.
	 * @param bool     $notify            Whether to fire pressprimer_assignment_submission_updated. False when save() follows.
	 * @return bool True when the status was changed.
	 */
	public function update_status_if( $new_status, array $expected_statuses, $notify = true ) {
		global $wpdb;

		if ( empty( $this->id ) || ! in_array( $new_status, self::get_valid_statuses(), true ) || empty( $expected_statuses ) ) {
			return false;
		}

		$table        = static::get_full_table_name();
		$placeholders = implode( ',', array_fill( 0, count( $expected_statuses ), '%s' ) );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$rows = $wpdb->query(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Dynamic status count.
			$wpdb->prepare(
				"UPDATE {$table} SET status = %s WHERE id = %d AND status IN ({$placeholders})", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from the model, $placeholders is a generated string of %s tokens.
				array_merge( [ $new_status, (int) $this->id ], array_values( $expected_statuses ) )
			)
		);

		if ( 1 !== (int) $rows ) {
			// Reload the current status so the caller sees what it is.
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$current = $wpdb->get_var( $wpdb->prepare( "SELECT status FROM {$table} WHERE id = %d", (int) $this->id ) ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from the model.

			if ( null !== $current ) {
				$this->set_stored_value( 'status', $current );
			}

			return false;
		}

		$this->set_stored_value( 'status', $new_status );

		if ( $notify ) {
			/** This action is documented in includes/models/class-ppa-submission.php */
			do_action( 'pressprimer_assignment_submission_updated', $this );
		}

		return true;
	}

	/**
	 * Get submissions for an assignment
	 *
	 * @since 1.0.0
	 *
	 * @param int   $assignment_id Assignment ID.
	 * @param array $args          Optional query arguments.
	 * @return array Array of Submission instances.
	 */
	public static function get_for_assignment( $assignment_id, array $args = [] ) {
		$assignment_id = absint( $assignment_id );

		$defaults = [
			'where'    => [ 'assignment_id' => $assignment_id ],
			'order_by' => 'created_at',
			'order'    => 'DESC',
		];

		$args = wp_parse_args( $args, $defaults );

		// Ensure we always filter by this assignment.
		$args['where']['assignment_id'] = $assignment_id;

		return static::find( $args );
	}

	/**
	 * Get submissions for a user
	 *
	 * @since 1.0.0
	 *
	 * @param int   $user_id User ID.
	 * @param array $args    Optional query arguments.
	 * @return array Array of Submission instances.
	 */
	public static function get_for_user( $user_id, array $args = [] ) {
		$user_id = absint( $user_id );

		$defaults = [
			'where'    => [ 'user_id' => $user_id ],
			'order_by' => 'created_at',
			'order'    => 'DESC',
		];

		$args = wp_parse_args( $args, $defaults );

		// Ensure we always filter by this user.
		$args['where']['user_id'] = $user_id;

		return static::find( $args );
	}

	/**
	 * Get files for this submission
	 *
	 * Lazy-loads and caches the file relationships.
	 *
	 * @since 1.0.0
	 *
	 * @param bool $force Force reload from database.
	 * @return array Array of Submission_File instances.
	 */
	public function get_files( $force = false ) {
		if ( null !== $this->_files && ! $force ) {
			return $this->_files;
		}

		if ( ! class_exists( 'PressPrimer_Assignment_Submission_File' ) ) {
			return [];
		}

		$this->_files = PressPrimer_Assignment_Submission_File::get_for_submission( $this->id );

		return $this->_files;
	}

	/**
	 * Get the parent assignment
	 *
	 * Lazy-loads and caches the assignment.
	 *
	 * @since 1.0.0
	 *
	 * @return PressPrimer_Assignment_Assignment|null Assignment instance or null.
	 */
	public function get_assignment() {
		if ( null === $this->_assignment ) {
			$this->_assignment = PressPrimer_Assignment_Assignment::get( $this->assignment_id );
		}

		return $this->_assignment;
	}

	/**
	 * Check if this is a text-based submission
	 *
	 * @since 1.0.0
	 *
	 * @return bool True if submission has text content.
	 */
	public function is_text_submission() {
		return ! empty( $this->text_content );
	}

	/**
	 * Get all metadata
	 *
	 * @since 1.0.0
	 *
	 * @return array Metadata array.
	 */
	public function get_all_meta() {
		if ( empty( $this->meta_json ) ) {
			return [];
		}

		$meta = json_decode( $this->meta_json, true );

		return is_array( $meta ) ? $meta : [];
	}

	/**
	 * Get a single metadata value
	 *
	 * @since 1.0.0
	 *
	 * @param string $key     Metadata key.
	 * @param mixed  $default Default value if key not found.
	 * @return mixed Metadata value or default.
	 */
	public function get_meta( $key, $default = null ) {
		$meta = $this->get_all_meta();

		return isset( $meta[ $key ] ) ? $meta[ $key ] : $default;
	}

	/**
	 * Set a metadata value
	 *
	 * @since 1.0.0
	 *
	 * @param string $key   Metadata key.
	 * @param mixed  $value Metadata value.
	 * @return PressPrimer_Assignment_Submission This instance for chaining.
	 */
	public function set_meta( $key, $value ) {
		$meta            = $this->get_all_meta();
		$meta[ $key ]    = $value;
		$this->meta_json = wp_json_encode( $meta );

		return $this;
	}

	/**
	 * Get the status as the learner may see it
	 *
	 * @since 3.0.0
	 *
	 * @return string Status. Graded work is 'grading' until it's returned.
	 */
	public function get_learner_status() {
		return self::STATUS_GRADED === $this->status ? self::STATUS_GRADING : $this->status;
	}

	/**
	 * Get the submission as the learner may see it
	 *
	 * For templates, which a theme can replace with its own: nothing of a grade
	 * is in it until the work is returned. Never save it.
	 *
	 * @since 3.0.0
	 *
	 * @return PressPrimer_Assignment_Submission This submission when it's returned, otherwise a copy without a grade.
	 */
	public function get_learner_view() {
		if ( self::STATUS_RETURNED === $this->status ) {
			return $this;
		}

		$view         = clone $this;
		$view->status = $this->get_learner_status();

		foreach ( [ 'score', 'passed', 'feedback', 'verdict_key', 'verdict_label', 'grader_id', 'graded_by', 'graded_at' ] as $field ) {
			$view->$field = null;
		}

		return $view;
	}

	/**
	 * Get who gave the grade
	 *
	 * @since 3.0.0
	 *
	 * @return string|null 'teacher', 'ai', or null when it isn't graded.
	 */
	public function get_graded_by() {
		return self::resolve_graded_by( $this );
	}

	/**
	 * Get who gave the grade on a submission or a list row
	 *
	 * Grades from before 3.0 don't say, and were all given by teachers.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object $row Submission, or a row with status and graded_by.
	 * @return string|null 'teacher', 'ai', or null when it isn't graded.
	 */
	public static function resolve_graded_by( $row ) {
		if ( ! in_array( $row->status, [ self::STATUS_GRADED, self::STATUS_RETURNED ], true ) ) {
			return null;
		}

		return isset( $row->graded_by ) && self::GRADED_BY_AI === $row->graded_by ? self::GRADED_BY_AI : self::GRADED_BY_TEACHER;
	}

	/**
	 * Get the grader's name
	 *
	 * @since 3.0.0
	 *
	 * @return string|null Display name, or null when it isn't graded, AI graded it or the user is gone.
	 */
	public function get_grader_name() {
		$grader = self::GRADED_BY_TEACHER === $this->get_graded_by() && $this->grader_id ? get_userdata( (int) $this->grader_id ) : false;

		return $grader ? $grader->display_name : null;
	}

	/**
	 * Get which AI gave the grade
	 *
	 * @since 3.0.0
	 *
	 * @return array|null 'provider' and 'model', either may be ''. Null when AI didn't grade it.
	 */
	public function get_ai_grading() {
		if ( self::GRADED_BY_AI !== $this->get_graded_by() ) {
			return null;
		}

		$ai = (array) $this->get_meta( 'ai_grading', [] );

		return [
			'provider' => isset( $ai['provider'] ) ? (string) $ai['provider'] : '',
			'model'    => isset( $ai['model'] ) ? (string) $ai['model'] : '',
		];
	}

	/**
	 * Update cached file stats
	 *
	 * Recalculates file count and total size from the submission_files table.
	 *
	 * @since 1.0.0
	 *
	 * @return bool|WP_Error True on success, WP_Error on failure.
	 */
	public function update_file_stats() {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submission_files';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$stats = $wpdb->get_row(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				"SELECT COUNT(*) AS file_count, COALESCE(SUM(file_size), 0) AS total_file_size FROM {$table} WHERE submission_id = %d",
				$this->id
			)
		);

		if ( $stats ) {
			$this->file_count      = (int) $stats->file_count;
			$this->total_file_size = (int) $stats->total_file_size;

			return $this->save();
		}

		return true;
	}

	/**
	 * Delete submission and associated files
	 *
	 * Each file is deleted through its model, which removes it from disk and
	 * tells add-ons.
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Also deletes the files from disk. The $context parameter.
	 *
	 * @param string $context 'delete', 'erasure' (the privacy eraser) or 'assignment' (the assignment is being deleted).
	 * @return bool|WP_Error True on success, WP_Error on failure.
	 */
	public function delete( $context = 'delete' ) {
		// Capture data for hooks.
		$submission_id = $this->id;
		$assignment_id = $this->assignment_id;
		$user_id       = $this->user_id;

		foreach ( $this->get_files( true ) as $file ) {
			$result = $file->delete();

			if ( is_wp_error( $result ) ) {
				return $result;
			}
		}

		$result = parent::delete();

		// Fire action hook for addons.
		if ( true === $result ) {
			$assignment = 'assignment' !== $context && self::STATUS_DRAFT !== $this->status ? PressPrimer_Assignment_Assignment::get( $assignment_id ) : null;

			if ( $assignment ) {
				$assignment->update_submission_count();
				$assignment->update_graded_count();
			}

			/**
			 * Fires after a submission is deleted.
			 *
			 * @since 1.0.0
			 * @since 3.0.0 The $context parameter.
			 *
			 * @param int    $submission_id The submission ID.
			 * @param int    $assignment_id The assignment ID.
			 * @param int    $user_id       The user ID.
			 * @param string $context       'delete', 'erasure' (the privacy eraser) or 'assignment' (the assignment is being deleted).
			 *                              Always remove everything kept for the submission when it's 'erasure'.
			 */
			do_action( 'pressprimer_assignment_submission_deleted', $submission_id, $assignment_id, $user_id, $context );
		}

		return $result;
	}
}
