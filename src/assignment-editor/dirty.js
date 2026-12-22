/**
 * Unsaved-changes tracking
 *
 * Only the author's own edits count, not values the editor sets while loading.
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useMemo, useRef } from '@wordpress/element';

/**
 * Track whether the editor has unsaved changes.
 *
 * @param {Function} [onDirtyChange] Called with true or false when that changes.
 * @return {{markDirty: Function, markClean: Function, isDirty: Function}} Tracker. Always the same object.
 */
export const useDirtyTracker = ( onDirtyChange ) => {
	const dirty = useRef( false );
	const callback = useRef( onDirtyChange );

	useEffect( () => {
		callback.current = onDirtyChange;
	}, [ onDirtyChange ] );

	return useMemo( () => {
		const set = ( value ) => {
			if ( dirty.current !== value ) {
				dirty.current = value;
				callback.current?.( value );
			}
		};

		return {
			markDirty: () => set( true ),
			markClean: () => set( false ),
			isDirty: () => dirty.current,
		};
	}, [] );
};
