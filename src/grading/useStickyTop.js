/**
 * Keeps the grading panel clear of a theme's fixed header
 *
 * @package
 * @since 3.0.0
 */

import { useEffect } from '@wordpress/element';

/**
 * Measure what stays at the top of the window: the admin bar, and a theme's
 * header if it's fixed.
 *
 * @param {Element} screen The grading screen.
 * @return {number} Pixels.
 */
const getStickyTop = ( screen ) => {
	const doc = screen.ownerDocument;
	const view = doc.defaultView;
	const shell = screen.closest( '.ppa-shell' ) || screen;
	const { left, width } = screen.getBoundingClientRect();
	const isBar = ( element ) =>
		! shell.contains( element ) &&
		! element.contains( shell ) &&
		[ 'fixed', 'sticky' ].includes(
			view.getComputedStyle( element ).position
		) &&
		// Not a dialog or an overlay.
		element.getBoundingClientRect().height < view.innerHeight / 3;
	let top = 0;

	// Bars can be under each other, and a header can float a little lower.
	for ( let i = 0; i < 3; i++ ) {
		const bottoms = [ 1, 24 ]
			.flatMap( ( y ) =>
				doc.elementsFromPoint( left + width / 2, top + y )
			)
			.filter( isBar )
			.map( ( element ) => element.getBoundingClientRect().bottom );
		const bottom = Math.max( top, ...bottoms );

		if ( bottom === top ) {
			break;
		}
		top = bottom;
	}

	return Math.round( top );
};

/**
 * Set --ppa-sticky-top on the grading screen, now and when the page scrolls or
 * changes size. wp-admin's is in assets/css/grading.css.
 *
 * @param {Object} ref     Ref to the screen's element.
 * @param {string} surface 'admin' or 'dashboard'.
 */
export const useStickyTop = ( ref, surface ) => {
	useEffect( () => {
		if ( 'admin' === surface ) {
			return;
		}

		const screen = ref.current;
		let frame = 0;

		const measure = () => {
			frame = 0;
			screen.style.setProperty(
				'--ppa-sticky-top',
				`${ getStickyTop( screen ) }px`
			);
		};
		const schedule = () => {
			frame = frame || window.requestAnimationFrame( measure );
		};

		measure();
		window.addEventListener( 'scroll', schedule, { passive: true } );
		window.addEventListener( 'resize', schedule );

		return () => {
			window.removeEventListener( 'scroll', schedule );
			window.removeEventListener( 'resize', schedule );
			window.cancelAnimationFrame( frame );
		};
	}, [ ref, surface ] );
};
