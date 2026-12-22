/**
 * Layout choices kept in this browser
 *
 * Storage can be blocked or full. The choice then lasts until the page reloads.
 *
 * @package
 * @since 3.0.0
 */

import { useState } from '@wordpress/element';

const PREFIX = 'pressprimer_assignment_shell_';
const SECTIONS = 'sections';

function read( key: string ): string | null {
	try {
		return window.localStorage.getItem( PREFIX + key );
	} catch {
		return null;
	}
}

function write( key: string, value: string ): void {
	try {
		window.localStorage.setItem( PREFIX + key, value );
	} catch {}
}

/**
 * Keep an on/off choice.
 *
 * @param key Name, without the prefix.
 * @return The choice, and a function that switches it.
 */
export function useStoredFlag( key: string ): [ boolean, () => void ] {
	const [ on, setOn ] = useState( () => read( key ) === '1' );

	return [
		on,
		() => {
			write( key, on ? '0' : '1' );
			setOn( ! on );
		},
	];
}

function readSections(): Record< string, boolean > {
	try {
		const sections = JSON.parse( read( SECTIONS ) ?? '' );
		return sections && typeof sections === 'object' ? sections : {};
	} catch {
		return {};
	}
}

/**
 * Keep whether a section is collapsed.
 *
 * @param key      'screenId:sectionId'.
 * @param fallback State until the user chooses one.
 * @return Whether it's collapsed, and a function that switches it.
 */
export function useStoredSection(
	key: string,
	fallback: boolean
): [ boolean, () => void ] {
	const [ collapsed, setCollapsed ] = useState( () => {
		const stored = readSections()[ key ];
		return typeof stored === 'boolean' ? stored : fallback;
	} );

	return [
		collapsed,
		() => {
			// Read again: another section may have changed since.
			write(
				SECTIONS,
				JSON.stringify( { ...readSections(), [ key ]: ! collapsed } )
			);
			setCollapsed( ! collapsed );
		},
	];
}
