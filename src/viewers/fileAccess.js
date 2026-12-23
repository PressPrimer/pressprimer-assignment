/**
 * Where viewers get files from
 *
 * @package
 * @since 3.0.0
 */

/**
 * Add a query parameter to an address, which may have some already.
 *
 * @param {string} url   Address.
 * @param {string} param Parameter, as key=value.
 * @return {string} Address.
 */
const addParam = ( url, param ) =>
	url + ( url.includes( '?' ) ? '&' : '?' ) + param;

/**
 * Create a host's file functions for files the REST API describes.
 *
 * @param {string} restNonce Nonce.
 * @return {Object} { fetchFile, fileUrl }.
 */
export const createFileAccess = ( restNonce ) => ( {
	/**
	 * Fetch a file to show it.
	 *
	 * @param {Object} file File.
	 * @return {Promise<Response>} Response. Rejects when the file isn't available.
	 */
	async fetchFile( file ) {
		const response = await window.fetch( file.download_url, {
			credentials: 'same-origin',
			headers: { 'X-WP-Nonce': restNonce },
		} );

		if ( ! response.ok ) {
			throw new Error(
				`HTTP ${ response.status }: ${ response.statusText }`
			);
		}

		return response;
	},

	/**
	 * Get an address for a link to a file.
	 *
	 * @param {Object} file              File.
	 * @param {Object} [options]         Options.
	 * @param {string} [options.purpose] 'view' (default) or 'download'.
	 * @return {string} Address.
	 */
	fileUrl( file, { purpose = 'view' } = {} ) {
		const url =
			'download' === purpose
				? addParam( file.download_url, 'download=1' )
				: file.download_url;

		// A learner's own files have another nonce in their address.
		return ! restNonce || /[?&]pressprimer_assignment_nonce=/.test( url )
			? url
			: addParam( url, `_wpnonce=${ encodeURIComponent( restNonce ) }` );
	},
} );
