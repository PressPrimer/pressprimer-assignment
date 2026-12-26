<?php
/**
 * Submission Rows
 *
 * The one pipeline every list of submissions goes through before display:
 * the REST and wp-admin submissions lists, the grading queue and the
 * dashboard's recent submissions.
 *
 * 1. Decide, from the row as loaded, whether the viewer may see the
 *    student's identity (the access service's identity rule).
 * 2. Add free's tags (Late).
 * 3. Run the row filter, passing the row as loaded as a second argument.
 * 4. Run pressprimer_assignment_submission_rows once for the page, so an
 *    add-on can look up a whole page in one query.
 * 5. Mask hidden identities last, so no filter can undo the mask.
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
 * Submission rows class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Submission_Rows {

	/**
	 * Tag tones a row tag may use.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const TONES = [ 'default', 'warning', 'error', 'success' ];

	/**
	 * Identity fields cleared on a hidden row, besides the name.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const IDENTITY_FIELDS = [ 'student_email', 'user_email', 'avatar_url', 'student_avatar', 'student_avatar_url' ];

	/**
	 * Prepare a page of submission rows for a viewer.
	 *
	 * @since 3.0.0
	 *
	 * @param object[] $rows      Row objects with at least id, assignment_id, user_id and status.
	 * @param string   $context   'list', 'queue' or 'statistics'. The queue's rows go through
	 *                            pressprimer_assignment_grading_queue_row, the others through
	 *                            pressprimer_assignment_submissions_list_row.
	 * @param int      $viewer_id The user the page is for.
	 * @return object[] Prepared rows, each with tags and identity_hidden.
	 */
	public static function prepare( array $rows, $context, $viewer_id ) {
		$viewer_id   = absint( $viewer_id );
		$assignments = self::load_assignments( $rows );
		$hidden      = [];

		foreach ( $rows as $i => $row ) {
			if ( ! is_object( $row ) ) {
				continue;
			}

			$original = clone $row;

			$hidden[ (int) $row->id ] = PressPrimer_Assignment_Access_Service::is_identity_hidden( $original, $viewer_id );

			$assignment           = isset( $assignments[ (int) $row->assignment_id ] ) ? $assignments[ (int) $row->assignment_id ] : null;
			$row->tags            = self::get_default_tags( $original, $assignment );
			$row->identity_hidden = false;

			if ( 'queue' === $context ) {
				/**
				 * Filters a grading queue row before it's shown.
				 *
				 * The free plugin hides identities after this filter, so add
				 * tags or data here, and ask pressprimer_assignment_is_identity_hidden()
				 * before adding any identity of your own.
				 *
				 * @since 2.1.0
				 * @since 3.0.0 Second argument: the row as loaded, before any filter.
				 *
				 * @param object $row      The row.
				 * @param object $original The row as loaded.
				 */
				$rows[ $i ] = apply_filters( 'pressprimer_assignment_grading_queue_row', $row, $original );
			} else {
				/**
				 * Filters a submissions list row before it's shown.
				 *
				 * Applies to the REST and wp-admin submissions lists and the
				 * dashboard's recent submissions. The free plugin hides
				 * identities after this filter, so add tags or data here, and
				 * ask pressprimer_assignment_is_identity_hidden() before adding
				 * any identity of your own.
				 *
				 * @since 2.1.0
				 * @since 3.0.0 Second argument: the row as loaded, before any filter.
				 *
				 * @param object $row      The row.
				 * @param object $original The row as loaded.
				 */
				$rows[ $i ] = apply_filters( 'pressprimer_assignment_submissions_list_row', $row, $original );
			}
		}

		/**
		 * Filters a page of submission rows.
		 *
		 * Runs once per page, after the per-row filters and before identities
		 * are hidden, so an add-on can add tags for the whole page with one
		 * query.
		 *
		 * @since 3.0.0
		 *
		 * @param object[] $rows    The rows.
		 * @param string   $context 'list', 'queue' or 'statistics'.
		 */
		$rows = apply_filters( 'pressprimer_assignment_submission_rows', $rows, $context );

		foreach ( (array) $rows as $i => $row ) {
			if ( ! is_object( $row ) ) {
				continue;
			}

			$row->tags = self::normalize_tags( isset( $row->tags ) ? $row->tags : [] );

			if ( ! empty( $hidden[ (int) $row->id ] ) ) {
				self::mask( $row );
			}

			$rows[ $i ] = $row;
		}

		return array_values( (array) $rows );
	}

	/**
	 * Hide a row's student identity.
	 *
	 * @since 3.0.0
	 *
	 * @param object $row Row to mask.
	 */
	public static function mask( $row ) {
		$row->student_name = PressPrimer_Assignment_Access_Service::get_anonymous_label( $row );

		foreach ( self::IDENTITY_FIELDS as $field ) {
			if ( isset( $row->$field ) ) {
				$row->$field = '';
			}
		}

		if ( isset( $row->user_id ) ) {
			$row->user_id = 0;
		}

		$row->identity_hidden = true;
		$row->is_anonymous    = true;
	}

	/**
	 * Get free's own tags for a row.
	 *
	 * @since 3.0.0
	 *
	 * @param object                                 $row        The row as loaded.
	 * @param PressPrimer_Assignment_Assignment|null $assignment The row's assignment.
	 * @return array[] Tags.
	 */
	private static function get_default_tags( $row, $assignment ) {
		$tags = [];

		if ( $assignment && self::is_late( $row, $assignment ) ) {
			$tags[] = [
				'key'   => 'late',
				'label' => __( 'Late', 'pressprimer-assignment' ),
				'tone'  => 'warning',
			];
		}

		if ( PressPrimer_Assignment_Submission::GRADED_BY_AI === PressPrimer_Assignment_Submission::resolve_graded_by( $row ) ) {
			$tags[] = [
				'key'   => 'ai-graded',
				'label' => __( 'AI', 'pressprimer-assignment' ),
				'tone'  => 'default',
			];
		}

		return $tags;
	}

	/**
	 * Check whether a row was submitted after the student's due date.
	 *
	 * @since 3.0.0
	 *
	 * @param object                            $row        The row as loaded, or a submission.
	 * @param PressPrimer_Assignment_Assignment $assignment The row's assignment.
	 * @return bool True when late.
	 */
	public static function is_late( $row, $assignment ) {
		if ( empty( $row->submitted_at ) || empty( $row->user_id ) ) {
			return false;
		}

		// Effective due date for this student (add-on overrides applied), UTC.
		$due_at = $assignment->get_due_date_for_user( (int) $row->user_id );

		if ( empty( $due_at ) ) {
			return false;
		}

		$due       = strtotime( $due_at . ' UTC' );
		$submitted = strtotime( $row->submitted_at . ' UTC' );

		return false !== $due && false !== $submitted && $submitted > $due;
	}

	/**
	 * Keep only well-formed tags.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $tags Tags from the row and its filters.
	 * @return array[] Tags with key, label and tone.
	 */
	private static function normalize_tags( $tags ) {
		$clean = [];

		foreach ( (array) $tags as $tag ) {
			$tag = (array) $tag;

			if ( empty( $tag['key'] ) || ! isset( $tag['label'] ) || '' === (string) $tag['label'] ) {
				continue;
			}

			$clean[] = [
				'key'   => sanitize_key( $tag['key'] ),
				'label' => (string) $tag['label'],
				'tone'  => isset( $tag['tone'] ) && in_array( $tag['tone'], self::TONES, true ) ? $tag['tone'] : 'default',
			];
		}

		return $clean;
	}

	/**
	 * Render a row's tags for a wp-admin list.
	 *
	 * @since 3.0.0
	 *
	 * @param array[] $tags Normalized tags.
	 * @return string HTML.
	 */
	public static function render_tags( $tags ) {
		$html = '';

		foreach ( (array) $tags as $tag ) {
			$html .= sprintf(
				' <span class="ppa-row-tag ppa-row-tag--%1$s">%2$s</span>',
				esc_attr( $tag['tone'] ),
				esc_html( $tag['label'] )
			);
		}

		return $html;
	}

	/**
	 * Load the assignments of a page of rows.
	 *
	 * @since 3.0.0
	 *
	 * @param object[] $rows Rows.
	 * @return PressPrimer_Assignment_Assignment[] Keyed by ID.
	 */
	private static function load_assignments( array $rows ) {
		$assignments = [];

		foreach ( $rows as $row ) {
			$id = is_object( $row ) && isset( $row->assignment_id ) ? (int) $row->assignment_id : 0;

			if ( $id && ! array_key_exists( $id, $assignments ) ) {
				$assignments[ $id ] = PressPrimer_Assignment_Assignment::get( $id );
			}
		}

		return array_filter( $assignments );
	}
}
