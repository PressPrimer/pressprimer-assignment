/**
 * Screen reader announcements
 *
 * @package
 * @since 3.0.0
 */

import { createElement, useEffect, useState } from '@wordpress/element';

let publish: ( message: string ) => void = () => {};

/**
 * Read a message out to screen reader users.
 *
 * @param message Message.
 */
export function announce( message: string ): void {
	publish( message );
}

/**
 * The live region announcements appear in.
 *
 * @return The region.
 */
export function Announcer() {
	const [ message, setMessage ] = useState( '' );

	useEffect( () => {
		// A repeated message is read again only if the text changes.
		publish = ( next ) =>
			setMessage( ( last ) =>
				last === next ? next + '\u00A0' : next
			);

		return () => {
			publish = () => {};
		};
	}, [] );

	return (
		<div className="screen-reader-text" role="status" aria-live="polite">
			{ message }
		</div>
	);
}
