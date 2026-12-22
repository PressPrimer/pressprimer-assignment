/**
 * Registry of screens and Home cards
 *
 * Bundles can register before or after the dashboard appears; it re-renders
 * for late ones.
 *
 * @package
 * @since 3.0.0
 */

import { useSyncExternalStore } from '@wordpress/element';
import type { HomeCardComponent, ScreenComponent } from './types';

interface HomeCard {
	id: string;
	component: HomeCardComponent;
	order: number;
}

const screens = new Map< string, ScreenComponent >();
const homeCards = new Map< string, HomeCard >();
const listeners = new Set< () => void >();
let version = 0;

function changed(): void {
	version++;
	listeners.forEach( ( listener ) => listener() );
}

function subscribe( listener: () => void ): () => void {
	listeners.add( listener );
	return () => listeners.delete( listener );
}

/**
 * Register the component for a screen that PHP registered.
 *
 * @param id        Screen ID.
 * @param component Screen component.
 */
export function registerScreen( id: string, component: ScreenComponent ): void {
	if ( id && component ) {
		screens.set( id, component );
		changed();
	}
}

/**
 * Register a card for the Home screen.
 *
 * @param id            Card ID.
 * @param component     Card component.
 * @param options       Options.
 * @param options.order Position, lowest first. Default 10.
 */
export function registerHomeCard(
	id: string,
	component: HomeCardComponent,
	{ order = 10 }: { order?: number } = {}
): void {
	if ( id && component ) {
		homeCards.set( id, { id, component, order } );
		changed();
	}
}

export function getScreen( id: string ): ScreenComponent | undefined {
	return screens.get( id );
}

/**
 * Get the Home cards by order, then by when they registered.
 *
 * @return Home cards.
 */
export function getHomeCards(): HomeCard[] {
	return [ ...homeCards.values() ].sort( ( a, b ) => a.order - b.order );
}

/**
 * Re-render the calling component whenever something registers.
 */
export function useRegistry(): void {
	useSyncExternalStore( subscribe, () => version );
}
