/**
 * Makes a learner's document safe to show
 *
 * The page it shows on belongs to a teacher who is logged in. Nothing in a
 * document may run code, load something from elsewhere or send anything.
 * Elements and attributes go, but text always stays: Assignment School's
 * annotations count characters.
 *
 * @package
 * @since 3.0.0
 */

import DOMPurify from 'dompurify';

/** What DOMPurify puts before IDs and names, so they can't be mistaken for the page's own. */
const ID_PREFIX = 'user-content-';

const LINKS = [ 'http:', 'https:', 'mailto:' ];

const CONFIG = {
	USE_PROFILES: { html: true, svg: true }, // Metafile pictures in RTF are SVG.
	SANITIZE_NAMED_PROPS: true,
	FORBID_TAGS: [
		'style',
		'form',
		'input',
		'button',
		'select',
		'option',
		'textarea',
		'audio',
		'video',
		'source',
		'track',
	],
	FORBID_ATTR: [ 'srcset', 'poster', 'background', 'action', 'ping' ],
};

const isLink = ( address ) => {
	try {
		// Without a base, so only complete addresses.
		return LINKS.includes( new URL( address ).protocol );
	} catch ( error ) {
		return false;
	}
};

const prefixId = ( id ) => ( id.startsWith( ID_PREFIX ) ? id : ID_PREFIX + id );

const isPicture = ( address ) => /^\s*data:image\//i.test( address );

/**
 * Decide about one attribute.
 *
 * @param {Element} node  Element.
 * @param {string}  name  Attribute name, in lower case.
 * @param {string}  value Attribute value.
 * @return {string|null} The value to keep, or null for none.
 */
const cleanAttribute = ( node, name, value ) => {
	if ( 'src' === name ) {
		return isPicture( value ) ? value : null;
	}

	if ( 'href' === name || 'xlink:href' === name ) {
		// Within the document, such as a footnote.
		if ( value.startsWith( '#' ) ) {
			return `#${ prefixId( value.slice( 1 ) ) }`;
		}

		return ( 'image' === node.localName ? isPicture : isLink )( value )
			? value
			: null;
	}

	if ( 'style' === name ) {
		return /url|image|src\s*\(|@|\\|fixed/i.test( value ) ? null : value;
	}

	// An SVG picture's reference to a part of itself, such as a clip path.
	if ( /url|\\/i.test( value ) && node.namespaceURI?.endsWith( '/svg' ) ) {
		const [ , id ] =
			value.match( /^\s*url\(\s*["']?#([\w-]+)["']?\s*\)\s*$/ ) || [];
		return id ? `url(#${ prefixId( id ) })` : null;
	}

	return value;
};

// Our own copy, so the hooks don't reach anyone else's.
const purifier = DOMPurify( window );

purifier.addHook( 'uponSanitizeAttribute', ( node, data ) => {
	const value = cleanAttribute( node, data.attrName, data.attrValue );

	if ( null === value ) {
		data.keepAttr = false;
	} else {
		data.attrValue = value;
	}
} );

purifier.addHook( 'afterSanitizeAttributes', ( node ) => {
	if ( isLink( node.getAttribute?.( 'href' ) ) ) {
		node.setAttribute( 'target', '_blank' );
		node.setAttribute( 'rel', 'noopener noreferrer' );
	}
} );

/**
 * Clean HTML.
 *
 * @param {string} html HTML.
 * @return {string} Safe HTML.
 */
export const sanitizeHtml = ( html ) => purifier.sanitize( html, CONFIG );

/**
 * Clean elements.
 *
 * @param {Node[]} nodes Elements that aren't in the page.
 * @return {Node[]} Safe ones.
 */
export const sanitizeNodes = ( nodes ) => {
	const holder = document.implementation
		.createHTMLDocument( '' )
		.createElement( 'div' );
	holder.append( ...nodes.filter( Boolean ) );
	holder.innerHTML = sanitizeHtml( holder.innerHTML );

	return [ ...holder.childNodes ];
};

/**
 * Follow a link within a document, such as a footnote, without changing the
 * page's address, which the dashboard uses for its own screens.
 *
 * @param {Event} event Click in the document.
 */
export const followInnerLink = ( event ) => {
	const link = event.target.closest( 'a[href^="#"]' );

	if ( link ) {
		event.preventDefault();
		event.currentTarget
			.querySelector(
				`#${ window.CSS.escape(
					link.getAttribute( 'href' ).slice( 1 )
				) }`
			)
			?.scrollIntoView();
	}
};
