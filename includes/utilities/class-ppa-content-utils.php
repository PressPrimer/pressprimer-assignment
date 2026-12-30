<?php
/**
 * Content rendering utilities
 *
 * Small helpers for cleaning up rich text content before it is
 * rendered to the page.
 *
 * @package PressPrimer_Assignment
 * @subpackage Utilities
 * @since 2.1.0
 */

// Prevent direct access.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Content utilities.
 *
 * Static utility class. All members are static — do not instantiate.
 *
 * @since 2.1.0
 */
class PressPrimer_Assignment_Content_Utils {

	/**
	 * Format a points value for display.
	 *
	 * Whole numbers show without decimals ("8"), fractional values keep
	 * up to two ("7.5", "7.25"), so a 7.5 score is never shown as 8.
	 *
	 * @since 2.2.5
	 *
	 * @param float|int|string|null $value Points value.
	 * @return string Localized number.
	 */
	public static function format_points( $value ) {
		$value = round( (float) $value, 2 );

		if ( 0.0 === fmod( $value, 1 ) ) {
			return number_format_i18n( $value, 0 );
		}

		// Two decimals, then drop a trailing zero: 7.50 → 7.5.
		$formatted = number_format_i18n( $value, 2 );
		$decimal   = isset( $GLOBALS['wp_locale'] ) ? $GLOBALS['wp_locale']->number_format['decimal_point'] : '.';

		if ( '' !== $decimal && false !== strpos( $formatted, $decimal ) ) {
			$formatted = rtrim( $formatted, '0' );
		}

		return $formatted;
	}

	/**
	 * Format a submission's grade for display.
	 *
	 * The result's label for a qualitative grade ("Competent"), otherwise the
	 * score out of the maximum it was graded with ("85 / 100").
	 *
	 * @since 3.0.0
	 *
	 * @param object      $submission Submission, or a row with score, max_points_at_grading, verdict_key and verdict_label.
	 * @param object|null $assignment Assignment, or a row with max_points. Only used when the submission doesn't
	 *                                have the maximum it was graded with (graded before 2.1).
	 * @return string Plain text, not escaped. Empty when there's no grade.
	 */
	public static function format_grade( $submission, $assignment = null ) {
		if ( ! empty( $submission->verdict_key ) ) {
			return ! empty( $submission->verdict_label ) ? $submission->verdict_label : $submission->verdict_key;
		}

		if ( ! isset( $submission->score ) ) {
			return '';
		}

		$score = self::format_points( $submission->score );
		$max   = isset( $submission->max_points_at_grading ) ? $submission->max_points_at_grading : null;

		if ( null === $max && isset( $assignment->max_points ) ) {
			$max = $assignment->max_points;
		}

		if ( null === $max ) {
			return $score;
		}

		/* translators: 1: points earned, 2: maximum points */
		return sprintf( __( '%1$s / %2$s', 'pressprimer-assignment' ), $score, self::format_points( $max ) );
	}

	/**
	 * Strip trailing empty paragraphs from rich text content.
	 *
	 * TinyMCE inserts a trailing `<p></p>` (variants: `<p>&nbsp;</p>`,
	 * `<p><br></p>`) when the user hits Enter at the end of their content.
	 * That renders as a visible blank line on the frontend, which is rarely
	 * what the author intended. This trims those trailing empties off the
	 * tail of the string while leaving meaningful empty paragraphs in the
	 * middle of the document untouched.
	 *
	 * Safe on plain-text input (no `<p>` tags = no match = returns input
	 * unchanged) and on already-clean HTML.
	 *
	 * @since 2.1.0
	 *
	 * @param string $html Rich text HTML (or plain text).
	 * @return string The input with trailing empty paragraphs removed.
	 */
	public static function strip_trailing_empty_paragraphs( $html ) {
		if ( ! is_string( $html ) || '' === $html ) {
			return $html;
		}

		// Trailing tail patterns we strip:
		// - empty <p> tag (with whitespace, &nbsp;, or <br> as the only content)
		// - lone <br> outside any paragraph
		// Loop because content like "<p></p><p>&nbsp;</p>" stacks two empties
		// and a single regex pass would only catch the outermost.
		//
		// "Empty content" alternation includes:
		// - \s (PCRE whitespace: space, tab, CR, LF, FF)
		// - \xc2\xa0 (UTF-8 byte sequence for U+00A0, non-breaking space —
		// TinyMCE serializes the &nbsp; entity as the literal character)
		// - &nbsp;, &#160;, &#xa0; (entity forms, in case any consumer
		// re-encodes)
		// - <br> / <br /> (line break with or without slash)
		$pattern = '~(?:<p[^>]*>(?:\s|\xc2\xa0|&nbsp;|&\#(?:160|x[aA]0);|<br\s*/?>)*</p>|<br\s*/?>)\s*$~i';

		$html  = rtrim( $html );
		$guard = 10; // hard ceiling on iterations.
		while ( $guard-- > 0 && preg_match( $pattern, $html ) ) {
			$next = preg_replace( $pattern, '', $html );
			if ( null === $next || $next === $html ) {
				break;
			}
			$html = rtrim( $next );
		}

		return $html;
	}

	/**
	 * Protect what a learner wrote from WordPress's later passes over a page.
	 *
	 * After a block has rendered, the_content still runs shortcodes and changes
	 * quotes and dashes in its output. Without this, a learner could run any of
	 * the site's shortcodes, and a saved draft would come back changed.
	 *
	 * @since 3.0.0
	 *
	 * @param string $html HTML with a learner's content.
	 * @return string The same HTML, with square brackets as entities.
	 */
	public static function protect_learner_content( $html ) {
		if ( ! has_filter( 'no_texturize_tags', [ __CLASS__, 'keep_textareas' ] ) ) {
			add_filter( 'no_texturize_tags', [ __CLASS__, 'keep_textareas' ] );
		}

		// In hexadecimal: do_shortcode() turns '&#91;' back into '[', wp_kses()
		// turns '&#091;' into '&#91;', and some lessons go through both twice.
		return str_replace( [ '[', ']' ], [ '&#x5B;', '&#x5D;' ], $html );
	}

	/**
	 * Leave text fields out of WordPress's typographic changes.
	 *
	 * @since 3.0.0
	 *
	 * @param string[] $tags Tags whose content stays as it is.
	 * @return string[] Tags.
	 */
	public static function keep_textareas( $tags ) {
		$tags[] = 'textarea';

		return $tags;
	}

	/**
	 * Whether the_content is running for something other than the page body.
	 *
	 * WordPress builds automatic excerpts by running the_content, and SEO and
	 * social plugins (Jetpack, Yoast, …) do that in <head> or the footer to
	 * produce meta descriptions. LMS integrations that render an assignment
	 * once per page must skip these passes — otherwise the assignment lands
	 * in a hidden meta tag and the visible lesson body gets nothing.
	 *
	 * @since 2.2.3
	 *
	 * @return bool True when the current the_content call is not the body.
	 */
	public static function is_non_body_content_pass() {
		return doing_filter( 'get_the_excerpt' )
			|| doing_action( 'wp_head' )
			|| doing_action( 'wp_footer' )
			|| is_feed();
	}

	/**
	 * Get when one of the site's days starts or ends, in UTC
	 *
	 * For comparing the dates people pick with stored times.
	 *
	 * @since 3.0.0
	 *
	 * @param mixed $date Date, YYYY-MM-DD. The time of a longer one is ignored.
	 * @param bool  $end  The day's last second instead of its first.
	 * @return string|null MySQL datetime in UTC, or null when it's empty or not a date.
	 */
	public static function site_day_to_utc( $date, $end = false ) {
		$timestamp = is_string( $date ) && '' !== $date ? strtotime( $date ) : false;

		if ( false === $timestamp ) {
			return null;
		}

		return get_gmt_from_date( gmdate( 'Y-m-d', $timestamp ) . ( $end ? ' 23:59:59' : ' 00:00:00' ) );
	}
}
