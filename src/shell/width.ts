/**
 * Dashboard width
 *
 * Themes often keep content in a narrow column (Twenty Twenty-Five: 645px).
 * 'wide' and 'full' size the dashboard against the window instead. It is
 * shifted from wherever the theme put it, so it lands in the same place
 * whether or not the theme widens aligned blocks itself.
 *
 * @package
 * @since 3.0.0
 */

import type { ShellWidth } from './types';

const GUTTER = 16;
const DEFAULT_WIDE = 1340;

/**
 * Get the theme's wide size in pixels.
 *
 * @return Pixels.
 */
function wideSize(): number {
	const value = window
		.getComputedStyle( document.documentElement )
		.getPropertyValue( '--wp--style--global--wide-size' )
		.trim();

	if ( ! value ) {
		return DEFAULT_WIDE;
	}

	// It can be any CSS length, clamp() included, so the browser resolves it.
	const probe = document.createElement( 'div' );
	probe.style.cssText = `position:absolute;visibility:hidden;width:${ value }`;
	document.body.appendChild( probe );
	const { width } = probe.getBoundingClientRect();
	probe.remove();

	return width || DEFAULT_WIDE;
}

/**
 * Size the dashboard, now and whenever the window or page changes.
 *
 * @param container The #ppa-shell element.
 * @param width     Width to fit.
 * @return Function that stops, and gives the theme's own size back.
 */
export function fitWidth(
	container: HTMLElement,
	width: ShellWidth
): () => void {
	if ( width === 'content' ) {
		return () => {};
	}

	const { style } = container;
	const limit = width === 'wide' ? wideSize() : Infinity;
	let offset = 0;
	let frame = 0;

	const fit = () => {
		frame = 0;

		// The window without its scroll bar.
		const available = document.documentElement.clientWidth;
		const target = Math.min( limit, available - 2 * GUTTER );

		style.setProperty( 'width', `${ target }px`, 'important' );

		const natural = container.getBoundingClientRect().left - offset;
		offset = Math.round( ( available - target ) / 2 - natural );
		style.setProperty( 'left', `${ offset }px` );
	};

	const schedule = () => {
		frame = frame || window.requestAnimationFrame( fit );
	};

	style.setProperty( 'max-width', 'none', 'important' );
	style.setProperty( 'margin-left', '0', 'important' );
	style.setProperty( 'margin-right', '0', 'important' );
	style.setProperty( 'left', '0' );
	fit();

	// The page's size also changes when a scroll bar appears.
	const observer = new window.ResizeObserver( schedule );
	observer.observe( document.documentElement );
	window.addEventListener( 'resize', schedule );

	return () => {
		observer.disconnect();
		window.removeEventListener( 'resize', schedule );
		window.cancelAnimationFrame( frame );
		[ 'width', 'max-width', 'margin-left', 'margin-right', 'left' ].forEach(
			( property ) => style.removeProperty( property )
		);
	};
}
