/**
 * Where the document viewers get a grader's files from
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

const request = ( file ) =>
	window.fetch( addQueryArgs( file.download_url, { purpose: 'view' } ), {
		credentials: 'same-origin',
		headers: { 'X-WP-Nonce': apiFetch.nonceMiddleware.nonce },
	} );

/**
 * Get the error code and message of a failed REST request.
 *
 * @param {Response} response Response.
 * @return {Promise<Object>} { code, message }, or an empty object.
 */
const readError = async ( response ) =>
	( await response.json().catch( () => null ) ) || {};

/**
 * Renew the nonce, for apiFetch too.
 *
 * @return {Promise<boolean>} Whether it worked. Not when signed out.
 */
const renewNonce = async () => {
	const response = await window.fetch( apiFetch.nonceEndpoint, {
		credentials: 'same-origin',
	} );

	if ( ! response.ok ) {
		return false;
	}

	apiFetch.nonceMiddleware.nonce = await response.text();
	return true;
};

/**
 * Fetch a file to show it.
 *
 * Not through apiFetch, which renews an expired nonce only for JSON.
 *
 * @param {Object} file File.
 * @return {Promise<Response>} Response. Rejects when the file isn't available.
 */
export const fetchFile = async ( file ) => {
	let response = await request( file );
	let error = response.ok ? null : await readError( response );

	if ( error?.code === 'rest_cookie_invalid_nonce' ) {
		if ( ! ( await renewNonce() ) ) {
			throw new Error(
				__(
					'You’ve been signed out. Sign in again in another tab, then come back here and reopen this file.',
					'pressprimer-assignment'
				)
			);
		}

		response = await request( file );
		error = response.ok ? null : await readError( response );
	}

	if ( error ) {
		throw new Error(
			error.message ||
				`HTTP ${ response.status }: ${ response.statusText }`
		);
	}

	return response;
};

/**
 * Get an address for a link to a file, with the nonce as it is now.
 *
 * Use purpose 'download' for every copy that leaves the page, also one that
 * opens in a tab (disposition 'inline'): add-ons watermark and log those.
 *
 * @param {Object} file                  File.
 * @param {Object} [options]             Options.
 * @param {string} [options.purpose]     'view' (default) or 'download'.
 * @param {string} [options.disposition] 'inline' or 'attachment', the default for a download.
 * @return {string} Address.
 */
export const fileUrl = (
	file,
	{
		purpose = 'view',
		disposition = 'download' === purpose ? 'attachment' : 'inline',
	} = {}
) =>
	addQueryArgs( file.download_url, {
		purpose,
		disposition,
		_wpnonce: apiFetch.nonceMiddleware.nonce,
	} );
