/**
 * What add-ons and other screens use: window.PPA.viewers
 *
 * @package
 * @since 3.0.0
 */

import DocumentPanel from './DocumentPanel';
import { getLibrary } from './libraries';
import { getViewerRegistry } from './registry';
import { sanitizeHtml } from './sanitizeHtml';

/**
 * Put the viewers on window. Every script that contains them does.
 */
export const publishViewers = () => {
	// Creates registerViewer().
	getViewerRegistry();

	Object.assign( window.PPA.viewers, {
		version: 1,
		DocumentPanel,
		getLibrary,
		sanitizeHtml,
	} );
};
