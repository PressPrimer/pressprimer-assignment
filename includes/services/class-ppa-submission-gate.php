<?php
/**
 * Submission Gate
 *
 * One check for whether a learner may submit an assignment, and one path
 * that finishes a submission, shared by the file and text handlers.
 *
 * Drafts (uploads, autosaves) aren't gated: a draft can't become a
 * submission without passing can_submit().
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
 * Submission gate class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Submission_Gate {

	/**
	 * Get the lock on an assignment for a user
	 *
	 * Logged-out visitors never get a lock; they get the login prompt.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
	 * @param int                               $user_id    User ID.
	 * @return array|null {
	 *     Null when not locked, otherwise plain-text values.
	 *
	 *     @type string $code         Reason for the lock.
	 *     @type string $title        Heading. May be empty.
	 *     @type string $message      What the learner must do.
	 *     @type string $unlock_url   Where to do it. May be empty.
	 *     @type string $unlock_label Link text for unlock_url. May be empty.
	 * }
	 */
	public static function get_lock( $assignment, $user_id ) {
		$user_id = absint( $user_id );

		if ( ! $assignment || 0 === $user_id ) {
			return null;
		}

		/**
		 * Filters whether an assignment is locked for a user.
		 *
		 * Return null for no lock, or an array describing the lock. Applied
		 * when the assignment renders and when a submission is made.
		 *
		 * @since 3.0.0
		 *
		 * @param array|null                        $lock       Null, or [ 'code', 'title', 'message', 'unlock_url', 'unlock_label' ].
		 * @param PressPrimer_Assignment_Assignment $assignment The assignment.
		 * @param int                               $user_id    The user.
		 */
		$lock = apply_filters( 'pressprimer_assignment_submission_lock', null, $assignment, $user_id );

		if ( null === $lock ) {
			return null;
		}

		if ( ! is_array( $lock ) || empty( $lock ) ) {
			_doing_it_wrong(
				'pressprimer_assignment_submission_lock',
				esc_html__( 'Return null for no lock, or an array describing the lock.', 'pressprimer-assignment' ),
				'3.0.0'
			);
			return null;
		}

		$text = [];
		foreach ( [ 'code', 'title', 'message', 'unlock_url', 'unlock_label' ] as $key ) {
			$text[ $key ] = isset( $lock[ $key ] ) && is_scalar( $lock[ $key ] ) ? (string) $lock[ $key ] : '';
		}

		$code    = sanitize_key( $text['code'] );
		$message = sanitize_text_field( $text['message'] );

		return [
			'code'         => '' !== $code ? $code : 'locked',
			'title'        => sanitize_text_field( $text['title'] ),
			'message'      => '' !== $message ? $message : __( 'This assignment is locked.', 'pressprimer-assignment' ),
			'unlock_url'   => esc_url_raw( $text['unlock_url'] ),
			'unlock_label' => sanitize_text_field( $text['unlock_label'] ),
		];
	}

	/**
	 * Check whether a user can submit an assignment right now
	 *
	 * In order: the assignment accepts submissions, the lock, the late
	 * policy, the resubmission rules, then the can_submit filter. The
	 * filter sees late and resubmission refusals and may lift them. It
	 * doesn't see the first two: a lock has its own filter, so the page
	 * and the submit always agree.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
	 * @param int                               $user_id    User ID.
	 * @return true|WP_Error True if allowed, WP_Error otherwise.
	 */
	public static function can_submit( $assignment, $user_id ) {
		$user_id = absint( $user_id );

		if ( 0 === $user_id ) {
			return new WP_Error( 'not_logged_in', __( 'You must be logged in to submit.', 'pressprimer-assignment' ) );
		}

		if ( ! $assignment || ! $assignment->accepts_submissions() ) {
			return new WP_Error( 'invalid_assignment', __( 'This assignment is not accepting submissions.', 'pressprimer-assignment' ) );
		}

		$lock = self::get_lock( $assignment, $user_id );

		if ( null !== $lock ) {
			return new WP_Error( $lock['code'], $lock['message'], [ 'lock' => $lock ] );
		}

		// The late policy applies equally to first submissions and
		// resubmissions. A refusal leaves the learner's draft untouched.
		$allowed = self::check_late_refusal( $user_id, $assignment );

		if ( ! is_wp_error( $allowed ) ) {
			$allowed = self::check_resubmission_allowed( $user_id, $assignment );
		}

		/**
		 * Filters whether a user can submit to an assignment.
		 *
		 * @since 1.0.0
		 * @since 3.0.0 Returning false refuses the submission. It was ignored before.
		 *
		 * @param true|WP_Error                     $can_submit True if allowed, WP_Error with the reason if not.
		 * @param int                               $user_id    User ID.
		 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
		 */
		$allowed = apply_filters( 'pressprimer_assignment_can_submit', $allowed, $user_id, $assignment );

		if ( is_wp_error( $allowed ) ) {
			return $allowed;
		}

		if ( false === $allowed ) {
			return new WP_Error( 'pressprimer_assignment_cannot_submit', __( 'You can\'t submit this assignment right now.', 'pressprimer-assignment' ) );
		}

		return true;
	}

	/**
	 * Turn a draft into a submission
	 *
	 * The caller has already run can_submit() and set the learner's content
	 * on the draft; this saves it with the rest.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Draft submission with its content set.
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
	 * @param array                             $context {
	 *     Optional. Where the submission came from.
	 *
	 *     @type string|false $page_url URL of the page the learner submitted from.
	 * }
	 * @return true|WP_Error True on success, WP_Error when the save failed.
	 */
	public static function finalize_submission( $submission, $assignment, $context = [] ) {
		if ( ! empty( $context['page_url'] ) ) {
			$submission->set_meta( 'assignment_page_url', esc_url_raw( $context['page_url'] ) );
		}

		$submission->status       = PressPrimer_Assignment_Submission::STATUS_SUBMITTED;
		$submission->submitted_at = current_time( 'mysql', true );

		$result = $submission->save();

		if ( is_wp_error( $result ) ) {
			return new WP_Error( 'save_failed', __( 'Failed to save submission. Please try again.', 'pressprimer-assignment' ) );
		}

		// Update assignment submission count.
		$assignment->update_submission_count();

		/**
		 * Fires after a submission is finalized.
		 *
		 * @since 1.0.0
		 *
		 * @param PressPrimer_Assignment_Submission $submission The submission instance.
		 * @param PressPrimer_Assignment_Assignment $assignment The assignment instance.
		 */
		do_action( 'pressprimer_assignment_submission_submitted', $submission, $assignment );

		/**
		 * Fires after a submission is received and finalized.
		 *
		 * Used by addons (e.g. School) to trigger background processing
		 * such as AI grading suggestions. Distinct from
		 * pressprimer_assignment_submission_submitted which fires at the
		 * same point but is intended for the core submission flow.
		 *
		 * @since 2.0.0
		 *
		 * @param PressPrimer_Assignment_Submission $submission The submission instance.
		 * @param PressPrimer_Assignment_Assignment $assignment The assignment instance.
		 */
		do_action( 'pressprimer_assignment_submission_received', $submission, $assignment );

		/**
		 * Fire audit log event for submission received.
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
			'submission.received',
			'submission',
			$submission->id,
			[
				'assignment_id'     => $submission->assignment_id,
				'user_id'           => $submission->user_id,
				'submission_number' => $submission->submission_number,
			]
		);

		return true;
	}

	/**
	 * Check whether the late policy refuses a submission right now
	 *
	 * Lateness is measured against the student's effective due date
	 * (assignment default superseded by addon dates via the
	 * pressprimer_assignment_due_date_for_user filter — the same single
	 * path the grading service uses). With no effective due date the
	 * policy is inert and nothing is ever refused.
	 *
	 * - late_policy 'reject': any late submission is refused, with the
	 *   due date shown.
	 * - late_policy 'penalty' or 'accept' with a cutoff: submissions are
	 *   refused once lateness exceeds the cutoff, with the cutoff moment
	 *   shown. Without a cutoff, late submissions are always accepted
	 *   (and, under 'penalty', penalized at grading time).
	 *
	 * @since 2.2.0
	 *
	 * @param int                               $user_id    User ID.
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
	 * @return true|WP_Error True if allowed, WP_Error when refused.
	 */
	private static function check_late_refusal( $user_id, $assignment ) {
		if ( ! in_array( $assignment->late_policy, [ 'reject', 'penalty', 'accept' ], true ) ) {
			return true;
		}

		$due_at = $assignment->get_due_date_for_user( $user_id );
		if ( empty( $due_at ) ) {
			return true;
		}

		$due_timestamp = strtotime( $due_at . ' UTC' );
		if ( false === $due_timestamp ) {
			return true;
		}

		$late_seconds = time() - $due_timestamp;
		if ( $late_seconds <= 0 ) {
			return true;
		}

		$datetime_format = get_option( 'date_format' ) . ' ' . get_option( 'time_format' );

		if ( 'reject' === $assignment->late_policy ) {
			return new WP_Error(
				'pressprimer_assignment_past_due',
				sprintf(
					/* translators: %s: the due date and time */
					__( 'This assignment stopped accepting submissions on %s.', 'pressprimer-assignment' ),
					wp_date( $datetime_format, $due_timestamp )
				)
			);
		}

		// Accept and penalty policies: only a configured cutoff refuses
		// submissions.
		$schedule = $assignment->get_late_penalty_schedule();
		if ( null === $schedule || null === $schedule['cutoff_hours'] ) {
			return true;
		}

		$cutoff_timestamp = $due_timestamp + (int) round( $schedule['cutoff_hours'] * HOUR_IN_SECONDS );

		if ( time() > $cutoff_timestamp ) {
			return new WP_Error(
				'pressprimer_assignment_past_cutoff',
				sprintf(
					/* translators: %s: the cutoff date and time */
					__( 'This assignment stopped accepting submissions on %s.', 'pressprimer-assignment' ),
					wp_date( $datetime_format, $cutoff_timestamp )
				)
			);
		}

		return true;
	}

	/**
	 * Check whether the resubmission rules allow a submission
	 *
	 * A first submission is always allowed. After that the assignment must
	 * allow resubmission and the limit must not be reached. The learner's
	 * draft doesn't count: there is always one by the time they submit.
	 *
	 * @since 3.0.0
	 *
	 * @param int                               $user_id    User ID.
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment instance.
	 * @return true|WP_Error True if allowed, WP_Error otherwise.
	 */
	private static function check_resubmission_allowed( $user_id, $assignment ) {
		$latest_number = self::get_latest_submission_number( $user_id, $assignment->id );

		if ( 0 === $latest_number ) {
			return true;
		}

		if ( ! $assignment->allow_resubmission ) {
			return new WP_Error(
				'pressprimer_assignment_resubmission_disabled',
				__( 'Resubmission is not allowed for this assignment.', 'pressprimer-assignment' )
			);
		}

		// Check resubmission count against the limit (0 = unlimited).
		// Uses submission_number to match the renderer's can_user_resubmit() logic.
		if ( (int) $assignment->max_resubmissions > 0 && $latest_number >= (int) $assignment->max_resubmissions + 1 ) {
			return new WP_Error(
				'pressprimer_assignment_max_resubmissions',
				__( 'You have reached the maximum number of submissions for this assignment.', 'pressprimer-assignment' )
			);
		}

		return true;
	}

	/**
	 * Get the number of the user's latest non-draft submission
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id       User ID.
	 * @param int $assignment_id Assignment ID.
	 * @return int Submission number, or 0 when nothing was submitted.
	 */
	private static function get_latest_submission_number( $user_id, $assignment_id ) {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT MAX(submission_number) FROM {$table} WHERE user_id = %d AND assignment_id = %d AND status != %s", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
				absint( $user_id ),
				absint( $assignment_id ),
				PressPrimer_Assignment_Submission::STATUS_DRAFT
			)
		);
	}
}
