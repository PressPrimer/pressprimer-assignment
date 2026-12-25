/**
 * The editor's starting values
 *
 * They're worked out before the form renders, so add-on panels see them as
 * soon as they mount.
 *
 * @package
 * @since 3.0.0
 */

import dayjs from 'dayjs';

/**
 * Get the late cutoff fields for a stored cutoff.
 *
 * Whole days show as days, and anything else as hours, so the form always
 * shows exactly what's stored.
 *
 * @param {number|null} hours Stored hours.
 * @return {Object} Form values.
 */
const getCutoffValues = ( hours ) =>
	hours % 24
		? { late_cutoff_value: hours, late_cutoff_unit: 'hours' }
		: { late_cutoff_value: hours / 24 || 7, late_cutoff_unit: 'days' };

/**
 * Coerce the incoming allowed-file-types value to an array (or null).
 *
 * The data layer must deliver an array, but a JSON string here is
 * treacherous: a checkbox group fed a string renders correct-looking
 * boxes (substring matching), then the first toggle spreads the string
 * into characters and wipes the selection. Never pass a string through.
 *
 * @param {*} value Raw value from the localized editor data.
 * @return {Array|null} Extension array, or null so the caller's default applies.
 */
const normalizeFileTypes = ( value ) => {
	if ( Array.isArray( value ) ) {
		return value;
	}
	if ( typeof value === 'string' && '' !== value ) {
		try {
			const parsed = JSON.parse( value );
			return Array.isArray( parsed ) ? parsed : null;
		} catch ( e ) {
			return null;
		}
	}
	return null;
};

/**
 * Values for a new assignment.
 *
 * @param {Object} defaults Defaults from the plugin's settings.
 * @return {Object} Form values.
 */
const getNewValues = ( defaults ) => ( {
	title: '',
	description: '',
	instructions: '',
	grading_guidelines: '',
	// New assignments default to Published: needing to
	// remember the status switch was a stumbling block.
	// Nothing exists until the user saves, and Draft
	// stays one click away.
	status: 'published',
	theme: 'default',
	submission_type: 'file',
	grading_type: 'points',
	max_points: 100,
	passing_score: Number.isFinite( parseFloat( defaults.passing_score ) )
		? parseFloat( defaults.passing_score )
		: 60,
	allow_resubmission: false,
	max_resubmissions: 1,
	notification_email: '',
	max_file_size: defaults.max_file_size || 5242880,
	max_files: defaults.max_files || 5,
	allowed_file_types: [
		'pdf',
		'docx',
		'pptx',
		'txt',
		'rtf',
		'odt',
		'jpg',
		'jpeg',
		'png',
		'gif',
	],
	rubric_enabled: false,
	ai_auto_grade: false,
	due_at: null,
	late_policy: 'accept',
	late_penalty_percent: 10,
	late_penalty_basis: 'max_points',
	late_penalty_cutoff_enabled: true,
	late_cutoff_enabled: false,
	late_cutoff_value: 7,
	late_cutoff_unit: 'days',
} );

/**
 * Values for a saved assignment.
 *
 * @param {Object} assignmentData Editor data.
 * @return {Object} Form values.
 */
const getSavedValues = ( assignmentData ) => {
	// wp_localize_script converts all values to strings,
	// so parse numeric/boolean fields explicitly.
	const allowResub = parseInt( assignmentData.allow_resubmission, 10 ) === 1;
	const maxResub = parseInt( assignmentData.max_resubmissions, 10 );

	const rubricEnabled = parseInt( assignmentData.rubric_enabled, 10 ) === 1;

	const aiAutoGrade = parseInt( assignmentData.ai_auto_grade, 10 ) === 1;

	const fieldValues = {
		title: assignmentData.title || '',
		description: assignmentData.description || '',
		instructions: assignmentData.instructions || '',
		grading_guidelines: assignmentData.grading_guidelines || '',
		status: assignmentData.status || 'draft',
		theme: assignmentData.theme || 'default',
		submission_type: assignmentData.submission_type || 'file',
		grading_type: assignmentData.grading_type || 'points',
		max_points: parseFloat( assignmentData.max_points ) || 100,
		// A passing score of 0 is valid; only a missing value falls back.
		passing_score: Number.isFinite(
			parseFloat( assignmentData.passing_score )
		)
			? parseFloat( assignmentData.passing_score )
			: 60,
		allow_resubmission: allowResub,
		// Before 3.0, turning resubmission off stored 0, which means
		// unlimited. Nobody chose that, so turning it back on starts at 1.
		max_resubmissions: allowResub ? maxResub : maxResub || 1,
		notification_email: assignmentData.notification_email || '',
		max_file_size: parseInt( assignmentData.max_file_size, 10 ) || 5242880,
		max_files: parseInt( assignmentData.max_files, 10 ) || 5,
		// Old assignments may have no list stored. Show the one that uploads
		// are checked against, so that saving never adds a type.
		allowed_file_types:
			normalizeFileTypes( assignmentData.allowed_file_types ) ||
			assignmentData.allowed_file_types_effective,
		rubric_enabled: rubricEnabled,
		ai_auto_grade: aiAutoGrade,
	};

	fieldValues.due_at = assignmentData.due_at
		? dayjs( assignmentData.due_at )
		: null;
	fieldValues.late_policy = assignmentData.late_policy || 'accept';

	const schedule = assignmentData.late_penalty_schedule;

	if ( schedule ) {
		const hasCutoff = null !== schedule.cutoff_hours;

		Object.assign( fieldValues, getCutoffValues( schedule.cutoff_hours ), {
			late_cutoff_enabled: hasCutoff,
			late_penalty_cutoff_enabled: hasCutoff,
			late_penalty_percent: schedule.penalty_percent ?? 10,
			late_penalty_basis: schedule.basis,
		} );
	}

	return fieldValues;
};

/**
 * Values from a setup-tour template.
 *
 * @param {Object} template Template.
 * @return {Object} Form values. Only the ones the template has.
 */
const getTemplateValues = ( template ) => {
	// Guided-tour template prefill (new assignments only): the
	// sanitized pack hydrates the real form, so rich text renders
	// in the actual editor. Only fields the pack provides are set
	// — the tour's "blank" pack carries just status=published, so
	// the publish stop is a single Save click. No draft exists
	// until the user saves.
	const templateValues = {};

	if ( template.title ) {
		templateValues.title = template.title;
	}
	if ( template.description ) {
		templateValues.description = template.description;
	}
	if ( template.instructions ) {
		templateValues.instructions = template.instructions;
	}
	if ( template.grading_guidelines ) {
		templateValues.grading_guidelines = template.grading_guidelines;
	}
	if ( template.max_points ) {
		templateValues.max_points = parseFloat( template.max_points ) || 100;
	}
	if ( template.passing_score ) {
		templateValues.passing_score =
			parseFloat( template.passing_score ) || 60;
	}
	if ( template.submission_type ) {
		templateValues.submission_type = template.submission_type;
	}
	if (
		Array.isArray( template.allowed_file_types ) &&
		template.allowed_file_types.length
	) {
		templateValues.allowed_file_types = template.allowed_file_types;
	}
	if ( template.status ) {
		templateValues.status = template.status;
	}

	return templateValues;
};

/**
 * Get the form's starting values.
 *
 * @param {Object} data Editor data.
 * @return {Object} Form values.
 */
export const getInitialValues = ( data ) => {
	const values = {
		...getNewValues( data.defaults || {} ),
		// What choosing Qualitative starts with. Not sent for points.
		grading_scale: data.grading_scale?.length
			? data.grading_scale
			: data.grading_presets[ 0 ].scale,
	};

	if ( data.id ) {
		return { ...values, ...getSavedValues( data ) };
	}

	return data.template
		? { ...values, ...getTemplateValues( data.template ) }
		: values;
};
