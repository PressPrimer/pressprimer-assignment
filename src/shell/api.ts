/**
 * Loading the learner's data
 *
 * @package
 * @since 3.0.0
 */

import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useState } from '@wordpress/element';
import type { ApiError, SubmissionSummary } from './types';

interface ApiState< T > {
	/** The path that data or error is for. */
	path: string;
	data: T | null;
	error: ApiError | null;
}

/**
 * Load something, and again whenever its path changes.
 *
 * Throws a 403 while rendering, so the dashboard shows its message for one.
 *
 * @param path  Path to load.
 * @param fetch What loads it. Always pass the same function.
 * @return The data, which stays the last path's while the next one loads.
 */
export function useApi< T >(
	path: string,
	fetch: ( path: string ) => Promise< T > = fetchPath
) {
	const [ state, setState ] = useState< ApiState< T > >( {
		path: '',
		data: null,
		error: null,
	} );
	const [ attempt, setAttempt ] = useState( 0 );

	useEffect( () => {
		let active = true;

		fetch( path ).then(
			( data ) => active && setState( { path, data, error: null } ),
			( error ) => active && setState( { path, data: null, error } )
		);

		return () => {
			active = false;
		};
	}, [ path, attempt, fetch ] );

	const retry = useCallback( () => {
		setState( { path: '', data: null, error: null } );
		setAttempt( ( last ) => last + 1 );
	}, [] );

	if ( state.error?.data?.status === 403 ) {
		throw state.error;
	}

	return {
		data: state.data,
		error: state.error,
		failed: !! state.error,
		loading: state.path !== path,
		retry,
	};
}

function fetchPath< T >( path: string ): Promise< T > {
	return apiFetch( { path } );
}

let returnedThisVisit = 0;

/**
 * Load what Home shows.
 *
 * The server counts a submission as newly returned only once. The count stays
 * until the page reloads, also when the learner comes back from one of them.
 *
 * @param path Path to load.
 * @return Summary.
 */
export async function fetchSummary(
	path: string
): Promise< SubmissionSummary > {
	const summary = await fetchPath< SubmissionSummary >( path );
	returnedThisVisit += summary.returned_since;

	return { ...summary, returned_since: returnedThisVisit };
}
