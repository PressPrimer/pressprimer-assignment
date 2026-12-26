/**
 * Results of a qualitative assignment, such as Competent
 *
 * @package
 * @since 3.0.0
 */

import { formatGrade } from '../shared/utils/grade';

/**
 * Get the results an assignment is graded with.
 *
 * @param {Object|null} assignment Assignment.
 * @return {Object[]|null} Results in order, or null when it's graded with points.
 */
export const getScale = ( assignment ) =>
	'qualitative' === assignment?.grading_type
		? assignment.grading_scale || []
		: null;

/**
 * Find a result by its key.
 *
 * @param {Object[]|null} scale Results.
 * @param {string|null}   key   Key.
 * @return {Object|null} { key, label, description, passing }.
 */
export const findResult = ( scale, key ) =>
	scale?.find( ( result ) => result.key === key ) || null;

/**
 * Get the result the screen shows.
 *
 * For a saved grade without changes, that's what was saved: the label of that
 * moment, and whether it passed. Otherwise it's what saving now would give.
 *
 * @param {Object}        args            Arguments.
 * @param {Object[]|null} args.scale      Results.
 * @param {string|null}   args.verdict    Key of the chosen result.
 * @param {boolean}       args.hasChanges Whether there are unsaved changes.
 * @param {boolean}       args.isReadOnly Whether the form can't be changed.
 * @param {Object}        args.submission Submission.
 * @return {Object|null} { label, passed }.
 */
export const getResultPreview = ( {
	scale,
	verdict,
	hasChanges,
	isReadOnly,
	submission,
} ) => {
	if ( submission.verdict_key && ( isReadOnly || ! hasChanges ) ) {
		return {
			label: formatGrade( submission ),
			passed: !! submission.passed,
		};
	}

	const result = findResult( scale, verdict );

	return result && { label: result.label, passed: result.passing };
};
