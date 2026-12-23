/**
 * State that can also be read at once
 *
 * @package
 * @since 3.0.0
 */

import { useCallback, useRef, useState } from '@wordpress/element';

/**
 * useState(), with a getter that has a new value before the next render.
 *
 * @param {*} initial Initial value, or a function that returns it.
 * @return {Array} [ value, set, get ]. The functions are always the same.
 */
export const useRefState = ( initial ) => {
	const [ value, setValue ] = useState( initial );
	const latest = useRef( value );
	const get = useCallback( () => latest.current, [] );
	const set = useCallback( ( next ) => {
		latest.current = next;
		setValue( next );
	}, [] );

	return [ value, set, get ];
};
