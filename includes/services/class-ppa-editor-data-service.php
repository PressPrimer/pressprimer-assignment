<?php
/**
 * Editor data service
 *
 * Builds the data the assignment editor starts with. wp-admin localizes it on
 * the edit page; GET /ppa/v1/editor-data serves the same data to the editor on
 * the front-end dashboard.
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
 * Editor data service class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Editor_Data_Service {

	/**
	 * Where the editor runs.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const SURFACES = [ 'admin', 'dashboard' ];

	/**
	 * Build the assignment editor's data
	 *
	 * Checks that the user may edit the assignment before any add-on adds to
	 * the data.
	 *
	 * @since 3.0.0
	 *
	 * @param int    $assignment_id Assignment ID; 0 for a new assignment.
	 * @param string $surface       'admin' or 'dashboard'.
	 * @param array  $args {
	 *     Optional arguments.
	 *
	 *     @type string $template Sample assignment to start a new one from, or 'blank'.
	 *     @type int    $user_id  Whose permissions apply. Default the current user.
	 * }
	 * @return array|WP_Error Editor data, or a 404 or 403 error.
	 */
	public static function assignment( int $assignment_id, string $surface = 'admin', array $args = [] ) {
		$surface    = in_array( $surface, self::SURFACES, true ) ? $surface : 'dashboard';
		$user_id    = isset( $args['user_id'] ) ? absint( $args['user_id'] ) : get_current_user_id();
		$assignment = null;

		if ( $assignment_id > 0 ) {
			$assignment = PressPrimer_Assignment_Assignment::get( $assignment_id );

			if ( ! $assignment ) {
				return new WP_Error(
					'not_found',
					__( 'Assignment not found.', 'pressprimer-assignment' ),
					[ 'status' => 404 ]
				);
			}
		}

		$allowed = $assignment
			? PressPrimer_Assignment_Access_Service::can_edit_assignment( $assignment, $user_id )
			: user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN )
				|| user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL );

		if ( ! $allowed ) {
			return new WP_Error(
				'forbidden',
				__( 'You can’t edit this assignment.', 'pressprimer-assignment' ),
				[ 'status' => 403 ]
			);
		}

		$data = $assignment
			? self::get_assignment_fields( $assignment )
			: self::get_new_assignment_fields( isset( $args['template'] ) ? (string) $args['template'] : '' );

		$linked_ids = isset( $data['categories'] ) ? $data['categories'] : [];

		$data['availableCategories'] = self::get_available_terms( 'category', $linked_ids, $user_id );
		$data['availableTags']       = self::get_available_terms( 'tag', $linked_ids, $user_id );
		$data['site']                = self::get_site_data( $surface, $user_id );
		$data['grading_presets']     = self::get_grading_presets();
		// Prompts for add-ons this site doesn't have. Administrators only.
		$data['touchpoints'] = 'admin' === $surface && get_current_user_id() === $user_id
			? PressPrimer_Assignment_Touchpoints::get_eligible_for_surface( 'editor' )
			: [];

		/**
		 * Filters assignment editor data before passing to React.
		 *
		 * Allows addons to inject additional data into the assignment editor.
		 * On the dashboard this runs in a REST request, so register it outside
		 * is_admin().
		 *
		 * @since 1.0.0
		 * @since 3.0.0 Added the $surface parameter.
		 *
		 * @param array  $data          Assignment data array.
		 * @param int    $assignment_id Assignment ID (0 for new assignment).
		 * @param string $surface       'admin' or 'dashboard'.
		 */
		$data = (array) apply_filters( 'pressprimer_assignment_editor_data', $data, $assignment_id, $surface );

		// The dashboard never shows these, whatever a filter added.
		if ( 'dashboard' === $surface ) {
			$data['touchpoints'] = [];
		}

		return $data;
	}

	/**
	 * Get a saved assignment's fields
	 *
	 * @since 3.0.0
	 *
	 * @param PressPrimer_Assignment_Assignment $assignment Assignment.
	 * @return array Fields.
	 */
	private static function get_assignment_fields( $assignment ) {
		$has_file_types = null !== $assignment->allowed_file_types && '' !== $assignment->allowed_file_types;
		$file_types     = $assignment->get_allowed_file_types();

		return [
			'id'                           => (int) $assignment->id,
			'title'                        => $assignment->title,
			'description'                  => $assignment->description,
			'instructions'                 => $assignment->instructions,
			'grading_guidelines'           => $assignment->grading_guidelines,
			'max_points'                   => (float) $assignment->max_points,
			'passing_score'                => (float) $assignment->passing_score,
			'grading_type'                 => $assignment->grading_type,
			'grading_scale'                => $assignment->get_grading_scale(),
			// What grades already given keep from changing. The model refuses
			// these changes too; this is so the editor can say so first.
			'grading_locks'                => [
				'graded'  => $assignment->count_graded_submissions(),
				// An object, so that no keys ever make it a list.
				'results' => (object) $assignment->get_verdict_counts(),
			],
			'allow_resubmission'           => (int) $assignment->allow_resubmission,
			'max_resubmissions'            => (int) $assignment->max_resubmissions,
			// An array, because the property is a JSON string, which Ant's
			// Checkbox.Group renders convincingly (the string contains the
			// extension) but wipes on first toggle. Null when none are stored.
			'allowed_file_types'           => $has_file_types ? $file_types : null,
			// What uploads are checked against, also when none are stored.
			'allowed_file_types_effective' => $file_types,
			'max_file_size'                => (int) $assignment->max_file_size,
			'max_files'                    => (int) $assignment->max_files,
			'notification_email'           => $assignment->notification_email ?? '',
			'submission_type'              => $assignment->submission_type,
			'status'                       => $assignment->status,
			'theme'                        => $assignment->theme ? $assignment->theme : 'default',
			'ai_auto_grade'                => (int) $assignment->ai_auto_grade,
			'categories'                   => array_map( 'intval', wp_list_pluck( $assignment->get_categories(), 'id' ) ),
			// Due date in site-local time for the editor's picker; the REST
			// layer converts back to UTC on save.
			'due_at'                       => $assignment->due_at ? get_date_from_gmt( $assignment->due_at ) : null,
			'late_policy'                  => $assignment->late_policy,
			'late_penalty_schedule'        => $assignment->get_late_penalty_schedule(),
		];
	}

	/**
	 * Get the result scales to start from
	 *
	 * A list, because their order matters: the first is the default.
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Presets with a key, label and scale.
	 */
	private static function get_grading_presets() {
		$presets = [];

		foreach ( PressPrimer_Assignment_Grading_Scale::get_presets() as $key => $preset ) {
			$presets[] = [
				'key'   => (string) $key,
				'label' => $preset['label'],
				'scale' => $preset['scale'],
			];
		}

		return $presets;
	}

	/**
	 * Get a new assignment's defaults, from the plugin settings
	 *
	 * @since 3.0.0
	 *
	 * @param string $template_key Sample assignment to start from, 'blank' or ''.
	 * @return array Fields.
	 */
	private static function get_new_assignment_fields( $template_key ) {
		$settings = get_option( 'pressprimer_assignment_settings', [] );

		$data = [
			'theme'    => 'default',
			'defaults' => [
				'passing_score' => isset( $settings['default_passing_score'] ) ? absint( $settings['default_passing_score'] ) : 60,
				'max_file_size' => ( isset( $settings['default_max_file_size'] ) ? absint( $settings['default_max_file_size'] ) : 5 ) * MB_IN_BYTES,
				'max_files'     => isset( $settings['default_max_files'] ) ? absint( $settings['default_max_files'] ) : 5,
			],
		];

		// A template only fills in the form. Nothing is stored until it's saved.
		$template = self::get_template( $template_key );
		if ( $template ) {
			$data['template'] = $template;
		}

		return $data;
	}

	/**
	 * Get a template to start a new assignment from
	 *
	 * @since 3.0.0
	 *
	 * @param string $key Sample assignment key, 'blank' or ''.
	 * @return array|null Template, or null when there's none by that name.
	 */
	private static function get_template( $key ) {
		// The tour's "start blank" pick has no content, but Status still
		// defaults to Published so publishing is a single Save click.
		if ( 'blank' === $key ) {
			return [
				'key'    => 'blank',
				'status' => 'published',
			];
		}

		$template = '' !== $key ? PressPrimer_Assignment_Onboarding::get_sample_assignment( $key ) : null;

		if ( $template ) {
			$template['status'] = 'published';
		}

		return $template;
	}

	/**
	 * Get the categories or tags to choose from
	 *
	 * The ones the user may use, plus any already on the assignment, so their
	 * names show. Saving keeps links to ones the user can't use.
	 *
	 * @since 3.0.0
	 *
	 * @param string $taxonomy   'category' or 'tag'.
	 * @param int[]  $linked_ids IDs already on the assignment.
	 * @param int    $user_id    User ID.
	 * @return array[] Categories or tags.
	 */
	private static function get_available_terms( $taxonomy, $linked_ids, $user_id ) {
		$is_category = 'category' === $taxonomy;
		$terms       = $is_category ? PressPrimer_Assignment_Category::get_categories() : PressPrimer_Assignment_Category::get_tags();
		$list        = [];

		foreach ( $terms as $term ) {
			if ( ! in_array( (int) $term->id, $linked_ids, true )
				&& ! PressPrimer_Assignment_Access_Service::can_use_category( $term, $user_id ) ) {
				continue;
			}

			$item = [
				'id'   => (int) $term->id,
				'name' => $term->name,
				'slug' => $term->slug,
			];

			if ( $is_category ) {
				$item['parent_id'] = $term->parent_id ? (int) $term->parent_id : null;
			}

			$list[] = $item;
		}

		return $list;
	}

	/**
	 * Get what the editor needs to know about the site and the user
	 *
	 * @since 3.0.0
	 *
	 * @param string $surface 'admin' or 'dashboard'.
	 * @param int    $user_id User ID.
	 * @return array Site data. The wp-admin addresses are empty on the dashboard.
	 */
	private static function get_site_data( $surface, $user_id ) {
		$is_admin_surface = 'admin' === $surface;

		return array_merge(
			self::get_site_access( $user_id ),
			[
				'adminUrl' => $is_admin_surface ? admin_url() : '',
				'listUrl'  => $is_admin_surface ? self::get_list_url() : '',
			],
			self::get_site_clock()
		);
	}

	/**
	 * Get which add-ons are active and what the user may do
	 *
	 * @since 3.0.0
	 *
	 * @param int $user_id User ID.
	 * @return array {
	 *     @type bool[] $addons  Whether each add-on is active.
	 *     @type bool[] $userCan Whether the user has each capability.
	 *     @type bool   $isAdmin Whether the user manages the site.
	 * }
	 */
	public static function get_site_access( $user_id ) {
		return [
			'addons'  => [
				'educator'   => PressPrimer_Assignment_Addon_Manager::is_educator_active(),
				'school'     => PressPrimer_Assignment_Addon_Manager::is_school_active(),
				'enterprise' => PressPrimer_Assignment_Addon_Manager::is_enterprise_active(),
			],
			'userCan' => [
				'manage_all'      => user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_ALL ),
				'manage_own'      => user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_OWN ),
				'manage_settings' => user_can( $user_id, PressPrimer_Assignment_Capabilities::PPA_CAP_MANAGE_SETTINGS ),
			],
			'isAdmin' => user_can( $user_id, 'manage_options' ),
		];
	}

	/**
	 * Get the address of the wp-admin assignments list
	 *
	 * @since 3.0.0
	 *
	 * @return string URL.
	 */
	public static function get_list_url() {
		return admin_url( 'admin.php?page=pressprimer-assignment-assignments' );
	}

	/**
	 * Get the site's time zone and current time
	 *
	 * Due dates are picked in the site's time zone, not the user's.
	 *
	 * @since 3.0.0
	 *
	 * @return array {
	 *     @type string $timezoneString Time zone.
	 *     @type string $siteNow        Current time, in the admin display format.
	 *     @type string $siteDate       Current date, YYYY-MM-DD.
	 * }
	 */
	public static function get_site_clock() {
		return [
			'timezoneString' => wp_timezone_string(),
			// The PHP twin of ADMIN_DATETIME_FORMAT.
			'siteNow'        => wp_date( 'M j, Y g:i A' ),
			'siteDate'       => wp_date( 'Y-m-d' ),
		];
	}
}
