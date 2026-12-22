/**
 * Keeps a failing screen from taking the dashboard down with it
 *
 * @package
 * @since 3.0.0
 */

import { Component, createElement } from '@wordpress/element';
import type { ReactNode } from 'react';
import { LoadFailed, ScreenCrashed, ScreenForbidden } from './states';

/** An Error, or the object apiFetch rejects with. */
interface ScreenError {
	name?: string;
	code?: string;
	data?: { status?: number };
}

interface BoundaryState {
	failed: boolean;
	error: ScreenError | null;
}

export default class ErrorBoundary extends Component<
	{ children: ReactNode },
	BoundaryState
> {
	state: BoundaryState = { failed: false, error: null };

	static getDerivedStateFromError( error: ScreenError | null ) {
		return { failed: true, error };
	}

	render() {
		const { failed, error } = this.state;

		if ( ! failed ) {
			return this.props.children;
		}

		// An expired nonce is a 403 too, but the user's access hasn't changed.
		if (
			error?.data?.status === 403 &&
			error.code !== 'rest_cookie_invalid_nonce'
		) {
			return <ScreenForbidden />;
		}

		// A lazy chunk that failed stays failed until the page reloads.
		if ( error?.name === 'ChunkLoadError' ) {
			return <LoadFailed />;
		}

		return (
			<ScreenCrashed
				onRetry={ () =>
					this.setState( { failed: false, error: null } )
				}
			/>
		);
	}
}
