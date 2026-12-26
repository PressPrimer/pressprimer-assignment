/**
 * What add-ons' panels can do with the grade
 *
 * @package
 * @since 3.0.0
 */

import { textToHtml } from '../shared/utils/feedbackHtml';
import { sanitizeHtml } from '../viewers/sanitizeHtml';
import { findResult } from './results';

let toldAboutScore = false;

/** Tell an add-on's developer, once, why their score does nothing. */
const explainScore = () => {
	if ( ! toldAboutScore ) {
		toldAboutScore = true;
		// eslint-disable-next-line no-console
		console.debug(
			'PressPrimer Assignment: grade.setScore() does nothing here, because this assignment is graded with results. Use grade.suggestVerdict().'
		);
	}
};

/**
 * Build the grade API.
 *
 * Its getters always have the latest values, also right after a setter. While
 * the form is read-only the setters do nothing.
 *
 * @param {Object}        form                  The form's side.
 * @param {Object[]|null} form.scale            Results to grade with, or null for points.
 * @param {Function}      form.getScore         Returns the score in the field.
 * @param {Function}      form.changeScore      Sets it as a change.
 * @param {Function}      form.getVerdict       Returns the chosen result's key.
 * @param {Function}      form.changeVerdict    Sets it as a change.
 * @param {Function}      form.changeSuggestion Sets or clears (null) what one source suggests.
 * @param {Function}      form.getFeedback      Returns the feedback HTML.
 * @param {Function}      form.changeFeedback   Sets it as a change.
 * @param {Function}      form.getSubmission    Returns the submission.
 * @param {Function}      form.isLocked         Returns whether the form is read-only.
 * @param {Function}      form.insertHtml       Inserts safe HTML in the feedback.
 * @return {Object} API.
 */
export const createGradeApi = ( {
	scale,
	getScore,
	changeScore,
	getVerdict,
	changeVerdict,
	changeSuggestion,
	getFeedback,
	changeFeedback,
	getSubmission,
	isLocked,
	insertHtml,
} ) => {
	const isReturned = () => getSubmission().status === 'returned';

	return {
		// The score before any late penalty, or null.
		getScore,
		setScore( value ) {
			if ( scale ) {
				explainScore();
				return;
			}

			const score =
				value === null || value === undefined ? null : Number( value );
			const current = getScore();

			// Setting the score it already has isn't a change. An add-on's
			// total can be off by binary noise.
			const isSame =
				score === null || current === null
					? score === current
					: Math.abs( score - current ) <= 0.001;

			if ( ! isLocked() && ! Number.isNaN( score ) && ! isSame ) {
				changeScore( score );
			}
		},
		// The key of the chosen result, or null. Always null for points.
		getVerdict,
		setVerdict( key ) {
			const verdict = key ?? null;

			if (
				! isLocked() &&
				verdict !== getVerdict() &&
				( null === verdict || findResult( scale, verdict ) )
			) {
				changeVerdict( verdict );
			}
		},

		/**
		 * Suggest a result, for the grader to use or not.
		 *
		 * @param {string|null} key    The result's key. Null, or one that isn't on the scale, clears the suggestion.
		 * @param {string}      source 'rubric', 'ai', or the name to show. Each source has one suggestion.
		 */
		suggestVerdict( key, source ) {
			if ( scale && source && ! isLocked() ) {
				changeSuggestion(
					source,
					findResult( scale, key )?.key || null
				);
			}
		},
		getFeedback,
		setFeedback( html ) {
			const feedback = sanitizeHtml( html || '' );

			if ( ! isLocked() && feedback !== getFeedback() ) {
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

			if ( ! isLocked() && html ) {
				insertHtml( html, at );
			}
		},
		// Whether the student has the grade. It can be changed even then, with
		// "Change grade": see readOnly.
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
	getVerdict: () => submission.verdict_key ?? null,
	setVerdict: noop,
	suggestVerdict: noop,
	getFeedback: () => submission.feedback || '',
	setFeedback: noop,
	insertFeedback: noop,
	isReturned: () => submission.status === 'returned',
} );
