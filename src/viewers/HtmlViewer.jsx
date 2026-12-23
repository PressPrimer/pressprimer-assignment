/**
 * Shows a document that was turned into HTML
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';
import LoadError from './LoadError';
import { followInnerLink, sanitizeHtml } from './sanitizeHtml';
import { Loading, Notice } from './ui';
import { useFileContent } from './useFileContent';

/**
 * HTML viewer
 *
 * @param {Object}   props           Component props.
 * @param {string}   props.type      File extension, for the class name.
 * @param {Function} props.fetchFile From the viewer's props.
 * @param {Function} props.fileUrl   From the viewer's props.
 * @param {Function} props.convert   Gets the file as an ArrayBuffer. Returns a promise of { html, isIncomplete }.
 */
const HtmlViewer = ( { type, fetchFile, fileUrl, convert } ) => {
	const { content, error } = useFileContent(
		fetchFile,
		async ( response ) => {
			const { html, isIncomplete } = await convert(
				await response.arrayBuffer()
			);
			return { html: sanitizeHtml( html ), isIncomplete };
		}
	);

	if ( error ) {
		return (
			<LoadError
				title={ __(
					'Could not preview document',
					'pressprimer-assignment'
				) }
				error={ error }
				fileUrl={ fileUrl }
			/>
		);
	}

	if ( ! content ) {
		return (
			<Loading
				label={ __( 'Loading document…', 'pressprimer-assignment' ) }
			/>
		);
	}

	return (
		<div className={ `ppa-${ type }-viewer` }>
			{ content.isIncomplete && (
				<Notice
					title={ __(
						'Some formatting may not be displayed correctly.',
						'pressprimer-assignment'
					) }
				/>
			) }
			{ /* Its links work with the keyboard: Enter clicks them. */ }
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
			<div
				className={ `ppa-viewer-page ppa-${ type }-content` }
				onClick={ followInnerLink }
				dangerouslySetInnerHTML={ { __html: content.html } }
			/>
		</div>
	);
};

export default HtmlViewer;
