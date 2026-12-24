<?php
/**
 * Grading Scale
 *
 * The results a qualitative assignment is graded with, in display order. Each
 * has a key, a label, an optional description and whether it passes.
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
 * Grading scale class
 *
 * @since 3.0.0
 */
class PressPrimer_Assignment_Grading_Scale {

	/**
	 * How an assignment can be graded.
	 *
	 * @since 3.0.0
	 * @var string[]
	 */
	const TYPES = [ 'points', 'qualitative' ];

	/**
	 * Fewest results on a scale.
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const MIN_RESULTS = 2;

	/**
	 * Most results on a scale. The grading screen's keys 1 to 6 pick one.
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const MAX_RESULTS = 6;

	/**
	 * Longest key, as wide as the submissions table's verdict_key.
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const MAX_KEY_LENGTH = 64;

	/**
	 * Longest label, as wide as the submissions table's verdict_label.
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const MAX_LABEL_LENGTH = 100;

	/**
	 * Longest description.
	 *
	 * @since 3.0.0
	 * @var int
	 */
	const MAX_DESCRIPTION_LENGTH = 500;

	/**
	 * Check a scale and rebuild it from its known fields.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $raw List of results: 'label', 'passing', and optionally 'key' and 'description'.
	 * @return array[]|WP_Error Results with key, label, description and passing, or a WP_Error (status 400)
	 *                          whose data has 'field' and, when one result is at fault, 'row' (from 0).
	 */
	public static function validate( $raw ) {
		$raw   = is_array( $raw ) ? array_values( $raw ) : [];
		$count = count( $raw );

		if ( $count < self::MIN_RESULTS || $count > self::MAX_RESULTS ) {
			return self::error(
				sprintf(
					/* translators: 1: fewest results, 2: most results */
					__( 'A result scale needs %1$d to %2$d results.', 'pressprimer-assignment' ),
					self::MIN_RESULTS,
					self::MAX_RESULTS
				)
			);
		}

		$scale = [];

		foreach ( $raw as $row => $entry ) {
			$entry = self::validate_entry( $entry, $row );

			if ( is_wp_error( $entry ) ) {
				return $entry;
			}

			$scale[] = $entry;
		}

		// Keys that were given come first, so a new result never takes one.
		$keys = [];

		foreach ( $scale as $row => $entry ) {
			if ( '' === $entry['key'] ) {
				continue;
			}

			if ( in_array( $entry['key'], $keys, true ) ) {
				/* translators: %d: result's place on the scale */
				return self::error( sprintf( __( 'Result %d has the same key as another result.', 'pressprimer-assignment' ), $row + 1 ), $row );
			}

			$keys[] = $entry['key'];
		}

		foreach ( $scale as $row => $entry ) {
			if ( '' === $entry['key'] ) {
				$scale[ $row ]['key'] = self::make_key( $entry['label'], $keys );
				$keys[]               = $scale[ $row ]['key'];
			}
		}

		$passing = count( array_filter( wp_list_pluck( $scale, 'passing' ) ) );

		if ( 0 === $passing ) {
			return self::error( __( 'At least one result must count as passing.', 'pressprimer-assignment' ) );
		}

		if ( $passing === $count ) {
			return self::error( __( 'At least one result must not count as passing.', 'pressprimer-assignment' ) );
		}

		return $scale;
	}

	/**
	 * Check one result.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $entry Result.
	 * @param int   $row   Its place, from 0.
	 * @return array|WP_Error Clean result, with an empty key when none was given.
	 */
	private static function validate_entry( $entry, $row ) {
		$entry       = is_array( $entry ) ? $entry : [];
		$key         = isset( $entry['key'] ) && is_scalar( $entry['key'] ) ? sanitize_key( $entry['key'] ) : '';
		$label       = isset( $entry['label'] ) && is_scalar( $entry['label'] ) ? sanitize_text_field( $entry['label'] ) : '';
		$description = isset( $entry['description'] ) && is_scalar( $entry['description'] ) ? sanitize_textarea_field( $entry['description'] ) : '';

		if ( strlen( $key ) > self::MAX_KEY_LENGTH ) {
			/* translators: 1: result's place on the scale, 2: number of characters */
			return self::error( sprintf( __( 'Result %1$d: the key can have at most %2$d characters.', 'pressprimer-assignment' ), $row + 1, self::MAX_KEY_LENGTH ), $row );
		}

		if ( '' === $label ) {
			/* translators: %d: result's place on the scale */
			return self::error( sprintf( __( 'Result %d needs a label.', 'pressprimer-assignment' ), $row + 1 ), $row );
		}

		if ( mb_strlen( $label ) > self::MAX_LABEL_LENGTH ) {
			/* translators: 1: result's place on the scale, 2: number of characters */
			return self::error( sprintf( __( 'Result %1$d: the label can have at most %2$d characters.', 'pressprimer-assignment' ), $row + 1, self::MAX_LABEL_LENGTH ), $row );
		}

		if ( mb_strlen( $description ) > self::MAX_DESCRIPTION_LENGTH ) {
			/* translators: 1: result's place on the scale, 2: number of characters */
			return self::error( sprintf( __( 'Result %1$d: the description can have at most %2$d characters.', 'pressprimer-assignment' ), $row + 1, self::MAX_DESCRIPTION_LENGTH ), $row );
		}

		if ( ! isset( $entry['passing'] ) || ! rest_is_boolean( $entry['passing'] ) ) {
			/* translators: %d: result's place on the scale */
			return self::error( sprintf( __( 'Result %d must say whether it counts as passing.', 'pressprimer-assignment' ), $row + 1 ), $row );
		}

		return [
			'key'         => $key,
			'label'       => $label,
			'description' => $description,
			'passing'     => rest_sanitize_boolean( $entry['passing'] ),
		];
	}

	/**
	 * Make a key from a label.
	 *
	 * @since 3.0.0
	 *
	 * @param string   $label Label.
	 * @param string[] $taken Keys other results have.
	 * @return string Key. 'result' for a label without Latin letters or digits, numbered when taken.
	 */
	private static function make_key( $label, array $taken ) {
		$base = trim( preg_replace( '/[^a-z0-9]+/', '_', strtolower( remove_accents( $label ) ) ), '_' );
		$base = '' === $base ? 'result' : rtrim( substr( $base, 0, self::MAX_KEY_LENGTH - 3 ), '_' );
		$key  = $base;

		for ( $i = 2; in_array( $key, $taken, true ); $i++ ) {
			$key = $base . '_' . $i;
		}

		return $key;
	}

	/**
	 * Get the scales to start from.
	 *
	 * @since 3.0.0
	 *
	 * @return array[] Presets by key, each with a 'label' and a valid 'scale'. The first is the default.
	 */
	public static function get_presets() {
		$defaults = [
			'competent' => [
				'label' => __( 'Competent / Not Yet Competent', 'pressprimer-assignment' ),
				'scale' => [
					self::entry( 'competent', __( 'Competent', 'pressprimer-assignment' ), true ),
					self::entry( 'not_yet_competent', __( 'Not Yet Competent', 'pressprimer-assignment' ), false ),
				],
			],
			'pass_fail' => [
				'label' => __( 'Pass / Fail', 'pressprimer-assignment' ),
				'scale' => [
					self::entry( 'pass', _x( 'Pass', 'grading result', 'pressprimer-assignment' ), true ),
					self::entry( 'fail', _x( 'Fail', 'grading result', 'pressprimer-assignment' ), false ),
				],
			],
			'exceeds'   => [
				'label' => __( 'Exceeds / Meets / Not Yet', 'pressprimer-assignment' ),
				'scale' => [
					self::entry( 'exceeds', _x( 'Exceeds', 'grading result', 'pressprimer-assignment' ), true ),
					self::entry( 'meets', _x( 'Meets', 'grading result', 'pressprimer-assignment' ), true ),
					self::entry( 'not_yet', _x( 'Not Yet', 'grading result', 'pressprimer-assignment' ), false ),
				],
			],
		];

		/**
		 * Filters the result-scale presets offered in the editor.
		 *
		 * The first one is what a new qualitative assignment starts with.
		 * Presets whose scale isn't valid are left out.
		 *
		 * @since 3.0.0
		 *
		 * @param array[] $presets Presets by key: 'label', and 'scale' (2 to 6 results with 'key', 'label',
		 *                         'description' and 'passing').
		 */
		$presets = (array) apply_filters( 'pressprimer_assignment_grading_scale_presets', $defaults );
		$clean   = [];

		foreach ( $presets as $key => $preset ) {
			$scale = self::validate( isset( $preset['scale'] ) ? $preset['scale'] : null );
			$label = isset( $preset['label'] ) && is_scalar( $preset['label'] ) ? sanitize_text_field( $preset['label'] ) : '';
			$key   = sanitize_key( $key );

			if ( '' === $key || '' === $label || is_wp_error( $scale ) ) {
				continue;
			}

			$clean[ $key ] = [
				'label' => $label,
				'scale' => $scale,
			];
		}

		return $clean ? $clean : $defaults;
	}

	/**
	 * Build a preset's result.
	 *
	 * @since 3.0.0
	 *
	 * @param string $key     Key.
	 * @param string $label   Label.
	 * @param bool   $passing Whether it passes.
	 * @return array Result.
	 */
	private static function entry( $key, $label, $passing ) {
		return [
			'key'         => $key,
			'label'       => $label,
			'description' => '',
			'passing'     => $passing,
		];
	}

	/**
	 * Build the 400 for an invalid scale.
	 *
	 * @since 3.0.0
	 *
	 * @param string   $message Message for the user.
	 * @param int|null $row     The result at fault, from 0, or null for the whole scale.
	 * @return WP_Error Error.
	 */
	private static function error( $message, $row = null ) {
		$data = [
			'status' => 400,
			'field'  => 'grading_scale',
		];

		if ( null !== $row ) {
			$data['row'] = $row;
		}

		return new WP_Error( 'pressprimer_assignment_invalid_grading_scale', $message, $data );
	}
}
