<?php
/**
 * REST API controller for a learner's own submissions
 *
 * @package PressPrimer_Assignment
 * @subpackage API
 * @since 3.0.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * REST API my submissions controller
 *
 * Routes:
 * - GET /ppa/v1/my-submissions          The learner's submissions
 * - GET /ppa/v1/my-submissions/{id}     One of them
 * - GET /ppa/v1/my-submissions/summary  What the dashboard's Home shows
 *
 * The learner is always the logged-in user. A grade that isn't returned yet
 * must not show in any field, not even as a status.
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_REST_My_Submissions {

	/**
	 * API namespace
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const API_NAMESPACE = 'ppa/v1';

	/**
	 * User meta with when the learner last opened Home (UTC)
	 *
	 * @since 3.0.0
	 * @var string
	 */
	const LAST_SEEN_META = 'pressprimer_assignment_dashboard_last_seen';

	/**
	 * How many submissions Home lists
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const RECENT_COUNT = 5;

	/**
	 * How many earlier attempts a submission lists
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const PREVIOUS_COUNT = 3;

	/**
	 * Submission statuses behind each status a learner sees
	 *
	 * @since 3.0.0
	 * @var array<string, string[]>
	 */
	const STATUSES = [
		'submitted' => [ 'submitted' ],
		'grading'   => [ 'grading', 'graded' ],
		'returned'  => [ 'returned' ],
	];

	/**
	 * Initialize REST routes
	 *
	 * @since 3.0.0
	 */
	public function init() {
		add_action( 'rest_api_init', [ $this, 'register_routes' ] );
	}

	/**
	 * Register REST API routes
	 *
	 * @since 3.0.0
	 */
	public function register_routes() {
		register_rest_route(
			self::API_NAMESPACE,
			'/my-submissions',
			[
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => [ $this, 'get_items' ],
				'permission_callback' => [ $this, 'check_permission' ],
				'args'                => $this->get_collection_params(),
			]
		);

		register_rest_route(
			self::API_NAMESPACE,
			'/my-submissions/(?P<id>\d+)',
			[
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => [ $this, 'get_item' ],
				'permission_callback' => [ $this, 'check_permission' ],
			]
		);

		register_rest_route(
			self::API_NAMESPACE,
			'/my-submissions/summary',
			[
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => [ $this, 'get_summary' ],
				'permission_callback' => [ $this, 'check_permission' ],
			]
		);
	}

	/**
	 * Check whether the user may use the learner routes
	 *
	 * The capability of the dashboard's learner screens.
	 *
	 * @since 3.0.0
	 *
	 * @return bool True for any logged-in user of the site.
	 */
	public function check_permission() {
		return current_user_can( 'read' );
	}

	/**
	 * Get the list's arguments
	 *
	 * @since 3.0.0
	 *
	 * @return array Arguments.
	 */
	private function get_collection_params() {
		return [
			'page'          => [
				'description' => __( 'Page number.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'default'     => 1,
				'minimum'     => 1,
			],
			'per_page'      => [
				'description' => __( 'Submissions per page.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'default'     => 10,
				'minimum'     => 1,
				'maximum'     => 50,
			],
			'status'        => [
				'description' => __( 'Only submissions with this status.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'enum'        => array_keys( self::STATUSES ),
			],
			'assignment_id' => [
				'description' => __( 'Only submissions to this assignment.', 'pressprimer-assignment' ),
				'type'        => 'integer',
				'minimum'     => 1,
			],
			'orderby'       => [
				'description' => __( 'Field to order by.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => 'submitted_at',
				'enum'        => [ 'submitted_at' ],
			],
			'order'         => [
				'description' => __( 'Sort direction.', 'pressprimer-assignment' ),
				'type'        => 'string',
				'default'     => 'DESC',
				'enum'        => [ 'ASC', 'DESC' ],
			],
		];
	}

	/**
	 * List the learner's submissions
	 *
	 * @since 3.0.0
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response, or an error.
	 */
	public function get_items( $request ) {
		$refused = $this->refuse_user_id( $request );
		if ( $refused ) {
			return $refused;
		}

		$user_id  = get_current_user_id();
		$per_page = absint( $request->get_param( 'per_page' ) );
		$args     = [
			'status'        => (string) $request->get_param( 'status' ),
			'assignment_id' => absint( $request->get_param( 'assignment_id' ) ),
			'is_ascending'  => 'ASC' === $request->get_param( 'order' ),
			'limit'         => $per_page,
			'offset'        => ( absint( $request->get_param( 'page' ) ) - 1 ) * $per_page,
		];
		$total    = $this->count_submissions( $user_id, $args );

		return rest_ensure_response(
			[
				'items'       => array_map( [ $this, 'prepare_row' ], $this->find_submissions( $user_id, $args ) ),
				'total'       => $total,
				'total_pages' => (int) ceil( $total / $per_page ),
				'assignments' => $this->get_assignments( $user_id ),
			]
		);
	}

	/**
	 * Get one of the learner's submissions
	 *
	 * @since 3.0.0
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response, or an error.
	 */
	public function get_item( $request ) {
		$refused = $this->refuse_user_id( $request );
		if ( $refused ) {
			return $refused;
		}

		$submission = PressPrimer_Assignment_Submission::get( absint( $request['id'] ) );
		$assignment = $submission ? $submission->get_assignment() : null;

		// The same answer for a missing one and someone else's.
		if (
			! $assignment ||
			(int) $submission->user_id !== get_current_user_id() ||
			PressPrimer_Assignment_Submission::STATUS_DRAFT === $submission->status ||
			$assignment->is_deleting()
		) {
			return new WP_Error(
				'pressprimer_assignment_submission_not_found',
				__( 'This submission isn’t available.', 'pressprimer-assignment' ),
				[ 'status' => 404 ]
			);
		}

		return rest_ensure_response( $this->prepare_item( $submission, $assignment ) );
	}

	/**
	 * Get what the dashboard's Home shows
	 *
	 * Also records the visit, so the next one counts what's returned from now.
	 *
	 * @since 3.0.0
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error Response, or an error.
	 */
	public function get_summary( $request ) {
		$refused = $this->refuse_user_id( $request );
		if ( $refused ) {
			return $refused;
		}

		$user_id   = get_current_user_id();
		$now       = current_time( 'mysql', true );
		$last_seen = (string) get_user_meta( $user_id, self::LAST_SEEN_META, true );
		$recent    = $this->find_submissions(
			$user_id,
			[
				'status'        => '',
				'assignment_id' => 0,
				'is_ascending'  => false,
				'limit'         => self::RECENT_COUNT,
				'offset'        => 0,
			]
		);

		// Nothing is new on a first visit.
		$returned = '' !== $last_seen ? $this->count_returned( $user_id, $last_seen, $now ) : 0;

		update_user_meta( $user_id, self::LAST_SEEN_META, $now );

		return rest_ensure_response(
			[
				'recent'         => array_map( [ $this, 'prepare_row' ], $recent ),
				'returned_since' => $returned,
			]
		);
	}

	/**
	 * Refuse a request that names a user
	 *
	 * The learner is the logged-in user, so nobody can ask for anyone else.
	 *
	 * @since 3.0.0
	 *
	 * @param WP_REST_Request $request Request.
	 * @return WP_Error|null Error, or null when no user is named.
	 */
	private function refuse_user_id( $request ) {
		if ( ! $request->has_param( 'user_id' ) ) {
			return null;
		}

		return new WP_Error(
			'user_id_not_allowed',
			__( 'The user_id parameter is not allowed on this endpoint.', 'pressprimer-assignment' ),
			[ 'status' => 400 ]
		);
	}

	/**
	 * Get the submission statuses to look for
	 *
	 * @since 3.0.0
	 *
	 * @param string $status Status as the learner sees it, or '' for all.
	 * @return string[] Always four, for the queries' placeholders. Never a draft.
	 */
	private function get_query_statuses( $status ) {
		$statuses = isset( self::STATUSES[ $status ] ) ? self::STATUSES[ $status ] : array_merge( ...array_values( self::STATUSES ) );

		return array_pad( $statuses, 4, $statuses[0] );
	}

	/**
	 * Find the learner's submissions, without drafts
	 *
	 * @since 3.0.0
	 *
	 * @param int   $user_id Learner.
	 * @param array $args    'status' as the learner sees it or '', 'assignment_id' or 0, 'is_ascending', 'limit' and 'offset'.
	 * @return PressPrimer_Assignment_Submission[] Submissions.
	 */
	private function find_submissions( $user_id, array $args ) {
		global $wpdb;

		$submissions = $wpdb->prefix . 'ppa_submissions';
		$assignments = $wpdb->prefix . 'ppa_assignments';
		$statuses    = $this->get_query_statuses( $args['status'] );

		if ( $args['is_ascending'] ) {
			$query = $wpdb->prepare(
				"SELECT s.* FROM {$submissions} s
				INNER JOIN {$assignments} a ON a.id = s.assignment_id
				WHERE s.user_id = %d AND s.status IN ( %s, %s, %s, %s ) AND ( 0 = %d OR s.assignment_id = %d )
				AND NOT EXISTS ( SELECT 1 FROM {$wpdb->options} o WHERE o.option_name = CONCAT( 'pressprimer_assignment_deleting_', a.id ) )
				ORDER BY s.submitted_at ASC, s.id ASC
				LIMIT %d OFFSET %d",
				$user_id,
				$statuses[0],
				$statuses[1],
				$statuses[2],
				$statuses[3],
				$args['assignment_id'],
				$args['assignment_id'],
				$args['limit'],
				$args['offset']
			);
		} else {
			$query = $wpdb->prepare(
				"SELECT s.* FROM {$submissions} s
				INNER JOIN {$assignments} a ON a.id = s.assignment_id
				WHERE s.user_id = %d AND s.status IN ( %s, %s, %s, %s ) AND ( 0 = %d OR s.assignment_id = %d )
				AND NOT EXISTS ( SELECT 1 FROM {$wpdb->options} o WHERE o.option_name = CONCAT( 'pressprimer_assignment_deleting_', a.id ) )
				ORDER BY s.submitted_at DESC, s.id DESC
				LIMIT %d OFFSET %d",
				$user_id,
				$statuses[0],
				$statuses[1],
				$statuses[2],
				$statuses[3],
				$args['assignment_id'],
				$args['assignment_id'],
				$args['limit'],
				$args['offset']
			);
		}

		return array_map( [ 'PressPrimer_Assignment_Submission', 'from_row' ], (array) $wpdb->get_results( $query ) );
	}

	/**
	 * Count the learner's submissions, without drafts
	 *
	 * @since 3.0.0
	 *
	 * @param int   $user_id Learner.
	 * @param array $args    'status' and 'assignment_id', as for find_submissions().
	 * @return int How many.
	 */
	private function count_submissions( $user_id, array $args ) {
		global $wpdb;

		$submissions = $wpdb->prefix . 'ppa_submissions';
		$assignments = $wpdb->prefix . 'ppa_assignments';
		$statuses    = $this->get_query_statuses( $args['status'] );

		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions} s
				INNER JOIN {$assignments} a ON a.id = s.assignment_id
				WHERE s.user_id = %d AND s.status IN ( %s, %s, %s, %s ) AND ( 0 = %d OR s.assignment_id = %d )
				AND NOT EXISTS ( SELECT 1 FROM {$wpdb->options} o WHERE o.option_name = CONCAT( 'pressprimer_assignment_deleting_', a.id ) )",
				$user_id,
				$statuses[0],
				$statuses[1],
				$statuses[2],
				$statuses[3],
				$args['assignment_id'],
				$args['assignment_id']
			)
		);
	}

	/**
	 * Count the submissions returned to the learner in a period
	 *
	 * @since 3.0.0
	 *
	 * @param int    $user_id Learner.
	 * @param string $from    From this time (UTC).
	 * @param string $to      Until just before this time (UTC): the next period starts here.
	 * @return int How many.
	 */
	private function count_returned( $user_id, $from, $to ) {
		global $wpdb;

		$submissions = $wpdb->prefix . 'ppa_submissions';
		$assignments = $wpdb->prefix . 'ppa_assignments';

		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$submissions} s
				INNER JOIN {$assignments} a ON a.id = s.assignment_id
				WHERE s.user_id = %d AND s.status = %s AND s.returned_at >= %s AND s.returned_at < %s
				AND NOT EXISTS ( SELECT 1 FROM {$wpdb->options} o WHERE o.option_name = CONCAT( 'pressprimer_assignment_deleting_', a.id ) )",
				$user_id,
				PressPrimer_Assignment_Submission::STATUS_RETURNED,
				$from,
				$to
			)
		);
	}

	/**
	 * Get the assignments the learner has submitted to
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id Learner.
	 * @return array[] Each with id and title, by title.
	 */
	private function get_assignments( $user_id ) {
		global $wpdb;

		$submissions = $wpdb->prefix . 'ppa_submissions';
		$assignments = $wpdb->prefix . 'ppa_assignments';

		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT DISTINCT a.id, a.title FROM {$assignments} a
				INNER JOIN {$submissions} s ON s.assignment_id = a.id
				WHERE s.user_id = %d AND s.status != %s
				AND NOT EXISTS ( SELECT 1 FROM {$wpdb->options} o WHERE o.option_name = CONCAT( 'pressprimer_assignment_deleting_', a.id ) )
				ORDER BY a.title ASC, a.id ASC",
				$user_id,
				PressPrimer_Assignment_Submission::STATUS_DRAFT
			)
		);

		return array_map(
			static function ( $row ) {
				return [
					'id'    => (int) $row->id,
					'title' => $row->title,
				];
			},
			(array) $rows
		);
	}

	/**
	 * Get the attempts before a submission, latest first
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @return PressPrimer_Assignment_Submission[] Submissions.
	 */
	private function get_previous_attempts( $submission ) {
		global $wpdb;

		$submissions = $wpdb->prefix . 'ppa_submissions';

		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$submissions}
				WHERE user_id = %d AND assignment_id = %d AND submission_number < %d AND status != %s
				ORDER BY submission_number DESC
				LIMIT %d",
				(int) $submission->user_id,
				(int) $submission->assignment_id,
				(int) $submission->submission_number,
				PressPrimer_Assignment_Submission::STATUS_DRAFT,
				self::PREVIOUS_COUNT
			)
		);

		return array_map( [ 'PressPrimer_Assignment_Submission', 'from_row' ], (array) $rows );
	}

	/**
	 * Get a submission as a list shows it
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @return array Row.
	 */
	private function prepare_row( $submission ) {
		$assignment = $submission->get_assignment();

		return [
			'id'                => (int) $submission->id,
			'assignment_id'     => (int) $submission->assignment_id,
			'assignment_title'  => $assignment ? $assignment->title : '',
			'submission_number' => (int) $submission->submission_number,
			'status'            => $submission->get_learner_status(),
			'submitted_at'      => $submission->submitted_at,
			'submitted_display' => $this->format_date( $submission->submitted_at ),
			'is_late'           => $assignment && PressPrimer_Assignment_Submission_Rows::is_late( $submission, $assignment ),
			'grade'             => $this->prepare_grade( $submission, $assignment ),
		];
	}

	/**
	 * Get a submission's grade
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission      $submission Submission.
	 * @param PressPrimer_Assignment_Assignment|null $assignment Its assignment.
	 * @return array|null Grade, or null until it's returned.
	 */
	private function prepare_grade( $submission, $assignment ) {
		if ( PressPrimer_Assignment_Submission::STATUS_RETURNED !== $submission->status ) {
			return null;
		}

		return [
			'grade_display' => PressPrimer_Assignment_Content_Utils::format_grade( $submission, $assignment ),
			'is_result'     => ! empty( $submission->verdict_key ),
			'passed'        => null !== $submission->passed ? (bool) $submission->passed : null,
		];
	}

	/**
	 * Get everything the learner may see of a submission
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @return array Data.
	 */
	private function prepare_item( $submission, $assignment ) {
		$data    = $this->prepare_row( $submission );
		$is_text = $submission->is_text_submission();

		$data['student_notes'] = (string) $submission->student_notes;
		$data['text']          = $is_text
			? [
				// As written: add-ons' notes point at places in it.
				'content'    => wp_kses_post( $submission->text_content ),
				// To show on a page.
				'html'       => trim( wp_kses_post( wpautop( $submission->text_content ) ) ),
				'word_count' => (int) $submission->word_count,
			]
			: null;
		$data['files']         = array_map( [ $this, 'prepare_file' ], array_values( $submission->get_files() ) );
		$data['files_removed'] = $this->get_files_removed( $submission );

		if ( null !== $data['grade'] ) {
			$data['grade'] += $this->prepare_grade_details( $submission, $assignment );
		}

		$data['show_document'] = false;

		// Asked once it's returned, as an add-on's yes would say it's graded.
		if ( null !== $data['grade'] && ( $is_text || $data['files'] ) ) {
			/** This filter is documented in includes/frontend/class-ppa-assignment-renderer.php */
			$data['show_document'] = (bool) apply_filters( 'pressprimer_assignment_show_inline_submission_viewer', false, $submission, $assignment );
		}

		$data['assignment_url'] = $this->get_assignment_url( $submission, $assignment );
		$data['resubmit']       = $this->get_resubmit( $submission, $assignment );
		$data['previous']       = array_map( [ $this, 'prepare_row' ], $this->get_previous_attempts( $submission ) );

		return $data;
	}

	/**
	 * Get a returned grade's feedback and who gave it
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Returned submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @return array Data.
	 */
	private function prepare_grade_details( $submission, $assignment ) {
		$result = ! empty( $submission->verdict_key ) ? $assignment->get_scale_entry( $submission->verdict_key ) : null;

		// Before wpautop() too: it leaves half of an empty last paragraph.
		$feedback = PressPrimer_Assignment_Content_Utils::strip_trailing_empty_paragraphs( (string) $submission->feedback );

		// A changed grade has its own date.
		$graded_at = $submission->get_meta( 'regraded_at', $submission->graded_at );

		ob_start();

		try {
			/** This action is documented in templates/assignment/submission-status.php */
			do_action( 'pressprimer_assignment_after_grade_display', $submission, $assignment );
		} finally {
			$after_grade = ob_get_clean();
		}

		return [
			'description'      => $result ? $result['description'] : '',
			'feedback'         => trim( wp_kses_post( wpautop( $feedback ) ) ),
			'graded_by'        => $submission->get_graded_by(),
			'grader_name'      => $submission->get_grader_name(),
			'graded_at'        => $graded_at,
			'graded_display'   => $this->format_date( $graded_at ),
			'after_grade_html' => trim( wp_kses_post( $after_grade ) ),
		];
	}

	/**
	 * Get a file with the learner's links to it
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission_File $file File.
	 * @return array File.
	 */
	private function prepare_file( $file ) {
		return [
			'id'           => (int) $file->id,
			'name'         => $file->original_filename,
			'extension'    => $file->file_extension,
			'mime_type'    => $file->mime_type,
			'size'         => (int) $file->file_size,
			'size_display' => $file->get_formatted_size(),
			'view_url'     => PressPrimer_Assignment_Frontend::get_file_url( $file->id, 'view' ),
			'download_url' => PressPrimer_Assignment_Frontend::get_file_url( $file->id, 'download' ),
		];
	}

	/**
	 * Check whether automated cleanup removed the submission's files
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @return array|null 'date', which may be '', or null when nothing was removed.
	 */
	private function get_files_removed( $submission ) {
		if ( 0 === absint( $submission->get_meta( 'cleanup_attachments_pruned_count', 0 ) ) ) {
			return null;
		}

		$removed_at = absint( $submission->get_meta( 'cleanup_attachments_pruned_at', 0 ) );

		return [ 'date' => $removed_at ? wp_date( get_option( 'date_format' ), $removed_at ) : '' ];
	}

	/**
	 * Get the page the submission's assignment is on
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @return string URL, or '' when it isn't known.
	 */
	private function get_assignment_url( $submission, $assignment ) {
		$url = '';

		if ( $assignment->accepts_submissions() ) {
			// Where it was submitted. The learner may have been looking at an
			// earlier attempt there.
			$url = remove_query_arg( 'pressprimer_assignment_submission', (string) $submission->get_meta( 'assignment_page_url', '' ) );

			if ( ! $this->is_site_url( $url ) ) {
				$url = PressPrimer_Assignment_Submissions_Renderer::get_assignment_url( $assignment );
			}
		}

		/**
		 * Filters where "Open assignment" goes on a learner's submission.
		 *
		 * @since 3.0.0
		 *
		 * @param string                            $url        URL, or '' when the page isn't known or the assignment isn't published.
		 * @param PressPrimer_Assignment_Submission $submission Submission.
		 */
		return esc_url_raw( (string) apply_filters( 'pressprimer_assignment_submission_assignment_url', $url, $submission ) );
	}

	/**
	 * Check whether a URL is on this site
	 *
	 * @since 3.0.0
	 *
	 * @param string $url URL.
	 * @return bool True when it is, over http or https.
	 */
	private function is_site_url( $url ) {
		$url  = wp_parse_url( $url );
		$home = wp_parse_url( home_url( '/' ) );

		if ( empty( $url['host'] ) || ! in_array( isset( $url['scheme'] ) ? $url['scheme'] : '', [ 'http', 'https' ], true ) ) {
			return false;
		}

		return strtolower( $url['host'] ) === strtolower( $home['host'] )
			&& ( isset( $url['port'] ) ? $url['port'] : 0 ) === ( isset( $home['port'] ) ? $home['port'] : 0 )
			&& 0 === strpos( trailingslashit( isset( $url['path'] ) ? $url['path'] : '' ), $home['path'] );
	}

	/**
	 * Check whether the learner may submit the assignment again
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Submission $submission Submission.
	 * @param PressPrimer_Assignment_Assignment $assignment Its assignment.
	 * @return array 'allowed', and 'remaining': how many times, or null without a limit.
	 */
	private function get_resubmit( $submission, $assignment ) {
		$user_id = (int) $submission->user_id;
		$allowed = $assignment->allow_resubmission && true === PressPrimer_Assignment_Submission_Gate::can_submit( $assignment, $user_id );

		if ( $allowed ) {
			/** This filter is documented in includes/frontend/class-ppa-assignment-renderer.php */
			$allowed = (bool) apply_filters( 'pressprimer_assignment_can_resubmit', true, $assignment, $submission, $user_id );
		}

		$remaining = 0;

		if ( $allowed ) {
			$latest    = PressPrimer_Assignment_Submission_Gate::get_latest_submission_number( $user_id, $assignment->id );
			$remaining = (int) $assignment->max_resubmissions > 0
				? max( 0, (int) $assignment->max_resubmissions + 1 - $latest )
				: null;
		}

		return [
			'allowed'   => $allowed,
			'remaining' => $remaining,
		];
	}

	/**
	 * Format a date the way the site shows dates
	 *
	 * @since 3.0.0
	 *
	 * @param string|null $date Date (UTC).
	 * @return string Date and time in the site's time zone, or ''.
	 */
	private function format_date( $date ) {
		return $date
			? wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), strtotime( $date . ' UTC' ) )
			: '';
	}
}
