/**
 * DOCX Viewer Component
 *
 * Renders DOCX documents using Mammoth.js.
 *
 * @package
 * @since 1.0.0
 */

import HtmlViewer from './HtmlViewer';
import { getLibrary } from './libraries';

const convert = async ( arrayBuffer ) => {
	const mammoth = await getLibrary( 'mammoth' );
	const { value, messages } = await mammoth.convertToHtml(
		{ arrayBuffer },
		{
			styleMap: [
				"p[style-name='Heading 1'] => h1:fresh",
				"p[style-name='Heading 2'] => h2:fresh",
				"p[style-name='Heading 3'] => h3:fresh",
			],
		}
	);

	return {
		html: value,
		isIncomplete: messages.some( ( { type } ) => type === 'warning' ),
	};
};

/**
 * DocxViewer component
 *
 * @param {Object} props Viewer props.
 * @return {JSX.Element} Rendered component.
 */
const DocxViewer = ( props ) => (
	<HtmlViewer { ...props } type="docx" convert={ convert } />
);

export default DocxViewer;
