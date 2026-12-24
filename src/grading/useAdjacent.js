/**
 * The submissions before and after one in the grading queue
 *
 * @package
 * @since 3.0.0
 */

import { useCallback, useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

/**
 * Get a submission's neighbours in the queue it was opened from.
 *
 * @param {number} submissionId   Submission ID.
 * @param {number} assignmentId   Its assignment, whose queue counts without a context.
 * @param {Object} [queueContext] The queue's filters: { assignmentId, status, search, order, extra }. 'extra' has add-ons' own parameters.
 * @param {Object} [initial]      Neighbours that came with the page. Fetched when they're missing.
 * @return {Object} { prev, next, reload }. IDs are null until they're there. reload() returns a promise of new ones.
 */
export const useAdjacent = (
	submissionId,
	assignmentId,
	queueContext,
	initial
) => {
	const [ adjacent, setAdjacent ] = useState(
		initial || { prev: null, next: null }
	);

	const reload = useCallback( async () => {
		const filters = queueContext || { assignmentId };
		const response = await apiFetch( {
			path: addQueryArgs(
				`/ppa/v1/grading-queue/adjacent/${ submissionId }`,
				{
					...filters.extra,
					assignment_id: filters.assignmentId,
					status: filters.status,
					search: filters.search,
					order: filters.order?.toUpperCase(),
				}
			),
		} );

		setAdjacent( response );
		return response;
	}, [ submissionId, assignmentId, queueContext ] );

	useEffect( () => {
		// Without them, Prev and Next stay off.
		if ( ! initial ) {
			reload().catch( () => {} );
		}
		// Once: another submission is a new screen.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return { ...adjacent, reload };
};
