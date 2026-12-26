<?php
/**
 * Public helper functions
 *
 * Stable functions for add-ons and site code. Each one is guarded with
 * function_exists() so an add-on can feature-detect it, and each takes the
 * user to check as an argument, defaulting to the current user.
 *
 * @package PressPrimer_Assignment
 * @since 3.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! function_exists( 'pressprimer_assignment_can_access_submission' ) ) {
	/**
	 * Check whether a user may see and grade a submission.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission or ID.
	 * @param int                                          $user_id    User ID. Default the current user.
	 * @return bool True when the user may access the submission.
	 */
	function pressprimer_assignment_can_access_submission( $submission, $user_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::can_access_submission( $submission, $user_id ? absint( $user_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_can_edit_assignment' ) ) {
	/**
	 * Check whether a user may edit an assignment.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|object|int $assignment Assignment or ID.
	 * @param int                                          $user_id    User ID. Default the current user.
	 * @return bool True when the user may edit the assignment.
	 */
	function pressprimer_assignment_can_edit_assignment( $assignment, $user_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::can_edit_assignment( $assignment, $user_id ? absint( $user_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_can_view_assignment' ) ) {
	/**
	 * Check whether a user may view an assignment and grade its submissions.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|object|int $assignment Assignment or ID.
	 * @param int                                          $user_id    User ID. Default the current user.
	 * @return bool True when the user may view the assignment.
	 */
	function pressprimer_assignment_can_view_assignment( $assignment, $user_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::can_view_assignment( $assignment, $user_id ? absint( $user_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_shared_assignment_ids' ) ) {
	/**
	 * Get the assignments shared with a teacher beyond their own.
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID. Default the current user.
	 * @return int[] Shared assignment IDs.
	 */
	function pressprimer_assignment_get_shared_assignment_ids( $user_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::get_shared_assignment_ids( $user_id ? absint( $user_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_submission_scope_sql' ) ) {
	/**
	 * Build the SQL condition that limits submissions to what a user may see.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $user_id          User ID. Default the current user.
	 * @param string $submission_alias Alias of the submissions table. Default 's'.
	 * @param string $assignment_alias Alias of the joined assignments table, or '' when it isn't joined. Default 'a'.
	 * @return array {
	 *     @type string $sql  Condition with placeholders, for $wpdb->prepare().
	 *     @type array  $args Values for the placeholders.
	 * }
	 */
	function pressprimer_assignment_submission_scope_sql( $user_id = 0, $submission_alias = 's', $assignment_alias = 'a' ) {
		return PressPrimer_Assignment_Access_Service::submission_scope_sql( $user_id ? absint( $user_id ) : get_current_user_id(), $submission_alias, $assignment_alias );
	}
}

if ( ! function_exists( 'pressprimer_assignment_is_identity_hidden' ) ) {
	/**
	 * Check whether a student's identity is hidden from a viewer.
	 *
	 * Ask this before showing a student's name, email or avatar on a teacher
	 * surface. It's never true for the student themselves.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission, list row or ID.
	 * @param int                                          $viewer_id  Viewer's user ID. Default the current user.
	 * @return bool True when the identity must be hidden.
	 */
	function pressprimer_assignment_is_identity_hidden( $submission, $viewer_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::is_identity_hidden( $submission, $viewer_id ? absint( $viewer_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_student_label' ) ) {
	/**
	 * Get what to call a submission's student for a viewer.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission|object|int $submission Submission, list row or ID.
	 * @param int                                          $viewer_id  Viewer's user ID. Default the current user.
	 * @return string The student's display name, or the anonymous label when hidden.
	 */
	function pressprimer_assignment_get_student_label( $submission, $viewer_id = 0 ) {
		return PressPrimer_Assignment_Access_Service::get_student_label( $submission, $viewer_id ? absint( $viewer_id ) : get_current_user_id() );
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_submission_lock' ) ) {
	/**
	 * Get the lock on an assignment for a user.
	 *
	 * @since 3.0.0
	 *
	 * @param int $assignment_id Assignment ID.
	 * @param int $user_id       User ID. Default the current user.
	 * @return array|null Null when not locked, otherwise code, title, message, unlock_url and unlock_label.
	 */
	function pressprimer_assignment_get_submission_lock( $assignment_id, $user_id = 0 ) {
		$assignment = PressPrimer_Assignment_Assignment::get( absint( $assignment_id ) );

		return $assignment ? PressPrimer_Assignment_Submission_Gate::get_lock( $assignment, $user_id ? absint( $user_id ) : get_current_user_id() ) : null;
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_dashboard_url' ) ) {
	/**
	 * Get the address of the site's dashboard page.
	 *
	 * An empty string means no published dashboard page is set, so check for
	 * that before linking to it or relying on it.
	 *
	 * @since 3.0.0
	 *
	 * @param string $route Optional route in the dashboard, such as 'my-submissions/42'.
	 * @return string URL, or ''.
	 */
	function pressprimer_assignment_get_dashboard_url( $route = '' ) {
		$page = PressPrimer_Assignment_Shell::get_page();
		$url  = $page ? get_permalink( $page ) : '';

		if ( ! $url ) {
			return '';
		}

		$route = ltrim( (string) $route, '#/' );

		if ( '' !== $route ) {
			$url .= '#/' . $route;
		}

		/**
		 * Filters the address of the site's dashboard page.
		 *
		 * Doesn't run when no page is set.
		 *
		 * @since 3.0.0
		 *
		 * @param string $url   URL, including the route.
		 * @param string $route Route, without '#/'. Empty for the dashboard itself.
		 */
		return apply_filters( 'pressprimer_assignment_dashboard_url', $url, $route );
	}
}

if ( ! function_exists( 'pressprimer_assignment_enqueue_portable_editor' ) ) {
	/**
	 * Let a page outside wp-admin open the assignment editor.
	 *
	 * Call it on wp_enqueue_scripts, only where someone who can edit
	 * assignments may open one. Then, in the page's own script (with
	 * ppa-editors-loader as a dependency):
	 *
	 *     PPA.editors.load().then( ( editors ) => editors.mount( element, { type: 'assignment', id } ) );
	 *
	 * @since 3.0.0
	 */
	function pressprimer_assignment_enqueue_portable_editor() {
		PressPrimer_Assignment_Portable_Bundles::enqueue_editor();
	}
}

if ( ! function_exists( 'pressprimer_assignment_enqueue_portable_grading' ) ) {
	/**
	 * Let a page outside wp-admin open the grading screens.
	 *
	 * Call it on wp_enqueue_scripts, only for users who can grade. Then, in the
	 * page's own script (with ppa-grading-loader as a dependency):
	 *
	 *     PPA.grading.load().then( ( grading ) => grading.mount( element, { view: 'grade', submissionId, nav } ) );
	 *
	 * @since 3.0.0
	 */
	function pressprimer_assignment_enqueue_portable_grading() {
		PressPrimer_Assignment_Portable_Bundles::enqueue_grading();
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_grade_url' ) ) {
	/**
	 * Get the address where someone grades a submission.
	 *
	 * Doesn't check whether they may.
	 *
	 * @since 3.0.0
	 *
	 * @param int   $submission_id Submission ID.
	 * @param array $args {
	 *     Optional.
	 *
	 *     @type int $user_id Who will follow the link. Default the current user. 0 for someone without an account, such as an extra email recipient.
	 * }
	 * @return string URL, not escaped.
	 */
	function pressprimer_assignment_get_grade_url( $submission_id, $args = [] ) {
		$submission_id = absint( $submission_id );
		$args          = wp_parse_args( $args, [ 'user_id' => get_current_user_id() ] );
		$url           = admin_url( 'admin.php?page=pressprimer-assignment-grading&action=grade&submission=' . $submission_id );

		/**
		 * Filters the address where someone grades a submission.
		 *
		 * @since 3.0.0
		 *
		 * @param string $url           URL.
		 * @param int    $submission_id Submission ID.
		 * @param array  $args          'user_id': who will follow the link. In an email that isn't the current user.
		 */
		return (string) apply_filters( 'pressprimer_assignment_grade_url', $url, $submission_id, $args );
	}
}

if ( ! function_exists( 'pressprimer_assignment_grade_submission' ) ) {
	/**
	 * Grade a submission, and return it to the student if asked.
	 *
	 * Works without a logged-in user, such as in a background job: say who
	 * grades in $args. Doesn't check whether they may.
	 *
	 * @since 3.0.0
	 *
	 * @param int   $submission_id Submission ID.
	 * @param array $grade {
	 *     The grade.
	 *
	 *     @type float  $score    Score, on an assignment graded with points.
	 *     @type string $verdict  Key of the result, on a qualitative assignment.
	 *     @type string $feedback Feedback HTML. Leave it out to keep the stored feedback.
	 * }
	 * @param array $args {
	 *     Optional.
	 *
	 *     @type string   $graded_by       'teacher' (default) or 'ai'.
	 *     @type int      $grader_id       The teacher. Default the current user. Leave it out for 'ai'.
	 *     @type string[] $expected_status Grade it only while it still has one of these statuses, such as 'submitted'. Otherwise the error is ppa_status_changed.
	 *     @type array    $ai              For 'ai': 'provider', 'model' and 'suggestion_id'.
	 *     @type array    $extras          Data for pressprimer_assignment_grading_extras, saved with the grade or not at all.
	 *     @type bool     $return          Whether to return it to the student too, which emails them.
	 * }
	 * @return array|WP_Error 'submission_id', 'status', 'passed' and 'graded_by'. When returning fails, the error, and the grade stays.
	 */
	function pressprimer_assignment_grade_submission( $submission_id, array $grade, array $args = [] ) {
		$service = new PressPrimer_Assignment_Grading_Service();
		$options = array_intersect_key( $args, array_flip( [ 'graded_by', 'grader_id', 'expected_status', 'ai', 'extras' ] ) );
		$result  = $service->grade(
			$submission_id,
			isset( $grade['score'] ) ? $grade['score'] : null,
			isset( $grade['feedback'] ) ? $grade['feedback'] : null,
			0,
			$options + [
				'verdict' => isset( $grade['verdict'] ) ? $grade['verdict'] : null,
				'source'  => 'wrapper',
			]
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$status = PressPrimer_Assignment_Submission::STATUS_GRADED;

		if ( ! empty( $args['return'] ) ) {
			$returned = $service->return_submission( $submission_id );

			if ( is_wp_error( $returned ) ) {
				return $returned;
			}

			$status = PressPrimer_Assignment_Submission::STATUS_RETURNED;
		}

		return [
			'submission_id' => $result['submission_id'],
			'status'        => $status,
			'passed'        => $result['passed'],
			'graded_by'     => $result['graded_by'],
		];
	}
}

if ( ! function_exists( 'pressprimer_assignment_is_regrading' ) ) {
	/**
	 * Check whether a returned grade is being changed.
	 *
	 * True while pressprimer_assignment_submission_regraded and, on a change
	 * from not passing to passing, pressprimer_assignment_submission_passed
	 * fire. A listener on both can then skip the second.
	 *
	 * @since 3.0.0
	 *
	 * @return bool True while those actions fire.
	 */
	function pressprimer_assignment_is_regrading() {
		return PressPrimer_Assignment_Grading_Service::is_regrading();
	}
}

if ( ! function_exists( 'pressprimer_assignment_get_grading_scale' ) ) {
	/**
	 * Get the results a qualitative assignment is graded with.
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment|int $assignment Assignment or its ID.
	 * @return array[] Results in display order: 'key', 'label', 'description' and 'passing' (bool). Empty when it's graded with points or doesn't exist.
	 */
	function pressprimer_assignment_get_grading_scale( $assignment ) {
		if ( ! $assignment instanceof PressPrimer_Assignment_Assignment ) {
			$assignment = PressPrimer_Assignment_Assignment::get( absint( $assignment ) );
		}

		return $assignment ? $assignment->get_grading_scale() : [];
	}
}
