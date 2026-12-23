/**
 * Registry for add-ons' document viewers
 *
 *     window.PPA.viewers.registerViewer( 'my-viewer', {
 *         extensions: [ 'pdf', 'docx' ],    // '*' for every file, 'text' for text written in the editor.
 *         contexts: [ 'grading', 'detail' ], // The default. 'learner' is a learner's own work.
 *         surfaces: [ 'admin', 'dashboard' ], // Default [ 'admin' ]. Doesn't apply to 'learner'.
 *         order: 10,                         // The highest one that fits shows.
 *         Component: MyViewer,
 *     } );
 *
 * @package
 * @since 3.0.0
 */

import { useSyncExternalStore } from '@wordpress/element';

const createRegistry = () => {
	const defs = new Map();
	const listeners = new Set();
	let version = 0;

	return {
		register( key, def ) {
			if ( ! key || ! def?.Component || ! def.extensions?.length ) {
				return false;
			}

			version++;
			defs.set( key, {
				contexts: [ 'grading', 'detail' ],
				surfaces: [ 'admin' ],
				...def,
				order: Number.isFinite( def.order ) ? def.order : 10,
				uid: `${ key }:${ version }`,
			} );
			listeners.forEach( ( listener ) => listener() );
			return true;
		},
		find: ( type, context, surface ) =>
			[ ...defs.values() ]
				.filter(
					( { extensions, contexts, surfaces } ) =>
						( extensions.includes( type ) ||
							( 'text' !== type &&
								extensions.includes( '*' ) ) ) &&
						contexts.includes( context ) &&
						( 'learner' === context ||
							surfaces.includes( surface ) )
				)
				.sort( ( a, b ) => b.order - a.order )[ 0 ] || null,
		subscribe( listener ) {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
		getVersion: () => version,
	};
};

/**
 * Get the page's registry, creating it and registerViewer() on first use.
 *
 * @return {Object} Registry.
 */
export const getViewerRegistry = () => {
	const { viewers } = window.PPA;

	if ( ! viewers.registry ) {
		viewers.registry = createRegistry();

		// Returns false when the key, the extensions or the component is missing.
		viewers.registerViewer = viewers.registry.register;

		// What add-ons registered before this script loaded.
		viewers.queuedViewers.forEach( ( viewer ) =>
			viewers.registerViewer( ...viewer )
		);
	}

	return viewers.registry;
};

/**
 * Get the add-on viewer to show. Re-renders when one is registered.
 *
 * @param {string} type    File extension, or 'text'.
 * @param {string} context 'grading', 'detail' or 'learner'.
 * @param {string} surface 'admin' or 'dashboard'.
 * @return {Object|null} Viewer definition.
 */
export const useRegisteredViewer = ( type, context, surface ) => {
	const registry = getViewerRegistry();
	useSyncExternalStore( registry.subscribe, registry.getVersion );

	return registry.find( type, context, surface );
};
