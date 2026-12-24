/**
 * Which parts of the grading screen are open
 *
 * Kept in this browser. When storage is blocked or full, the choice lasts until
 * the screen closes.
 *
 * @package
 * @since 3.0.0
 */

import { useState } from '@wordpress/element';

const STORAGE_KEY = 'pressprimer_assignment_grading_layout';
const DEFAULTS = { focus: false, document: true, grading: true };

const read = () => {
	const layout = { ...DEFAULTS };

	try {
		const stored = JSON.parse( window.localStorage.getItem( STORAGE_KEY ) );

		Object.keys( DEFAULTS ).forEach( ( key ) => {
			if ( 'boolean' === typeof stored?.[ key ] ) {
				layout[ key ] = stored[ key ];
			}
		} );
	} catch {}

	return layout;
};

/**
 * Keep the grading screen's layout.
 *
 * @param {boolean} canCollapse Whether the screen has the buttons that close a panel.
 * @return {Object} { focus, document, grading, toggleFocus, toggle }: whether only the document shows, whether each panel is open, and the functions that switch them.
 */
export const useGradingLayout = ( canCollapse ) => {
	const [ layout, setLayout ] = useState( read );

	const change = ( changes ) => {
		const next = { ...layout, ...changes };

		setLayout( next );
		try {
			window.localStorage.setItem( STORAGE_KEY, JSON.stringify( next ) );
		} catch {}
	};

	const isOpen = {
		focus: layout.focus,
		document: layout.focus || ! canCollapse || layout.document,
		grading: ! layout.focus && ( ! canCollapse || layout.grading ),
	};

	return {
		...isOpen,
		toggleFocus: () =>
			change( {
				focus: ! layout.focus,
				// "Show grading panel" shows it, even if it was closed before.
				grading: true,
			} ),
		toggle: ( panel ) =>
			change( { focus: false, [ panel ]: ! isOpen[ panel ] } ),
	};
};
