/**
 * Hash router
 *
 * Routes are `#/screen-id/sub/path`. Any other hash, such as a theme's
 * "Skip to content" link, isn't a route and leaves the screen as it is.
 *
 * @package
 * @since 3.0.0
 */

import { useSyncExternalStore } from '@wordpress/element';
import type {
	NavigateOptions,
	NavigationAttempt,
	NavigationGuard,
} from './types';

const listeners = new Set< () => void >();
let guard: NavigationGuard | null = null;
/** A route navigate() already asked the guard about. */
let clearedRoute: string | null = null;
/** The route on screen, without '#/'. Empty for the default screen. */
let currentRoute = readRoute() ?? '';

/**
 * Read the route from the address.
 *
 * @return The route, or null when the hash isn't one.
 */
function readRoute(): string | null {
	const { hash } = window.location;

	if ( hash === '' ) {
		return '';
	}

	return hash.startsWith( '#/' ) ? hash.slice( 2 ) : null;
}

function show( route: string ): void {
	currentRoute = route;
	listeners.forEach( ( listener ) => listener() );
}

/**
 * Put a route in the address without a new history entry.
 *
 * @param route Route.
 */
function replaceAddress( route: string ): void {
	const { pathname, search } = window.location;

	window.history.replaceState(
		window.history.state,
		'',
		pathname + search + ( route ? '#/' + route : '' )
	);
}

function guardAllows(
	to: string,
	reason: NavigationAttempt[ 'reason' ]
): boolean {
	return ! guard || guard( { to, from: currentRoute, reason } ) !== false;
}

window.addEventListener( 'hashchange', () => {
	const route = readRoute();

	if ( route === null ) {
		return;
	}

	const cleared = route === clearedRoute;
	clearedRoute = null;

	if (
		! cleared &&
		route !== currentRoute &&
		! guardAllows( route, 'history' )
	) {
		replaceAddress( currentRoute );
		return;
	}

	show( route );
} );

window.addEventListener( 'beforeunload', ( event ) => {
	if ( ! guardAllows( currentRoute, 'unload' ) ) {
		event.preventDefault();
		// Older browsers need this to show the prompt.
		event.returnValue = '';
	}
} );

/**
 * Go to a route.
 *
 * @param route           Route, with or without '#/'. Empty for the default screen.
 * @param options         Options.
 * @param options.replace Replace the current history entry.
 * @param options.force   Don't ask the navigation guard.
 * @return False when the guard refused.
 */
export function navigate(
	route: string,
	{ replace = false, force = false }: NavigateOptions = {}
): boolean {
	const to = route.replace( /^#?\/?/, '' );

	if ( ! force && to !== currentRoute && ! guardAllows( to, 'navigate' ) ) {
		return false;
	}

	if ( replace ) {
		replaceAddress( to );
		show( readRoute() ?? '' );
		return true;
	}

	const before = window.location.hash;
	window.location.hash = '#/' + to;

	// Read back, because the browser may have encoded it. The hashchange that
	// follows then skips the guard.
	if ( window.location.hash !== before ) {
		clearedRoute = readRoute();
	}

	return true;
}

/**
 * Set the navigation guard, replacing any other.
 *
 * @param fn Guard, or null to clear it.
 */
export function setNavigationGuard( fn: NavigationGuard | null ): void {
	guard = fn;
}

/**
 * Get the current route, re-rendering the calling component when it changes.
 *
 * @return Route, without '#/'.
 */
export function useRoute(): string {
	return useSyncExternalStore(
		( listener ) => {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
		() => currentRoute
	);
}
