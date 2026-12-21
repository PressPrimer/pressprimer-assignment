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
