/**
 * Makes what add-ons insert safe for the feedback editor
 *
 * @package
 * @since 3.0.0
 */

const UNSAFE_ELEMENTS =
	'script, style, link, meta, base, iframe, object, embed, form, svg, math, template, noscript';

const LINKS = [ 'http:', 'https:', 'mailto:' ];

const parse = ( html ) =>
	new window.DOMParser().parseFromString( html, 'text/html' );

/**
 * Turn plain text into paragraphs, one for each line.
 *
 * @param {string} text Text.
 * @return {string} HTML.
 */
export const textToHtml = ( text ) => {
	const { body } = parse( '' );

	String( text )
		.split( /\r\n|\r|\n/ )
		.filter( ( line ) => line.trim() )
		.forEach( ( line ) => {
			const paragraph = body.ownerDocument.createElement( 'p' );
			paragraph.textContent = line;
			body.append( paragraph );
		} );

	return body.innerHTML;
};

/**
 * Remove what could run or load something from HTML.
 *
 * The server cleans the feedback again when it's saved. This keeps the page
 * safe until then.
 *
 * @param {string} html HTML.
 * @return {string} HTML.
 */
export const sanitizeHtml = ( html ) => {
	// Nothing runs or loads in a parsed document.
	const { body } = parse( html );

	body.querySelectorAll( UNSAFE_ELEMENTS ).forEach( ( element ) =>
		element.remove()
	);
	body.querySelectorAll( '*' ).forEach( ( element ) => {
		[ ...element.attributes ].forEach( ( { name, value } ) => {
			const isLink = 'href' === name;

			if (
				! isLink &&
				! [ 'class', 'title', 'target', 'rel', 'colspan' ].includes(
					name
				)
			) {
				element.removeAttribute( name );
			} else if ( isLink ) {
				let protocol = '';
				try {
					protocol = new URL( value, document.baseURI ).protocol;
				} catch ( error ) {
					// Not an address.
				}

				if ( ! LINKS.includes( protocol ) ) {
					element.removeAttribute( name );
				}
			}
		} );
	} );

	return body.innerHTML;
};
