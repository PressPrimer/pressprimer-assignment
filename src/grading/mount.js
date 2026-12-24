/**
 * Puts a grading screen in a page's element
 *
 * @package
 * @since 3.0.0
 */

import GradingScreen from '../grading-interface/components/GradingScreen';
import SubmissionDetail from '../submission-detail/components/SubmissionDetail';
import { mountScreen } from '../shared/mountScreen';
import GradingQueue from './queue/GradingQueue';

/** What a host's nav doesn't have does nothing. */
const EMPTY_NAV = {
	queue: () => {},
	grade: () => {},
	detail: () => {},
	editAssignment: () => {},
	back: () => {},
	gradeUrl: () => '',
	editAssignmentUrl: () => '',
};

const VIEWS = {
	grade: GradingScreen,
	detail: SubmissionDetail,
	queue: GradingQueue,
};

/**
 * Show a grading screen.
 *
 * To show another submission, or other filters, mount again in the same
 * element. The screens ask for that through nav.
 *
 * @param {Element}  el                      Element to fill. A screen already in it is replaced.
 * @param {Object}   options                 Options.
 * @param {string}   options.view            'grade', 'detail' or 'queue'.
 * @param {number}   [options.submissionId]  Submission ID, for 'grade' and 'detail'.
 * @param {Object}   [options.queueContext]  The queue's filters: { assignmentId, status, search, order, page, extra }. Pass 'grade' the ones nav.grade() got, so that Prev and Next follow them.
 * @param {string}   [options.surface]       Default 'dashboard'.
 * @param {Object}   [options.nav]           Where the screens go: queue, grade, detail, editAssignment, back, gradeUrl and editAssignmentUrl.
 * @param {Function} [options.onSaved]       Called with { submissionId, status, response } after a grade is saved.
 * @param {Function} [options.onDeleted]     Called with { submissionId } after 'detail' deletes its submission. Without it, nav.back() is.
 * @param {Function} [options.onError]       Called with { status, code } when the screen can't be opened. It then shows nothing.
 * @param {Function} [options.onDirtyChange] Called with true or false when unsaved changes appear or go.
 * @return {Function} Removes the screen.
 */
export const mount = ( el, options ) => {
	if ( ! Object.hasOwn( VIEWS, options.view ) ) {
		throw new TypeError( `Unknown grading view: ${ options.view }` );
	}

	const Screen = VIEWS[ options.view ];

	return mountScreen(
		el,
		options,
		EMPTY_NAV,
		( { view, ...screenOptions }, look ) => (
			<Screen { ...screenOptions } { ...look } />
		)
	);
};
