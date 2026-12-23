/**
 * Grading context
 *
 * What the grading and submission detail screens share with their parts.
 *
 * @package
 * @since 3.0.0
 */

import { createContext, useContext } from '@wordpress/element';

/**
 * surface:           'admin' or 'dashboard'.
 * nav:               Where the screen goes. See adminNav.js.
 * site:              { addons, userCan, isAdmin }.
 * restNonce:         For requests that don't go through apiFetch.
 * getPopupContainer: Returns the element popups belong in.
 * theme:             Ant Design's theme, on the dashboard.
 */
const GradingContext = createContext( {
	surface: 'admin',
	nav: null,
	site: null,
	restNonce: '',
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
