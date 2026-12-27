<?php
/**
 * Grading data service
 *
 * Builds the data the grading and submission detail screens start with.
 * wp-admin prints it on the page; GET /ppa/v1/grading-data serves the same
 * data to the screens on the front-end dashboard.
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
 * Grading data service class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Grading_Data_Service {

	/**
	 * Where the screens run.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const SURFACES = [ 'admin', 'dashboard' ];

	/**
	 * The screens there is data for.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const VIEWS = [ 'grade', 'detail' ];

	/**
	 * Get the grading screen's data
	 *
	 * Marks a submitted submission as being graded, so nothing can finish it
	 * between the teacher opening it and their first change.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $submission_id Submission ID.
	 * @param int    $user_id       Whose permissions apply.
	 * @param string $surface       'admin' or 'dashboard'.
	 * @param array  $queue_args    The filters and order of the queue it was opened from, as for the queue service's get_queue(). Null for the assignment's own queue.
	 * @return array|WP_Error Screen data, or a 404 or 403 error.
	 */
	public static function grading( int $submission_id, int $user_id, string $surface = 'dashboard', $queue_args = null ) {
		$submission = self::get_accessible_submission( $submission_id, $user_id );

		if ( is_wp_error( $submission ) ) {
			return $submission;
		}

		self::start_grading( $submission, $user_id );

		return self::build( $submission, $user_id, $surface, 'grade', $queue_args ?? [ 'assignment_id' => $submission->assignment_id ] );
	}

	/**
	 * Get the submission detail screen's data
	 *
	 * @since 3.0.0
	 *
	 * @param int    $submission_id Submission ID.
	 * @param int    $user_id       Whose permissions apply.
	 * @param string $surface       'admin' or 'dashboard'.
	 * @return array|WP_Error Screen data, or a 404 or 403 error.
	 */
	public static function detail( int $submission_id, int $user_id, string $surface = 'dashboard' ) {
		$submission = self::get_accessible_submission( $submission_id, $user_id );

		return is_wp_error( $submission ) ? $submission : self::build( $submission, $user_id, $surface, 'detail' );
	}

	/**
	 * Mark a submitted submission as being graded
	 *
	 * Only if it's still submitted, so a status that changed meanwhile is
	 * never overwritten. The caller checks access.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param int                               $user_id    The grader.
	 */
	public static function start_grading( $submission, int $user_id ) {
		if ( ! $submission->update_status_if( PressPrimer_Assignment_Submission::STATUS_GRADING, [ PressPrimer_Assignment_Submission::STATUS_SUBMITTED ] ) ) {
			return;
		}

		/**
		 * Fires when grading is started on a submission.
		 *
		 * @since 2.0.0
		 *
		 * @param int $id        Submission ID.
		 * @param int $grader_id The user ID of the grader.
		 */
		do_action( 'pressprimer_assignment_submission_grading_started', (int) $submission->id, $user_id );

		/** This action is documented in includes/services/class-ppa-grading-service.php */
		do_action(
			'pressprimer_assignment_log_event',
			'grading.started',
			'submission',
			(int) $submission->id,
			[
				'grader_id' => $user_id,
			]
		);
	}

	/**
	 * Refuse a wp-admin page for a submission the user may not open
	 *
	 * Runs on current_screen, before add-ons attach data for the submission
	 * in the URL. They do that whatever the page's action is, so the action
	 * doesn't matter here either.
	 *
	 * @since 3.0.0
	 *
	 * @param string $page_slug The page to guard.
	 */
	public static function guard_admin_page( string $page_slug ) {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only routing parameters.
		$page = isset( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '';
		$id   = isset( $_GET['submission'] ) ? absint( wp_unslash( $_GET['submission'] ) ) : 0;
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		if ( $page_slug !== $page || ! $id ) {
			return;
		}

		$submission = self::get_accessible_submission( $id, get_current_user_id() );

		// A missing submission has no data to protect; the page says so itself.
		if ( is_wp_error( $submission ) && 'pressprimer_assignment_forbidden' === $submission->get_error_code() ) {
			wp_die( esc_html( $submission->get_error_message() ), '', [ 'response' => 403 ] );
		}
	}

	/**
	 * Attach a screen's data to its script, keeping every value's type
	 *
	 * Unlike wp_localize_script(), which turns false into "". File names and
	 * notes come from students, so characters that could end the script tag
	 * are escaped.
	 *
	 * @since 3.0.0
	 *
	 * @param string $handle      Script handle.
	 * @param string $object_name Name of the object on window.
	 * @param array  $data        Screen data.
	 */
	public static function print_data( string $handle, string $object_name, array $data ) {
		wp_add_inline_script(
			$handle,
			'window.' . $object_name . ' = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';',
			'before'
		);
	}

	/**
	 * Get a submission the user may open
	 *
	 * @since 3.0.0
	 *
	 * @param int $submission_id Submission ID.
	 * @param int $user_id       User ID.
	 * @return PressPrimer_Assignment_Submission|WP_Error Submission, or a 404 or 403 error.
	 */
	private static function get_accessible_submission( int $submission_id, int $user_id ) {
		$submission = $submission_id > 0 ? PressPrimer_Assignment_Submission::get( $submission_id ) : null;

		if ( ! $submission ) {
			return new WP_Error(
				'pressprimer_assignment_not_found',
				__( 'Submission not found.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		if ( ! PressPrimer_Assignment_Access_Service::can_access_submission( $submission, $user_id ) ) {
			return new WP_Error(
				'pressprimer_assignment_forbidden',
				__( 'You can’t view this submission.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		return $submission;
	}

	/**
	 * Build a screen's data
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission the user may open.
	 * @param int                               $user_id    User ID.
	 * @param string                            $surface    'admin' or 'dashboard'.
	 * @param string                            $view       'grade' or 'detail'.
	 * @param array                             $queue_args The queue's filters, for the grading view.
	 * @return array Screen data.
	 */
	private static function build( $submission, int $user_id, string $surface, string $view, array $queue_args = [] ) {
		$surface = in_array( $surface, self::SURFACES, true ) ? $surface : 'dashboard';
		$request = new WP_REST_Request( 'GET', '/ppa/v1/submissions/' . (int) $submission->id );
		$request->set_url_params( [ 'id' => (int) $submission->id ] );

		$data = self::get_submission_data( $submission, $user_id, $request );
		$user = get_userdata( $submission->user_id );

		$data['student'] = [
			'user_id'         => (int) $submission->user_id,
			'name'            => $data['submission']['student_name'],
			'email'           => $data['submission']['student_email'],
			'avatar_url'      => $user ? (string) get_avatar_url( $user->ID ) : '',
			'identity_hidden' => false,
		];

		$data['submissionId']      = (int) $submission->id;
		$data['canEditAssignment'] = PressPrimer_Assignment_Access_Service::can_edit_assignment( (int) $submission->assignment_id, $user_id );
		$data['canDelete']         = PressPrimer_Assignment_Access_Service::can_delete_submission( $submission, $user_id );
		$data['site']              = PressPrimer_Assignment_Editor_Data_Service::get_site_access( $user_id );
		$data['touchpoints']       = [];

		// For Prev and Next. The queue service works for the current user.
		if ( 'grade' === $view ) {
			// Whether "Change grade" emails the student.
			$data['regradeEmails'] = PressPrimer_Assignment_Email_Service::is_regrade_notified( (int) $submission->id );

			$data['queue'] = get_current_user_id() === $user_id
				? PressPrimer_Assignment_Grading_Queue_Service::get_adjacent( $submission, $queue_args )
				: null;
		}

		// What the wp-admin pages and 2.x add-ons read.
		if ( 'admin' === $surface ) {
			$data['adminUrl'] = admin_url();
			$data['gradeUrl'] = pressprimer_assignment_get_grade_url( $submission->id, [ 'user_id' => $user_id ] );
			$data['buildUrl'] = PRESSPRIMER_ASSIGNMENT_PLUGIN_URL . 'build/';
			$data['nonce']    = wp_create_nonce( 'wp_rest' );
			$data['addons']   = $data['site']['addons'];

			// Prompts for add-ons this site doesn't have. Administrators only.
			if ( 'grade' === $view && get_current_user_id() === $user_id ) {
				$data['touchpoints'] = PressPrimer_Assignment_Touchpoints::get_eligible_for_surface( 'grading' );
			}
		}

		/**
		 * Filters the data the grading or submission detail screen starts with.
		 *
		 * Runs after the free plugin has checked that the user may open the
		 * submission. Add data under a key of your own. On the dashboard this
		 * runs in a REST request, so register it outside is_admin(). The free
		 * plugin hides the student's identity after this filter; ask
		 * pressprimer_assignment_is_identity_hidden() before adding any
		 * identity of your own.
		 *
		 * @since 3.0.0
		 *
		 * @param array                             $data       Screen data.
		 * @param PressPrimer_Assignment_Submission $submission Submission.
		 * @param string                            $surface    'admin' or 'dashboard'.
		 * @param string                            $view       'grade' or 'detail'.
		 */
		$data = (array) apply_filters( 'pressprimer_assignment_grading_data', $data, $submission, $surface, $view );

		// The dashboard never shows these, whatever a filter added.
		if ( 'dashboard' === $surface ) {
			$data['touchpoints'] = [];
		}

		// Again, so this filter can't undo it either.
		$data = self::hide_identity( $data, $submission, $user_id );

		$data['title'] = self::get_title( $submission, $user_id );

		return $data;
	}

	/**
	 * Get the browser tab title for a submission
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param int                               $user_id    The person who will see it.
	 * @return string Title, as plain text.
	 */
	public static function get_title( $submission, int $user_id ) {
		$student    = PressPrimer_Assignment_Access_Service::get_student_label( $submission, $user_id );
		$assignment = $submission->get_assignment();

		if ( ! $assignment ) {
			return $student;
		}

		/* translators: 1: student name or submission number, 2: assignment title */
		return sprintf( __( '%1$s – %2$s', 'pressprimer-assignment' ), $student, $assignment->title );
	}

	/**
	 * Put a submission's title in front of a wp-admin page title
	 *
	 * @since 3.0.0
	 *
	 * @param string $admin_title   Page title.
	 * @param int    $submission_id Submission ID.
	 * @return string Page title, unchanged when the user may not open the submission.
	 */
	public static function get_admin_title( $admin_title, int $submission_id ) {
		$submission = self::get_accessible_submission( $submission_id, get_current_user_id() );

		return is_wp_error( $submission )
			? $admin_title
			: self::get_title( $submission, get_current_user_id() ) . ' ‹ ' . $admin_title;
	}

	/**
	 * Get a submission with its assignment, files and neighbours
	 *
	 * The body of GET /ppa/v1/submissions/{id}. The caller checks access.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param int                               $user_id    The person who will see it.
	 * @param WP_REST_Request                   $request    Request, for the filter.
	 * @return array Submission data, with a hidden student's identity removed.
	 */
	public static function get_submission_data( $submission, int $user_id, $request ) {
		$assignment = $submission->get_assignment();
		$files      = $submission->get_files();
		$user       = get_userdata( $submission->user_id );

		$date_format = get_option( 'date_format' ) . ' ' . get_option( 'time_format' );

		// Get sibling submission IDs for navigation.
		$siblings = self::get_siblings( $submission, $user_id );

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
				'download_url'         => rest_url( 'ppa/v1/files/' . (int) $file->id . '/content' ),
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
				'regraded_at'                             => $submission->get_meta( 'regraded_at' ),
				'formatted_date'                          => $submission->submitted_at
					? wp_date( $date_format, strtotime( $submission->submitted_at . ' UTC' ) )
					: '',
				'formatted_graded_at'                     => $submission->graded_at
					? wp_date( $date_format, strtotime( $submission->graded_at . ' UTC' ) )
					: '',
				'formatted_returned_at'                   => $submission->returned_at
					? wp_date( $date_format, strtotime( $submission->returned_at . ' UTC' ) )
					: '',
				'formatted_regraded_at'                   => $submission->get_meta( 'regraded_at' )
					? wp_date( $date_format, strtotime( $submission->get_meta( 'regraded_at' ) . ' UTC' ) )
					: '',
				'submission_number'                       => (int) $submission->submission_number,
				'score'                                   => null !== $submission->score ? (float) $submission->score : null,
				'max_points_at_grading'                   => null !== $submission->max_points_at_grading ? (float) $submission->max_points_at_grading : null,
				'feedback'                                => $submission->feedback,
				'passed'                                  => null !== $submission->passed ? (bool) $submission->passed : null,
				'verdict_key'                             => $submission->verdict_key,
				'verdict_label'                           => $submission->verdict_label,
				'grade_display'                           => PressPrimer_Assignment_Content_Utils::format_grade( $submission, $assignment ),
				'student_name'                            => $user ? $user->display_name : __( 'Unknown', 'pressprimer-assignment' ),
				'student_email'                           => $user ? $user->user_email : '',
				'student_notes'                           => $submission->student_notes,
				'text_content'                            => $submission->text_content,
				'word_count'                              => $submission->word_count ? (int) $submission->word_count : null,
				'file_count'                              => (int) $submission->file_count,
				'grader_id'                               => $submission->grader_id ? (int) $submission->grader_id : null,
				'graded_by'                               => $submission->get_graded_by(),
				'grader_name'                             => $submission->get_grader_name(),
				'ai_grading'                              => $submission->get_ai_grading(),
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
				'grading_type'          => $assignment->grading_type,
				'grading_scale'         => $assignment->get_grading_scale(),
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
		 * @since 3.0.0 Also runs for the grading data, on wp-admin pages too. The
		 *              request then only names the submission.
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

		return self::hide_identity( $response_data, $submission, $user_id );
	}

	/**
	 * Remove a hidden student's identity from submission data
	 *
	 * Always the last step, so no filter can undo it.
	 *
	 * @since 3.0.0
	 *
	 * @param array                             $data       Submission data.
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param int                               $user_id    The person who will see it.
	 * @return array Data.
	 */
	private static function hide_identity( array $data, $submission, int $user_id ) {
		$data['submission']['identity_hidden'] = false;

		if ( ! PressPrimer_Assignment_Access_Service::is_identity_hidden( $submission, $user_id ) ) {
			return $data;
		}

		$label = PressPrimer_Assignment_Access_Service::get_anonymous_label( $submission );

		$data['submission']['student_name']    = $label;
		$data['submission']['student_email']   = '';
		$data['submission']['identity_hidden'] = true;
		$data['submission']['is_anonymous']    = true;

		if ( isset( $data['student'] ) ) {
			$data['student'] = [
				'user_id'         => 0,
				'name'            => $label,
				'email'           => '',
				'avatar_url'      => '',
				'identity_hidden' => true,
			];
		}

		$extensions = wp_list_pluck( $submission->get_files(), 'file_extension', 'id' );

		foreach ( isset( $data['files'] ) ? (array) $data['files'] : [] as $i => $file ) {
			$file_id = isset( $file['id'] ) ? (int) $file['id'] : 0;

			$data['files'][ $i ]['original_filename'] = PressPrimer_Assignment_Access_Service::get_anonymous_file_name(
				$submission->id,
				$file_id,
				isset( $extensions[ $file_id ] ) ? $extensions[ $file_id ] : ''
			);
		}

		return $data;
	}

	/**
	 * Get sibling submission IDs for navigation
	 *
	 * Returns the previous and next submission IDs within the same
	 * assignment that the current user may open.
	 *
	 * @since 1.0.0
	 * @since 3.0.0 Limited to submissions the user may open.
	 *
	 * @param PressPrimer_Assignment_Submission $submission Current submission.
	 * @param int                               $user_id    User ID.
	 * @return array Array with prev and next keys.
	 */
	private static function get_siblings( $submission, $user_id ) {
		global $wpdb;

		$table = $wpdb->prefix . 'ppa_submissions';
		$scope = PressPrimer_Assignment_Access_Service::submission_scope_sql( $user_id, 's', '' );

		// Get previous (submitted before current, excluding drafts).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$prev = $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
			$wpdb->prepare(
				"SELECT s.id FROM {$table} s WHERE s.assignment_id = %d AND s.status != %s AND s.id < %d AND {$scope['sql']} ORDER BY s.id DESC LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, scope built with placeholders.
				array_merge( [ $submission->assignment_id, 'draft', $submission->id ], $scope['args'] )
			)
		);

		// Get next (submitted after current, excluding drafts).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		$next = $wpdb->get_var(
			// phpcs:ignore WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber -- Array param count is dynamic.
			$wpdb->prepare(
				"SELECT s.id FROM {$table} s WHERE s.assignment_id = %d AND s.status != %s AND s.id > %d AND {$scope['sql']} ORDER BY s.id ASC LIMIT 1", // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- Table name from $wpdb->prefix, scope built with placeholders.
				array_merge( [ $submission->assignment_id, 'draft', $submission->id ], $scope['args'] )
			)
		);

		return [
			'prev' => $prev ? (int) $prev : null,
			'next' => $next ? (int) $next : null,
		];
	}
}
