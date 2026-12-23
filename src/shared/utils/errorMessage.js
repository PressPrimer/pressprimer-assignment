/**
 * What to tell the user when a request fails
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';

/**
 * Get the message for a failed request.
 *
 * @param {Object} error    Error from apiFetch.
 * @param {string} fallback Message for an error without one.
 * @return {string} Message.
 */
export const getErrorMessage = ( error, fallback ) => {
	// apiFetch renews an expired nonce itself, so this means signed out.
	// Signing in again anywhere in the browser is enough for the next try.
	if ( error.code === 'rest_cookie_invalid_nonce' ) {
		return __(
			'You’ve been signed out, so this wasn’t saved. Sign in again in another tab, then come back here and try again.',
			'pressprimer-assignment'
		);
	}

	return error.message || fallback;
};
