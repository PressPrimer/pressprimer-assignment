/**
 * What add-ons' panels can do with the grade
 *
 * @package
 * @since 3.0.0
 */

import { textToHtml } from '../shared/utils/feedbackHtml';
import { sanitizeHtml } from '../viewers/sanitizeHtml';

/**
 * Build the grade API.
 *
 * Its getters always have the latest values, also right after a setter. On a
 * returned submission the setters do nothing.
 *
 * @param {Object}   form                The form's side.
 * @param {Function} form.getScore       Returns the score in the field.
 * @param {Function} form.changeScore    Sets it as a change.
 * @param {Function} form.getFeedback    Returns the feedback HTML.
 * @param {Function} form.changeFeedback Sets it as a change.
 * @param {Function} form.getSubmission  Returns the submission.
 * @param {Function} form.insertHtml     Inserts safe HTML in the feedback.
 * @return {Object} API.
 */
export const createGradeApi = ( {
	getScore,
	changeScore,
	getFeedback,
	changeFeedback,
	getSubmission,
	insertHtml,
} ) => {
	const isReturned = () => getSubmission().status === 'returned';

	return {
		// The score before any late penalty, or null.
		getScore,
		setScore( value ) {
			const score =
				value === null || value === undefined ? null : Number( value );
			const current = getScore();

			// Setting the score it already has isn't a change. An add-on's
			// total can be off by binary noise.
			const isSame =
				score === null || current === null
					? score === current
					: Math.abs( score - current ) <= 0.001;

			if ( ! isReturned() && ! Number.isNaN( score ) && ! isSame ) {
				changeScore( score );
			}
		},
		getFeedback,
		setFeedback( html ) {
			const feedback = sanitizeHtml( html || '' );

			if ( ! isReturned() && feedback !== getFeedback() ) {
				changeFeedback( feedback );
			}
		},

		/**
		 * Insert something in the feedback.
		 *
		 * @param {string} content          What to insert. Each line of text becomes a paragraph.
		 * @param {Object} [options]        Options.
		 * @param {string} [options.format] 'text' (default) or 'html'.
		 * @param {string} [options.at]     'cursor' (default) or 'end'.
		 */
		insertFeedback( content, { format = 'text', at = 'cursor' } = {} ) {
			const html = ( 'html' === format ? sanitizeHtml : textToHtml )(
				content || ''
			);

			if ( ! isReturned() && html ) {
				insertHtml( html, at );
			}
		},
		isReturned,
	};
};

const noop = () => {};

/**
 * Build the grade API for a screen that only shows the grade.
 *
 * @param {Object} submission Submission.
 * @return {Object} API whose setters do nothing.
 */
export const createReadOnlyGrade = ( submission ) => ( {
	getScore: () => submission.score,
	setScore: noop,
	getFeedback: () => submission.feedback || '',
	setFeedback: noop,
	insertFeedback: noop,
	isReturned: () => submission.status === 'returned',
} );
