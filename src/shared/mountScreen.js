/**
 * Puts a screen in an element of a page outside wp-admin
 *
 * @package
 * @since 3.0.0
 */

import { createRoot, useState } from '@wordpress/element';
import { ConfigProvider, message } from 'antd';
import { getPopupContainer, getTheme } from '../shell/theme';

/**
 * Get the unmount functions of the page's mounted screens, by element. On
 * window.PPA, because a host can show an editor and a grading screen, from
 * different scripts, in the same element.
 *
 * @return {WeakMap} Functions.
 */
const getMounted = () => {
	window.PPA.mountedScreens = window.PPA.mountedScreens || new WeakMap();

	return window.PPA.mountedScreens;
};

/**
 * Give Ant Design's messages the dashboard's look. They're outside the screens.
 */
export const setUpMessages = () => {
	ConfigProvider.config( {
		holderRender: ( children ) => (
			<ConfigProvider theme={ getTheme() }>{ children }</ConfigProvider>
		),
	} );

	message.config( {
		top: 50,
		duration: 10,
		maxCount: 3,
	} );
};

/**
 * The screen, with the page's theme and text direction
 *
 * @param {Object}   props           Component props.
 * @param {Element}  props.container The host's element.
 * @param {Function} props.render    Gets { theme, getPopupContainer }, returns the screen.
 */
const MountedScreen = ( { container, render } ) => {
	const [ look ] = useState( () => ( {
		theme: getTheme( container ),
		getPopupContainer: () => getPopupContainer( container ),
	} ) );
	const [ direction ] = useState(
		() => window.getComputedStyle( container ).direction
	);

	return (
		<ConfigProvider { ...look } direction={ direction }>
			{ render( look ) }
		</ConfigProvider>
	);
};

/**
 * Show a screen.
 *
 * @param {Element}  el       Element to fill. A screen already in it is replaced.
 * @param {Object}   options  The host's options. nav and onDirtyChange do nothing after unmounting.
 * @param {Object}   emptyNav Every nav method, for those the host doesn't have.
 * @param {Function} render   Gets the options and { theme, getPopupContainer }, returns the screen.
 * @return {Function} Removes the screen.
 */
export const mountScreen = ( el, options, emptyNav, render ) => {
	const mounted = getMounted();

	mounted.get( el )?.();

	const nav = { ...emptyNav, ...options.nav };
	const root = createRoot( el );
	let isMounted = true;

	const screenOptions = {
		surface: 'dashboard',
		...options,
		nav,
		// The host may have another screen, with its own changes, by then.
		onDirtyChange: ( isDirty ) =>
			isMounted && options.onDirtyChange?.( isDirty ),
	};

	root.render(
		<MountedScreen
			container={ el }
			render={ ( look ) => render( screenOptions, look ) }
		/>
	);

	const unmount = () => {
		// Only once: another screen may be in the element by now.
		if ( mounted.get( el ) === unmount ) {
			mounted.delete( el );
			isMounted = false;
			root.unmount();

			// A save that finishes now must not bring the user back here.
			Object.assign( nav, emptyNav );
		}
	};
	mounted.set( el, unmount );

	return unmount;
};
