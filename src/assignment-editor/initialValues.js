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
 * Convert stored hours into whole days for the editor fields.
 *
 * The 2.2 policy stores durations in hours; the editor works in days.
 * Non-multiples of 24 (legacy data) round up so the stored window is
 * never presented shorter than it is.
 *
 * @param {number|string|null} hours Stored hour count.
 * @return {number|null} Whole days, or null when empty.
 */
const hoursToDays = ( hours ) => {
	const numeric = parseFloat( hours );
	if ( isNaN( numeric ) || numeric <= 0 ) {
		return null;
	}
	return Math.ceil( numeric / 24 );
};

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
	late_penalty_days: 7,
	late_penalty_percent: 10,
	late_penalty_basis: 'max_points',
	late_cutoff_enabled: false,
	late_cutoff_days: 7,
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
		max_points: parseFloat( assignmentData.max_points ) || 100,
		// A passing score of 0 is valid; only a missing value falls back.
		passing_score: Number.isFinite(
			parseFloat( assignmentData.passing_score )
		)
			? parseFloat( assignmentData.passing_score )
			: 60,
		allow_resubmission: allowResub,
		max_resubmissions: isNaN( maxResub ) ? 1 : maxResub,
		notification_email: assignmentData.notification_email || '',
		max_file_size: parseInt( assignmentData.max_file_size, 10 ) || 5242880,
		max_files: parseInt( assignmentData.max_files, 10 ) || 5,
		// Fallback list for legacy rows with no saved types —
		// deliberately excludes pptx (2.2): existing assignments
		// never gain a new allowed type from an update.
		allowed_file_types: normalizeFileTypes(
			assignmentData.allowed_file_types
		) || [
			'pdf',
			'docx',
			'txt',
			'rtf',
			'odt',
			'jpg',
			'jpeg',
			'png',
			'gif',
		],
		rubric_enabled: rubricEnabled,
		ai_auto_grade: aiAutoGrade,
	};

	// Late policy (2.2): map the stored config into the editor's
	// day-based fields. The penalty window doubles as the cutoff
	// ("late by up to X days, deduct Y%, closed after that").
	const schedule = assignmentData.late_penalty_schedule || null;
	const cutoffDays = hoursToDays( schedule ? schedule.cutoff_hours : null );

	fieldValues.due_at = assignmentData.due_at
		? dayjs( assignmentData.due_at )
		: null;
	fieldValues.late_policy = assignmentData.late_policy || 'accept';
	fieldValues.late_penalty_days = cutoffDays || 7;
	fieldValues.late_penalty_percent =
		schedule && schedule.penalty_percent !== null
			? parseFloat( schedule.penalty_percent )
			: 10;
	fieldValues.late_penalty_basis =
		schedule && schedule.basis === 'raw_score' ? 'raw_score' : 'max_points';
	fieldValues.late_cutoff_enabled = !! cutoffDays;
	fieldValues.late_cutoff_days = cutoffDays || 7;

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
	const values = getNewValues( data.defaults || {} );

	if ( data.id ) {
		return { ...values, ...getSavedValues( data ) };
	}

	return data.template
		? { ...values, ...getTemplateValues( data.template ) }
		: values;
};
