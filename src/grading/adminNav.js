/**
 * wp-admin navigation adapter for grading
 *
 * The grading and submission detail screens navigate only through a `nav`
 * adapter. This one goes to the wp-admin pages. On the front-end dashboard the
 * host supplies its own.
 *
 * @package
 * @since 3.0.0
 */

import { addQueryArgs } from '@wordpress/url';

/**
 * Read the queue's filters from a grading page's address.
 *
 * @param {string} search The address's query string.
 * @return {Object|undefined} { assignmentId, status, search, order }, each only if it's set. Undefined when the page wasn't opened from the queue.
 */
export const readQueueContext = ( search ) => {
	const params = new URLSearchParams( search );

	if (
		! [ ...params.keys() ].some( ( key ) => key.startsWith( 'queue_' ) )
	) {
		return undefined;
	}

	return {
		assignmentId:
			parseInt( params.get( 'queue_assignment' ), 10 ) || undefined,
		status: params.get( 'queue_status' ) || undefined,
		search: params.get( 'queue_search' ) || undefined,
		order: params.get( 'queue_order' ) || undefined,
	};
};

/**
 * Build the wp-admin navigation adapter.
 *
 * @param {string} adminUrl       The wp-admin address, with a trailing slash.
 * @param {Object} [queueContext] The filters the queue was opened with.
 * @return {Object} Adapter with queue, grade, detail, editAssignment, back, gradeUrl and editAssignmentUrl.
 */
export const createGradingAdminNav = ( adminUrl, queueContext ) => {
	// addQueryArgs leaves out what's undefined.
	const pageUrl = ( page, args ) =>
		addQueryArgs( `${ adminUrl }admin.php`, {
			page: `pressprimer-assignment-${ page }`,
			...args,
		} );
	const gradeUrl = ( submissionId, context = queueContext ) =>
		pageUrl( 'grading', {
			action: 'grade',
			submission: submissionId,
			// 0 for all of them: the page came from the queue.
			queue_assignment: context && ( context.assignmentId || 0 ),
			queue_status: context?.status,
			queue_search: context?.search,
			queue_order: context?.order,
		} );
	const editAssignmentUrl = ( assignmentId ) =>
		pageUrl( 'assignments', { action: 'edit', assignment: assignmentId } );
	const go = ( url ) => {
		window.location.href = url;
	};

	return {
		queue: ( context = queueContext ) =>
			go(
				pageUrl( 'grading', {
					assignment: context?.assignmentId,
					status: context?.status,
					s: context?.search,
					orderby: context?.order && 'submitted_at',
					order: context?.order,
				} )
			),
		grade: ( submissionId, options = {} ) => {
			const url = gradeUrl( submissionId, options.queueContext );

			if ( options.replace ) {
				window.location.replace( url );
			} else {
				go( url );
			}
		},
		detail: ( submissionId ) =>
			go(
				pageUrl( 'submissions', {
					action: 'view',
					submission: submissionId,
				} )
			),
		editAssignment: ( assignmentId ) =>
			go( editAssignmentUrl( assignmentId ) ),
		// From a submission's details, to the list of submissions.
		back: () => go( pageUrl( 'submissions' ) ),
		gradeUrl,
		editAssignmentUrl,
	};
};
