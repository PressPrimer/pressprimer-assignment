/**
 * What a save sends
 *
 * An update sends only the fields that changed, so it can't undo what someone
 * else saved since, or rewrite a stored value the form shows differently.
 *
 * @package
 * @since 3.0.0
 */

import { isQualitativeType } from './gradingScale';

/**
 * Get a late cutoff in hours, the way it's stored.
 *
 * @param {Object} values Form values.
 * @return {number} Hours.
 */
const getCutoffHours = ( values ) =>
	'days' === values.late_cutoff_unit
		? values.late_cutoff_value * 24
		: values.late_cutoff_value;

/**
 * Get the late policy's settings.
 *
 * @param {Object} values Form values.
 * @return {Object|null|undefined} Settings, null for none, or undefined to leave them alone.
 */
const getLateSchedule = ( values ) => {
	switch ( values.late_policy ) {
		case 'penalty':
			return {
				cutoff_hours: values.late_penalty_cutoff_enabled
					? getCutoffHours( values )
					: null,
				penalty_percent: values.late_penalty_percent,
				basis: values.late_penalty_basis,
			};

		case 'accept':
			return values.late_cutoff_enabled
				? { cutoff_hours: getCutoffHours( values ) }
				: null;

		default:
			// Late work is rejected. What's stored stays, for switching back.
			return undefined;
	}
};

/**
 * Get everything the form holds, as the REST route takes it.
 *
 * @param {Object}   values     Form values.
 * @param {number[]} categories Category and tag IDs.
 * @return {Object} Payload. Undefined fields are not sent.
 */
export const buildPayload = ( values, categories ) => {
	const {
		// Educator saves its rubric itself.
		rubric_enabled: rubricEnabled,
		late_cutoff_enabled: cutoffEnabled,
		late_penalty_cutoff_enabled: penaltyCutoffEnabled,
		late_cutoff_value: cutoffValue,
		late_cutoff_unit: cutoffUnit,
		late_penalty_percent: penaltyPercent,
		late_penalty_basis: penaltyBasis,
		...fields
	} = values;
	const isQualitative = isQualitativeType( values.grading_type );

	return {
		...fields,
		grading_scale: isQualitative ? values.grading_scale : null,
		// Hidden for a qualitative assignment, so they keep what's stored.
		max_points: isQualitative ? undefined : values.max_points,
		passing_score: isQualitative ? undefined : values.passing_score,
		due_at: values.due_at
			? values.due_at.format( 'YYYY-MM-DD HH:mm:ss' )
			: null,
		late_penalty_schedule: getLateSchedule( values ),
		allow_resubmission: values.allow_resubmission ? 1 : 0,
		// 0 means unlimited, so it must never stand for "off".
		max_resubmissions: values.allow_resubmission
			? values.max_resubmissions
			: undefined,
		ai_auto_grade: values.ai_auto_grade ? 1 : 0,
		categories,
	};
};

// The order of file types and categories means nothing. A scale's does, and is
// kept: its results are objects, which all sort as equal.
const serialize = ( value ) =>
	JSON.stringify( Array.isArray( value ) ? [ ...value ].sort() : value );

/**
 * Get the fields that changed.
 *
 * @param {Object} saved   Payload of what's stored.
 * @param {Object} current Payload of what's in the form.
 * @return {Object} The changed fields.
 */
export const getChanges = ( saved, current ) =>
	Object.fromEntries(
		Object.entries( current ).filter(
			( [ name, value ] ) =>
				undefined !== value &&
				serialize( value ) !== serialize( saved[ name ] )
		)
	);
