/**
 * Registries for add-ons' panels
 *
 * A registry is on window.PPA, so every bundle on the page shares it. A panel
 * registered late appears in screens that are already open.
 *
 * @package
 * @since 3.0.0
 */

const createRegistry = ( getDefaults ) => {
	const defs = new Map();
	const listeners = new Set();
	let version = 0;
	let nextSeq = 0;

	return {
		register( slotId, def ) {
			const id = `${ slotId }:${ def?.key }`;
			const defaults = getDefaults( slotId, id );

			if ( ! defaults || ! def?.key || ! def.Component ) {
				return false;
			}

			version++;

			// The same key again replaces the slot, in its old place.
			defs.set( id, {
				...defaults,
				...def,
				id,
				slotId,
				uid: `${ id }:${ version }`,
				order: Number.isFinite( def.order ) ? def.order : 10,
				surfaces: def.surfaces || [ 'admin' ],
				seq: defs.get( id )?.seq ?? nextSeq++,
			} );
			listeners.forEach( ( listener ) => listener() );
			return true;
		},
		list: ( slotId, surface ) =>
			[ ...defs.values() ]
				.filter(
					( def ) =>
						def.slotId === slotId &&
						def.surfaces.includes( surface )
				)
				.sort( ( a, b ) => a.order - b.order || a.seq - b.seq ),
		has: ( slotId, key, surface ) =>
			!! defs.get( `${ slotId }:${ key }` )?.surfaces.includes( surface ),
		subscribe( listener ) {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
		getVersion: () => version,
	};
};

/**
 * Get a screen's registry, creating it and registerSlot() on first use.
 *
 * @param {string}   name        The screen's key on window.PPA.
 * @param {Function} getDefaults Gets a slot ID and the panel's own ID. Returns the panel's default properties, or null when there's no such slot.
 * @return {Object} Registry.
 */
export const getRegistry = ( name, getDefaults ) => {
	window.PPA = window.PPA || {};
	window.PPA[ name ] = window.PPA[ name ] || {};
	const screen = window.PPA[ name ];

	if ( ! screen.slotRegistry ) {
		screen.slotRegistry = createRegistry( getDefaults );

		// Returns false when the slot ID is unknown, or the key or component
		// is missing.
		screen.registerSlot = screen.slotRegistry.register;

		// What add-ons registered before this script loaded.
		screen.queuedSlots?.forEach( ( slot ) =>
			screen.registerSlot( ...slot )
		);
	}

	return screen.slotRegistry;
};

/**
 * Check a slot's capability. The server still guards the data itself.
 *
 * @param {string} capability Capability name, or empty for none.
 * @param {Object} site       The screen data's site flags.
 * @return {boolean} False for a capability the screen doesn't know.
 */
export const hasCapability = ( capability, site ) => {
	if ( ! capability ) {
		return true;
	}

	if ( 'manage_options' === capability ) {
		return site.isAdmin;
	}

	return !! (
		site.userCan[ capability ] ||
		site.userCan[ capability.replace( /^pressprimer_assignment_/, '' ) ]
	);
};
