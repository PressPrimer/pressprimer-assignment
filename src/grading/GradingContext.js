/**
 * Grading context
 *
 * What the grading, submission detail and learner screens share with their
 * parts and with the document viewers, which read no page globals.
 *
 * @package
 * @since 3.0.0
 */

import { createContext, useContext } from '@wordpress/element';

/**
 * surface:           'admin', 'dashboard' or 'learner'.
 * nav:               Where the screen goes. See adminNav.js.
 * site:              { addons, userCan, isAdmin }.
 * restNonce:         For requests that don't go through apiFetch.
 * buildUrl:          Address of the plugin's build folder, for PDF.js's worker.
 * getPopupContainer: Returns the element popups belong in.
 * theme:             Ant Design's theme, on the dashboard.
 */
const GradingContext = createContext( {
	surface: 'admin',
	nav: null,
	site: null,
	restNonce: '',
	buildUrl: '',
	getPopupContainer: () => document.body,
	theme: undefined,
} );

export const GradingProvider = GradingContext.Provider;

/**
 * Read the grading context.
 *
 * @return {Object} Context.
 */
export const useGradingContext = () => useContext( GradingContext );
