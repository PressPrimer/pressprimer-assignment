/**
 * Loads a file for a viewer
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useState } from '@wordpress/element';

/**
 * Fetch a file and turn it into what the viewer shows. Once: the document
 * panel makes a new viewer for another file.
 *
 * @param {Function} fetchFile From the viewer's props.
 * @param {Function} convert   Gets the response. Returns a promise of the content.
 * @return {Object} { content, error }, each null until it's there.
 */
export const useFileContent = ( fetchFile, convert ) => {
	const [ state, setState ] = useState( { content: null, error: null } );

	useEffect( () => {
		let isCurrent = true;

		fetchFile()
			.then( convert )
			.then(
				( content ) =>
					isCurrent && setState( { content, error: null } ),
				( error ) => isCurrent && setState( { content: null, error } )
			);

		return () => {
			isCurrent = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	return state;
};
