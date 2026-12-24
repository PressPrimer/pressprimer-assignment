<?php
/**
 * Grading service
 *
 * Handles grading calculations, pass/fail determination,
 * and submission returning.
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
 * Grading service class
 *
 * Provides grading workflow methods including score validation,
 * pass/fail determination with filters, and submission status
 * management.
 *
 * @since 1.0.0
 */
class PressPrimer_Assignment_Grading_Service {

	/**
	 * Whether save_extras() opened a transaction that's still open
	 *
	 * @since 3.0.0
	 * @var bool
	 */
	private $in_transaction = false;

	/**
	 * Grade a submission
	 *
	 * Validates the score or result, determines pass/fail, updates the
	 * submission record, and fires appropriate action hooks.
	 *
	 * A qualitative assignment takes a result from its scale
	 * ($args['verdict']) and no score. The other takes a score and no result.
	 *
	 * @since 1.0.0
	 *
	 * @param int         $submission_id      Submission ID.
	 * @param float|null  $score              Score to assign, or null on a qualitative assignment.
	 * @param string|null $feedback           Grader feedback text, or null to keep the stored feedback (3.0).
	 * @param int         $grading_time_delta Active grading seconds to add (0 to skip).
	 * @param array       $args               {
	 *     Optional. Added in 3.0.0.
	 *
	 *     @type string $verdict Key of a result on the assignment's scale. Required on a qualitative assignment.
	 *     @type array  $extras  Data add-ons sent with the grade, by key.
	 *     @type string $source  Where the save comes from: 'rest' (default) or 'wrapper'.
	 * }
	 * @return array|WP_Error Result array on success, WP_Error on failure.
	 */
	public function grade( $submission_id, $score, $feedback, $grading_time_delta = 0, $args = [] ) {
		$submission_id = absint( $submission_id );

		// Validate submission exists.
		$submission = PressPrimer_Assignment_Submission::get( $submission_id );
		if ( ! $submission ) {
			return new WP_Error(
				'pressprimer_assignment_submission_not_found',
				__( 'Submission not found.', 'pressprimer-assignment' )
			);
		}

		// Get the assignment for score range validation.
		$assignment = $submission->get_assignment();
		if ( ! $assignment ) {
			return new WP_Error(
				'pressprimer_assignment_assignment_not_found',
				__( 'Assignment not found for this submission.', 'pressprimer-assignment' )
			);
		}

		// The score, or the result picked from the scale.
		$verdict = $this->validate_grade( $assignment, $score, isset( $args['verdict'] ) ? $args['verdict'] : null );
		if ( is_wp_error( $verdict ) ) {
			return $verdict;
		}
		$score = $verdict ? null : (float) $score;

		// Sanitize feedback. Null keeps the stored feedback.
		$feedback = null === $feedback ? null : wp_kses_post( $feedback );

		/**
		 * Fires before grading a submission.
		 *
		 * @since 1.0.0
		 *
		 * @param int $submission_id The submission ID.
		 */
		do_action( 'pressprimer_assignment_before_grade', $submission_id );

		// Add-on data and the grade are saved together, or not at all.
		$extras_result = $this->save_extras( $submission, $args );

		if ( is_wp_error( $extras_result ) ) {
			return $extras_result;
		}

		// Apply the late penalty (2.2, feature 009). The grader
		// enters the raw score; when the assignment's late policy is
		// 'penalty' and the submission is late, the schedule resolves a
		// deduction and the stored score becomes the penalized final. The
		// breakdown is kept in submission meta so the grading interface
		// and student view can itemize it. Pass/fail uses the final score.
		$late_penalty = null;
		if ( 'penalty' === $assignment->late_policy ) {
			$late_penalty = $this->resolve_late_penalty( $submission, $assignment, $score );
		}

		if ( null !== $late_penalty ) {
			$score = $late_penalty['final_score'];
			$submission->set_meta( 'late_penalty', $late_penalty );
		} elseif ( null !== $submission->get_meta( 'late_penalty' ) ) {
			// Regrade after the policy or schedule stopped applying —
			// clear the stale breakdown so nothing itemizes a penalty
			// that no longer exists.
			$submission->set_meta( 'late_penalty', null );
		}

		// Determine pass/fail. A result says itself whether it passes.
		$passing_score = $verdict ? null : floatval( $assignment->passing_score );
		$passed        = $verdict ? $verdict['passing'] : $score >= $passing_score;

		/**
		 * Filter whether a submission is considered passed.
		 *
		 * @since 1.0.0
		 * @since 3.0.0 $score and $passing_score are null for a qualitative grade. Added $verdict.
		 *
		 * @param bool       $passed        Whether submission passed.
		 * @param int        $submission_id The submission ID.
		 * @param float|null $score         The score.
		 * @param float|null $passing_score The passing threshold.
		 * @param array|null $verdict       The result given on a qualitative assignment ('key', 'label',
		 *                                  'description', 'passing'), or null when graded with points.
		 */
		$passed = (bool) apply_filters( 'pressprimer_assignment_passed', $passed, $submission_id, $score, $passing_score, $verdict );

		// Update submission record.
		$submission->status = PressPrimer_Assignment_Submission::STATUS_GRADED;
		$submission->score  = $score;
		// Snapshot the assignment's max_points at the moment of grading
		// so historical percentages don't shift if an admin later edits
		// the assignment's max. The Statistics queries divide by this
		// column (falling back to a.max_points for pre-1.10 rows).
		$submission->max_points_at_grading = $verdict ? null : (float) $assignment->max_points;
		// The label is a snapshot too: renaming the result later doesn't
		// change grades already given.
		$submission->verdict_key   = $verdict ? $verdict['key'] : null;
		$submission->verdict_label = $verdict ? $verdict['label'] : null;
		if ( null !== $feedback ) {
			$submission->feedback = $feedback;
		}
		$submission->passed    = $passed ? 1 : 0;
		$submission->grader_id = get_current_user_id();
		$submission->graded_at = current_time( 'mysql', true );

		// Accumulate active grading time.
		$grading_time_delta = absint( $grading_time_delta );
		if ( $grading_time_delta > 0 ) {
			$existing_time                    = absint( $submission->grading_time_seconds );
			$submission->grading_time_seconds = $existing_time + $grading_time_delta;
		}

		$save_result = $submission->save();

		// Before the actions below, so that what they do, such as sending
		// email, never happens for a grade that's undone.
		$this->end_transaction( ! is_wp_error( $save_result ) );

		if ( is_wp_error( $save_result ) ) {
			return $save_result;
		}

		// Update assignment graded count.
		$assignment->update_graded_count();

		/**
		 * Fires after grading a submission.
		 *
		 * @since 1.0.0
		 * @since 3.0.0 $score is null for a qualitative grade.
		 *
		 * @param int        $submission_id The submission ID.
		 * @param float|null $score         The score.
		 * @param string     $feedback      The feedback text.
		 */
		do_action( 'pressprimer_assignment_after_grade', $submission_id, $score, (string) $submission->feedback );

		/**
		 * Fires when a submission is graded.
		 *
		 * @since 1.0.0
		 * @since 3.0.0 $score is null for a qualitative grade.
		 *
		 * @param int        $submission_id The submission ID.
		 * @param float|null $score         The score awarded.
		 */
		do_action( 'pressprimer_assignment_submission_graded', $submission_id, $score );

		/**
		 * Fire audit log event for grade saved.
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
		do_action(
			'pressprimer_assignment_log_event',
			'grade.saved',
			'submission',
			$submission_id,
			[
				'grader_id'     => $submission->grader_id,
				'score'         => $score,
				'passed'        => $passed,
				'verdict_key'   => $submission->verdict_key,
				'assignment_id' => $submission->assignment_id,
			]
		);

		// Fire passed or failed action.
		if ( $passed ) {
			/**
			 * Fires when a student passes an assignment.
			 *
			 * @since 1.0.0
			 * @since 3.0.0 $score is null for a qualitative grade.
			 *
			 * @param int        $submission_id The submission ID.
			 * @param float|null $score         The score.
			 */
			do_action( 'pressprimer_assignment_submission_passed', $submission_id, $score );
		} else {
			/**
			 * Fires when a student fails an assignment.
			 *
			 * @since 1.0.0
			 * @since 3.0.0 $score is null for a qualitative grade.
			 *
			 * @param int        $submission_id The submission ID.
			 * @param float|null $score         The score.
			 */
			do_action( 'pressprimer_assignment_submission_failed', $submission_id, $score );
		}

		return [
			'submission_id' => $submission_id,
			'score'         => $score,
			'passed'        => $passed,
			'verdict_key'   => $submission->verdict_key,
			'verdict_label' => $submission->verdict_label,
			'grade_display' => PressPrimer_Assignment_Content_Utils::format_grade( $submission, $assignment ),
			'grader_id'     => $submission->grader_id,
			'graded_at'     => $submission->graded_at,
		];
	}

	/**
	 * Check a grade against how its assignment is graded
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment.
	 * @param mixed                             $score      Score, or null.
	 * @param mixed                             $key        Result key, or null.
	 * @return array|null|WP_Error The result from the scale, null for a valid score, or an error (status 400).
	 */
	private function validate_grade( $assignment, $score, $key ) {
		if ( ! $assignment->is_qualitative() ) {
			if ( null !== $key ) {
				return $this->invalid_grade( 'verdict_not_allowed', __( 'This assignment is graded with points, so it takes a score instead of a result.', 'pressprimer-assignment' ), 'verdict' );
			}

			// Score range (0 to max_points).
			if ( null === $score || (float) $score < 0 || (float) $score > $assignment->max_points ) {
				return $this->invalid_grade(
					'invalid_score',
					sprintf(
						/* translators: %s: maximum points value */
						__( 'Score must be between 0 and %s.', 'pressprimer-assignment' ),
						number_format_i18n( $assignment->max_points, 2 )
					),
					'score'
				);
			}

			return null;
		}

		if ( null !== $score ) {
			return $this->invalid_grade( 'score_not_allowed', __( 'This assignment is graded with a result, so it doesn’t take a score.', 'pressprimer-assignment' ), 'score' );
		}

		$verdict = is_string( $key ) || is_int( $key ) ? $assignment->get_scale_entry( $key ) : null;

		return $verdict ? $verdict : $this->invalid_grade( 'invalid_verdict', __( 'Choose one of this assignment’s results.', 'pressprimer-assignment' ), 'verdict' );
	}

	/**
	 * Build the 400 for a grade that doesn't fit its assignment
	 *
	 * @since 3.0.0
	 *
	 * @param string $code    Error code, without the prefix.
	 * @param string $message Message for the grader.
	 * @param string $field   The field at fault: 'score' or 'verdict'.
	 * @return WP_Error Error.
	 */
	private function invalid_grade( $code, $message, $field ) {
		return new WP_Error(
			'pressprimer_assignment_' . $code,
			$message,
			[
				'status' => 400,
				'field'  => $field,
			]
		);
	}

	/**
	 * Save feedback without a grade
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission         Submission.
	 * @param string|null                       $feedback           Feedback HTML, or null to keep the stored feedback.
	 * @param int                               $grading_time_delta Seconds spent grading since the last save.
	 * @param array                             $args               As for grade().
	 * @return true|WP_Error True, or why it wasn't saved.
	 */
	public function save_feedback( $submission, $feedback, $grading_time_delta = 0, $args = [] ) {
		$extras_result = $this->save_extras( $submission, $args );

		if ( is_wp_error( $extras_result ) ) {
			return $extras_result;
		}

		if ( null !== $feedback ) {
			$submission->feedback = wp_kses_post( $feedback );
		}

		if ( absint( $grading_time_delta ) > 0 ) {
			$submission->grading_time_seconds = absint( $submission->grading_time_seconds ) + absint( $grading_time_delta );
		}

		$result = $submission->save();
		$this->end_transaction( ! is_wp_error( $result ) );

		return is_wp_error( $result ) ? $result : true;
	}

	/**
	 * Let add-ons save the data they sent with a grade
	 *
	 * Opens a transaction and leaves it open for the grade. Without add-on
	 * data nothing happens.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param array                             $args       As for grade().
	 * @return true|WP_Error True, or the first add-on's error. The transaction is closed then.
	 */
	private function save_extras( $submission, $args ) {
		global $wpdb;

		$extras = isset( $args['extras'] ) ? (array) $args['extras'] : [];

		if ( ! $extras ) {
			return true;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$wpdb->query( 'START TRANSACTION' );
		$this->in_transaction = true;

		/**
		 * Filters the result of saving the data add-ons sent with a grade.
		 *
		 * Check and save your data here, under your own key in $extras. It
		 * comes from the browser as it is: sanitize every value. The user may
		 * grade this submission; that's checked already. The grade is saved
		 * next, in the same transaction, and an error undoes both.
		 *
		 * Return $result as it is when it's an error already, or when your key
		 * isn't there. Don't send email or call other sites from here: the
		 * grade isn't saved yet.
		 *
		 * @since 3.0.0
		 *
		 * @param true|WP_Error                     $result     True so far, or another add-on's error.
		 * @param array                             $extras     Data by key.
		 * @param PressPrimer_Assignment_Submission $submission Submission, before the new grade.
		 * @param int                               $user_id    Who is grading.
		 * @param array                             $context    {
		 *     @type string $graded_by 'teacher' or 'ai'.
		 *     @type bool   $regrade   Whether a returned grade is being changed.
		 *     @type string $source    'rest' or 'wrapper'.
		 * }
		 */
		try {
			$result = apply_filters(
				'pressprimer_assignment_grading_extras',
				true,
				$extras,
				$submission,
				get_current_user_id(),
				[
					'graded_by' => 'teacher',
					'regrade'   => false,
					'source'    => isset( $args['source'] ) ? $args['source'] : 'rest',
				]
			);
		} catch ( Throwable $error ) {
			// Don't leave the transaction open for whoever catches this.
			$this->end_transaction( false );
			throw $error;
		}

		if ( false === $result ) {
			$result = new WP_Error( 'pressprimer_assignment_extras_failed', __( 'An add-on couldn’t save its part, so nothing was saved.', 'pressprimer-assignment' ) );
		}

		if ( is_wp_error( $result ) ) {
			$this->end_transaction( false );
			return $result;
		}

		return true;
	}

	/**
	 * Close the transaction, if save_extras() opened one
	 *
	 * @since 3.0.0
	 *
	 * @param bool $keep Whether to keep the changes.
	 */
	private function end_transaction( $keep ) {
		global $wpdb;

		if ( $this->in_transaction ) {
			$this->in_transaction = false;

			if ( $keep ) {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
				$wpdb->query( 'COMMIT' );
			} else {
				// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
				$wpdb->query( 'ROLLBACK' );
			}
		}
	}

	/**
	 * Get a submission's lateness status against the late penalty
	 *
	 * The score-free half of the penalty calculation: lateness in minutes
	 * against the student's effective due date and the penalty percentage
	 * that applies. Used by resolve_late_penalty() and surfaced through
	 * the submission REST response so the grading interface can preview
	 * the deduction before a score is entered.
	 *
	 * @since 2.2.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission The submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @return array|null Array with late_minutes, penalty_percent, basis,
	 *                    and cutoff_hours; null when the submission is not
	 *                    late, no due date applies, or the assignment's
	 *                    policy carries no penalty.
	 */
	public function get_late_status( $submission, $assignment ) {
		if ( empty( $submission->submitted_at ) ) {
			return null;
		}

		// Only the 'penalty' policy deducts points. An 'accept' policy may
		// store a cutoff in the same config; it never penalizes. And there
		// are no points to deduct from a result.
		if ( 'penalty' !== $assignment->late_policy || $assignment->is_qualitative() ) {
			return null;
		}

		$schedule = $assignment->get_late_penalty_schedule();
		if ( null === $schedule || null === $schedule['penalty_percent'] ) {
			return null;
		}

		// Effective due date for this student (addon filters applied).
		$due_at = $assignment->get_due_date_for_user( (int) $submission->user_id );
		if ( empty( $due_at ) ) {
			// No due date for this student — nothing is ever late.
			return null;
		}

		// Both datetimes are stored as UTC MySQL strings.
		$due_timestamp       = strtotime( $due_at . ' UTC' );
		$submitted_timestamp = strtotime( $submission->submitted_at . ' UTC' );

		if ( false === $due_timestamp || false === $submitted_timestamp ) {
			return null;
		}

		$late_seconds = $submitted_timestamp - $due_timestamp;
		if ( $late_seconds <= 0 ) {
			// On time.
			return null;
		}

		// Whole minutes, rounded up: 30 seconds late is late.
		$late_minutes = (int) ceil( $late_seconds / 60 );

		return [
			'late_minutes'    => $late_minutes,
			'penalty_percent' => (float) $schedule['penalty_percent'],
			'basis'           => $schedule['basis'],
			'cutoff_hours'    => $schedule['cutoff_hours'],
		];
	}

	/**
	 * Resolve the late penalty for a submission from the assignment's policy
	 *
	 * Builds on get_late_status(): lateness is measured against the
	 * student's effective due date (one calculation path through the
	 * pressprimer_assignment_due_date_for_user filter, no addon-specific
	 * branches), the policy's percentage is applied, and the filter fires
	 * with the resolved amount. The cutoff is enforced at submission time,
	 * not here — a submission that exists is graded.
	 *
	 * The policy's basis controls what the percentage deducts from:
	 * 'max_points' (default) takes the percent of the assignment's maximum
	 * points — the common LMS convention, where "-10%" costs the same
	 * points regardless of the earned score; 'raw_score' takes the percent
	 * of the student's earned score (proportional). Either way the final
	 * score never drops below zero.
	 *
	 * @since 2.2.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission The submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @param float                             $raw_score  Raw score before penalty.
	 * @return array|null Breakdown array (late_minutes, penalty_percent,
	 *                    basis, raw_score, deduction, final_score) or null
	 *                    when no penalty applies.
	 */
	public function resolve_late_penalty( $submission, $assignment, $raw_score ) {
		$status = $this->get_late_status( $submission, $assignment );

		if ( null === $status ) {
			return null;
		}

		$late_minutes    = $status['late_minutes'];
		$penalty_percent = $status['penalty_percent'];
		$raw_score       = (float) $raw_score;

		// Deduction base per the policy's basis setting.
		$basis        = $status['basis'];
		$basis_amount = 'raw_score' === $basis ? $raw_score : (float) $assignment->max_points;
		$penalty      = round( $basis_amount * $penalty_percent / 100, 2 );

		/**
		 * Filters the late penalty resolved from the assignment's policy.
		 *
		 * @since 2.2.0
		 *
		 * @param float $penalty       Penalty amount in points (deducted from the raw score).
		 * @param int   $submission_id The submission ID.
		 * @param float $raw_score     Raw score before penalty.
		 * @param array $schedule      The decoded policy config (cutoff_hours, penalty_percent, basis).
		 * @param int   $late_minutes  Lateness in minutes past the effective due date.
		 */
		$penalty = apply_filters(
			'pressprimer_assignment_late_penalty_calculated',
			$penalty,
			(int) $submission->id,
			$raw_score,
			$assignment->get_late_penalty_schedule(),
			$late_minutes
		);

		// Clamp: a filtered penalty can neither add points nor push the
		// final score below zero.
		$penalty = max( 0.0, min( (float) $penalty, $raw_score ) );

		return [
			'late_minutes'    => $late_minutes,
			'penalty_percent' => $penalty_percent,
			'basis'           => $basis,
			'raw_score'       => $raw_score,
			'deduction'       => $penalty,
			'final_score'     => round( $raw_score - $penalty, 2 ),
		];
	}

	/**
	 * Return a graded submission to the student
	 *
	 * Updates the submission status to 'returned' and fires
	 * the appropriate action hook.
	 *
	 * @since 1.0.0
	 *
	 * @param int $submission_id Submission ID.
	 * @return bool|WP_Error True on success, WP_Error on failure.
	 */
	public function return_submission( $submission_id ) {
		$submission_id = absint( $submission_id );

		$submission = PressPrimer_Assignment_Submission::get( $submission_id );
		if ( ! $submission ) {
			return new WP_Error(
				'pressprimer_assignment_submission_not_found',
				__( 'Submission not found.', 'pressprimer-assignment' )
			);
		}

		// Its grade is a result, so there must be one. Checked first, because
		// it says what to do.
		$assignment = $submission->get_assignment();
		if ( $assignment && $assignment->is_qualitative() && empty( $submission->verdict_key ) ) {
			return $this->invalid_grade( 'no_verdict', __( 'Choose a result before returning.', 'pressprimer-assignment' ), 'verdict' );
		}

		// Verify submission is in a graded state.
		if ( PressPrimer_Assignment_Submission::STATUS_GRADED !== $submission->status ) {
			return new WP_Error(
				'pressprimer_assignment_not_graded',
				__( 'Submission must be graded before it can be returned.', 'pressprimer-assignment' )
			);
		}

		// Update status to returned.
		$submission->status      = PressPrimer_Assignment_Submission::STATUS_RETURNED;
		$submission->returned_at = current_time( 'mysql', true );

		$result = $submission->save();

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		/**
		 * Fires when a submission is returned to the student.
		 *
		 * @since 1.0.0
		 *
		 * @param int $submission_id The submission ID.
		 */
		do_action( 'pressprimer_assignment_submission_returned', $submission_id );

		/**
		 * Fire audit log event for grade returned.
		 *
		 * @since 2.0.0
		 */
		do_action(
			'pressprimer_assignment_log_event',
			'grade.returned',
			'submission',
			$submission_id,
			[
				'assignment_id' => $submission->assignment_id,
				'user_id'       => $submission->user_id,
			]
		);

		return true;
	}
}
