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
import { registerHomeCard, registerScreen } from './registry';
import { navigate, setNavigationGuard } from './router';
import ShellApp from './ShellApp';
import './style.css';

window.PPA = window.PPA || {};
window.PPA.shell = {
	version: 1,
	registerScreen,
	registerHomeCard,
	navigate,
	setNavigationGuard,
	announce,
};

function start(): void {
	const container = document.getElementById( 'ppa-shell' );
	const boot = window.pressprimerAssignmentShellData;

	if ( container && boot && ! boot.serverView ) {
		createRoot( container ).render( <ShellApp boot={ boot } /> );
	}
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', start );
} else {
	start();
}
