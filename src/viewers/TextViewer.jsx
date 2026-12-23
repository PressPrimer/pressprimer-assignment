/**
 * Text Viewer Component
 *
 * Displays plain text files (TXT) by fetching the file
 * content and rendering it in a pre-formatted block.
 *
 * @package
 * @since 1.0.0
 */

import { __, _n, sprintf } from '@wordpress/i18n';
import LoadError from './LoadError';
import { Loading, Toolbar } from './ui';
import { useFileContent } from './useFileContent';

const convert = ( response ) => response.text();

const getInfo = ( text ) => {
	const lines = text.split( '\n' ).length;

	return (
		sprintf(
			/* translators: %d: number of lines */
			_n( '%d line', '%d lines', lines, 'pressprimer-assignment' ),
			lines
		) +
		' · ' +
		sprintf(
			/* translators: %d: number of characters */
			_n(
				'%d character',
				'%d characters',
				text.length,
				'pressprimer-assignment'
			),
			text.length
		)
	);
};

/**
 * TextViewer component
 *
 * @param {Object}   props           Viewer props.
 * @param {Function} props.fetchFile Fetches the file.
 * @param {Function} props.fileUrl   Gets an address for a link to the file.
 * @return {JSX.Element} Rendered component.
 */
const TextViewer = ( { fetchFile, fileUrl } ) => {
	const { content, error } = useFileContent( fetchFile, convert );

	if ( error ) {
		return (
			<LoadError
				title={ __(
					'Could not preview file',
					'pressprimer-assignment'
				) }
				error={ error }
				fileUrl={ fileUrl }
			/>
		);
	}

	if ( null === content ) {
		return (
			<Loading
				label={ __( 'Loading file…', 'pressprimer-assignment' ) }
			/>
		);
	}

	return (
		<div className="ppa-text-viewer">
			<Toolbar info={ getInfo( content ) } />
			<pre className="ppa-viewer-text">{ content }</pre>
		</div>
	);
};

export default TextViewer;
