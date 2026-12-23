/**
 * Turns what add-ons insert into HTML for the feedback editor
 *
 * @package
 * @since 3.0.0
 */

/**
 * Turn plain text into paragraphs, one for each line.
 *
 * @param {string} text Text.
 * @return {string} HTML.
 */
export const textToHtml = ( text ) => {
	const { body } = document.implementation.createHTMLDocument( '' );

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
