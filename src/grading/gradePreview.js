/**
 * What a score comes to
 *
 * The grader types the score before any late penalty. The server takes the
 * penalty off when the grade is saved.
 *
 * @package
 * @since 3.0.0
 */

/**
 * Get the score to edit, before any late penalty.
 *
 * Editing the final score instead would take the penalty off twice.
 *
 * @param {Object} submission Submission.
 * @return {number|null} Score.
 */
export const getRawScore = ( submission ) => {
	const raw = submission.late_penalty?.raw_score ?? submission.score;

	return raw === null ? null : parseFloat( raw );
};

/**
 * Work out the late deduction, as resolve_late_penalty() does in PHP.
 *
 * @param {number} score      Score before the penalty.
 * @param {Object} lateStatus { penalty_percent, basis }.
 * @param {number} maxPoints  The assignment's maximum.
 * @return {number} Points to take off.
 */
const getDeduction = ( score, lateStatus, maxPoints ) => {
	const base = lateStatus.basis === 'raw_score' ? score : maxPoints;
	const percent = parseFloat( lateStatus.penalty_percent ) || 0;

	// toFixed() drops binary noise, so 1.005 rounds as it does in PHP.
	return Math.min(
		Math.round( Number( ( base * percent ).toFixed( 6 ) ) ) / 100,
		score
	);
};

/**
 * Get the result the screen shows.
 *
 * For a saved grade without changes, that's what was saved: the maximum, the
 * pass mark's verdict and the penalty of that moment. Otherwise it's what
 * saving now would give.
 *
 * @param {Object}      args            Arguments.
 * @param {number|null} args.score      Score in the field.
 * @param {boolean}     args.hasChanges Whether there are unsaved changes.
 * @param {boolean}     args.isReadOnly Whether the form can't be changed.
 * @param {Object}      args.submission Submission.
 * @param {Object}      args.assignment Assignment.
 * @param {Object|null} args.lateStatus The penalty that applies on saving, if any.
 * @return {Object} { maxPoints, isValid, finalScore, passed, late }. `late` is null or { ...penalty, isSaved }.
 */
export const getGradePreview = ( {
	score,
	hasChanges,
	isReadOnly,
	submission,
	assignment,
	lateStatus,
} ) => {
	const saved = submission.late_penalty;
	const showsSaved =
		isReadOnly ||
		( ! hasChanges &&
			submission.score !== null &&
			// The penalty was turned on after grading: show what it will do.
			( saved || ! lateStatus ) );

	if ( showsSaved ) {
		const maxPoints =
			submission.max_points_at_grading ?? assignment.max_points;

		return {
			maxPoints,
			isValid: submission.score !== null,
			finalScore: submission.score,
			passed:
				submission.passed ??
				submission.score >= assignment.passing_score,
			late: saved ? { ...saved, isSaved: true } : null,
		};
	}

	const maxPoints = assignment.max_points;
	const isValid = score !== null && score >= 0 && score <= maxPoints;
	const deduction =
		lateStatus && isValid
			? getDeduction( score, lateStatus, maxPoints )
			: 0;
	const finalScore = isValid
		? Math.round( ( score - deduction ) * 100 ) / 100
		: null;

	return {
		maxPoints,
		isValid,
		finalScore,
		passed: isValid && finalScore >= assignment.passing_score,
		late: lateStatus
			? {
					...lateStatus,
					deduction,
					final_score: finalScore,
					isSaved: false,
			  }
			: null,
	};
};
