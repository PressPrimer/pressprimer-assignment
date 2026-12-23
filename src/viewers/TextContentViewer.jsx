/**
 * Text Content Viewer Component
 *
 * Displays text submissions (as opposed to file submissions).
 * Renders the HTML content submitted through the text editor
 * with word count and metadata.
 *
 * @package
 * @since 1.0.0
 */

import { useMemo } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { DownloadOutlined, FileTextOutlined } from '@ant-design/icons';
import { followInnerLink, sanitizeHtml } from './sanitizeHtml';
import { Button, Toolbar } from './ui';

/**
 * Turn HTML into plain text, with its paragraphs and line breaks.
 *
 * @param {string} html HTML.
 * @return {string} Text.
 */
const htmlToText = ( html ) =>
	new window.DOMParser()
		.parseFromString(
			html
				.replace( /<\/p>\s*<p[^>]*>/gi, '\n\n' )
				.replace( /<br\s*\/?>/gi, '\n' )
				.replace( /<\/(?:p|div|h[1-6]|li|blockquote)>/gi, '\n' )
				.replace( /<\/(?:ul|ol|table|tr)>/gi, '\n' ),
			'text/html'
		)
		.body.textContent.trim();

const download = ( html ) => {
	const url = URL.createObjectURL(
		new Blob( [ htmlToText( html ) ], { type: 'text/plain' } )
	);
	const link = document.createElement( 'a' );
	link.href = url;
	link.download = 'submission.txt';
	document.body.append( link );
	link.click();
	link.remove();
	URL.revokeObjectURL( url );
};

/**
 * TextContentViewer component
 *
 * @param {Object}      props           Viewer props.
 * @param {string}      props.content   HTML content of the text submission.
 * @param {number|null} props.wordCount Word count of the submission.
 * @return {JSX.Element} Rendered component.
 */
const TextContentViewer = ( { content, wordCount = null } ) => {
	const html = useMemo( () => sanitizeHtml( content ), [ content ] );

	return (
		<div className="ppa-text-content-viewer">
			<Toolbar
				info={
					<>
						<FileTextOutlined />{ ' ' }
						{ __( 'Text Submission', 'pressprimer-assignment' ) }
					</>
				}
			>
				{ null !== wordCount &&
					sprintf(
						/* translators: %s: number of words */
						_n(
							'%s word',
							'%s words',
							Number( wordCount ),
							'pressprimer-assignment'
						),
						Number( wordCount ).toLocaleString()
					) }
				<Button
					icon={ <DownloadOutlined /> }
					onClick={ () => download( html ) }
				>
					{ __( 'Download TXT', 'pressprimer-assignment' ) }
				</Button>
			</Toolbar>
			{ /* Its links work with the keyboard: Enter clicks them. */ }
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
			<div
				className="ppa-viewer-page ppa-text-content-body"
				onClick={ followInnerLink }
				dangerouslySetInnerHTML={ { __html: html } }
			/>
		</div>
	);
};

export default TextContentViewer;
