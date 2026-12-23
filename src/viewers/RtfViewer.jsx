/**
 * RTF Viewer Component
 *
 * Renders RTF documents using rtf.js.
 *
 * @package
 * @since 1.0.0
 */

import HtmlViewer from './HtmlViewer';
import { getLibrary } from './libraries';

const convert = async ( arrayBuffer ) => {
	const RTFJS = await getLibrary( 'rtf' );
	const elements = await new RTFJS.Document( arrayBuffer, {} ).render();

	return {
		html: elements
			.map( ( element ) => element?.outerHTML ?? '' )
			.join( '' ),
	};
};

/**
 * RtfViewer component
 *
 * @param {Object} props Viewer props.
 * @return {JSX.Element} Rendered component.
 */
const RtfViewer = ( props ) => (
	<HtmlViewer { ...props } type="rtf" convert={ convert } />
);

export default RtfViewer;
