/**
 * Dashboard entry point
 *
 * Creates window.PPA.shell, which add-on bundles register their screens with,
 * then starts the app in the element PressPrimer_Assignment_Shell renders.
 *
 * @package
 * @since 3.0.0
 */

import { createElement, createRoot } from '@wordpress/element';
import { announce } from './announcer';
import Section from './components/Section';
import { registerHomeCard, registerScreen } from './registry';
import { navigate, setNavigationGuard } from './router';
import Home from './screens/Home';
import MySubmissions from './screens/MySubmissions';
import ShellApp from './ShellApp';
import './style.css';
import { getPopupContainer, getTheme } from './theme';
import { fitWidth } from './width';

window.PPA = window.PPA || {};
window.PPA.shell = {
	version: 1,
	registerScreen,
	registerHomeCard,
	navigate,
	setNavigationGuard,
	announce,
	getTheme,
	getPopupContainer,
	components: { Section },
};

registerScreen( 'home', Home );
registerScreen( 'my-submissions', MySubmissions );

function start(): void {
	const container = document.getElementById( 'ppa-shell' );
	const boot = window.pressprimerAssignmentShellData;

	if ( ! container || ! boot ) {
		return;
	}

	if ( boot.serverView ) {
		fitWidth( container, boot.width );
		return;
	}

	createRoot( container ).render(
		<ShellApp boot={ boot } container={ container } />
	);
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', start );
} else {
	start();
}
