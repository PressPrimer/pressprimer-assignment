/**
 * Grading slots
 *
 * Add-ons put their own panels in the grading and submission detail screens:
 *
 *     window.PPA.grading.registerSlot( 'grading.sidebar', {
 *         key: 'my-panel',
 *         surfaces: [ 'admin', 'dashboard' ], // Default [ 'admin' ].
 *         Component: MyPanel,
 *     } );
 *
 * @package
 * @since 3.0.0
 */

import {
	useEffect,
	useMemo,
	useRef,
	useSyncExternalStore,
} from '@wordpress/element';
import { getRegistry, hasCapability } from '../shared/slotRegistry';
import { useGradingContext } from './GradingContext';

/** The slots, with the view each one is in. */
const SLOT_VIEWS = {
	'grading.sidebar': 'grade',
	'grading.document.after': 'grade',
	'grading.feedback.tools': 'grade',
	'grading.header.actions': 'grade',
	'detail.sidebar': 'detail',
	'grading.queue.filters': 'queue',
};

/**
 * Get the page's grading slots, creating window.PPA.grading.registerSlot() on
 * first use.
 *
 * @return {Object} Registry.
 */
export const getGradingRegistry = () =>
	getRegistry( 'grading', ( slotId ) =>
		Object.hasOwn( SLOT_VIEWS, slotId )
			? { views: [ SLOT_VIEWS[ slotId ] ] }
			: null
	);

/**
 * Get a function that tells whether an add-on registered a slot, visible or
 * not. Re-renders when one is registered.
 *
 * @return {Function} Takes a slot ID and a key.
 */
export const useHasSlot = () => {
	const { surface } = useGradingContext();
	const registry = getGradingRegistry();
	useSyncExternalStore( registry.subscribe, registry.getVersion );

	return ( slotId, key ) => registry.has( slotId, key, surface );
};

/**
 * Get the panels to show in a slot, in order.
 *
 * @param {string} slotId  Slot ID.
 * @param {Object} context What isVisible() gets: { view, surface, data, submission, readOnly }.
 * @return {Object[]} Slot definitions.
 */
export const useVisibleSlots = ( slotId, context ) => {
	const { site } = useGradingContext();
	const registry = getGradingRegistry();
	useSyncExternalStore( registry.subscribe, registry.getVersion );

	return registry.list( slotId, context.surface ).filter( ( def ) => {
		if (
			! def.views.includes( context.view ) ||
			! hasCapability( def.capability, site )
		) {
			return false;
		}

		try {
			return ! def.isVisible || def.isVisible( context );
		} catch ( error ) {
			return false;
		}
	} );
};

/**
 * What panels offer each other, by name.
 *
 * @return {Object} { set, get, remove, subscribe, getNames }.
 */
const createServices = () => {
	const services = new Map();
	const listeners = new Set();
	const notify = () => listeners.forEach( ( listener ) => listener() );

	return {
		get: ( name ) => services.get( name )?.api ?? null,
		set( name, api, owner ) {
			services.set( name, { api, owner } );
			notify();
		},
		// Only its own: another panel may have taken the name over.
		remove( name, owner ) {
			if ( services.get( name )?.owner === owner ) {
				services.delete( name );
				notify();
			}
		},
		removeAll( owner ) {
			[ ...services.keys() ].forEach( ( name ) =>
				this.remove( name, owner )
			);
		},
		subscribe( listener ) {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
		getNames: () => [ ...services.keys() ].join(),
	};
};

/**
 * The screen's side of its slots: their save hooks, the data they send along,
 * and what they offer each other.
 *
 * @param {Object}   grade         The grade API. Always the same object.
 * @param {Function} onMarkChanged Marks the grade as having unsaved changes. Always the same function.
 * @return {Object} Host. Always the same object.
 */
export const useSlotHost = ( grade, onMarkChanged ) => {
	const slots = useRef( new Map() );

	const host = useMemo( () => {
		const services = createServices();
		const add = ( hooks, item ) => {
			hooks.add( item );
			return () => hooks.delete( item );
		};

		const createSlot = ( def ) => {
			const slot = {
				def,
				changed: false,
				beforeSave: new Set(),
				payloads: new Set(),
				afterSave: new Set(),
			};

			slot.api = {
				grade,
				services: {
					get: services.get,
					provide( name, api ) {
						services.set( name, api, slot );
						return () => services.remove( name, slot );
					},
				},
				markChanged() {
					slot.changed = true;
					onMarkChanged();
				},
				registerBeforeSave: ( fn ) => add( slot.beforeSave, fn ),
				registerSavePayload: ( key, fn ) =>
					add( slot.payloads, { key, fn } ),
				registerAfterSave: ( fn ) => add( slot.afterSave, fn ),
			};

			return slot;
		};

		const list = () => [ ...slots.current.values() ];

		return {
			services,

			/** The same services, for add-ons' document viewers. */
			viewerServices: {
				get: services.get,
				provide( name, api ) {
					const owner = {};
					services.set( name, api, owner );
					return () => services.remove( name, owner );
				},
			},

			/**
			 * Get the functions a slot's component receives.
			 *
			 * @param {Object} def Slot definition.
			 * @return {Object} The same object every time.
			 */
			getApi( def ) {
				if ( ! slots.current.has( def.uid ) ) {
					slots.current.set( def.uid, createSlot( def ) );
				}
				return slots.current.get( def.uid ).api;
			},

			/**
			 * Undo what a slot registered, when it goes away or crashes.
			 *
			 * @param {Object} def Slot definition.
			 */
			release( def ) {
				const slot = slots.current.get( def.uid );
				slot.beforeSave.clear();
				slot.payloads.clear();
				slot.afterSave.clear();
				slot.changed = false;
				services.removeAll( slot );
			},

			/**
			 * Run the before-save hooks, one after another. The first one that
			 * fails stops the save.
			 *
			 * @param {Function} getContext Returns { submissionId, status, score, verdict, feedback, regrade } as it is now.
			 */
			async beforeSave( getContext ) {
				for ( const { beforeSave } of list() ) {
					for ( const hook of beforeSave ) {
						await hook( getContext() );
					}
				}
			},

			/**
			 * Collect what the slots send with the grade.
			 *
			 * @param {Object} context As for beforeSave().
			 * @return {Promise<Object|undefined>} Data by key.
			 */
			async getExtras( context ) {
				const extras = {};

				for ( const { payloads } of list() ) {
					for ( const { key, fn } of payloads ) {
						const value = await fn( context );
						if ( undefined !== value ) {
							extras[ key ] = value;
						}
					}
				}

				return Object.keys( extras ).length ? extras : undefined;
			},

			/**
			 * Get the slots with changes this save includes. Changes from here
			 * on belong to the next save.
			 *
			 * @return {Set} Slots, for afterSave() or keepChanged().
			 */
			takeChanged() {
				const changed = new Set(
					list().filter( ( slot ) => slot.changed )
				);
				changed.forEach( ( slot ) => {
					slot.changed = false;
				} );
				return changed;
			},

			/**
			 * Put the changes back after a save that failed.
			 *
			 * @param {Set} changed From takeChanged().
			 */
			keepChanged( changed ) {
				changed.forEach( ( slot ) => {
					slot.changed = true;
				} );
			},

			/**
			 * Run the after-save hooks.
			 *
			 * @param {Object} context { submissionId, status, response, regrade }.
			 * @param {Set}    changed From takeChanged().
			 * @return {Promise<Object[]>} Failures, as { label, error }.
			 */
			async afterSave( context, changed ) {
				const failures = await Promise.all(
					list().map( async ( slot ) => {
						const results = await Promise.allSettled(
							[ ...slot.afterSave ].map( async ( hook ) =>
								hook( {
									...context,
									changed: changed.has( slot ),
								} )
							)
						);
						const failed = results.find(
							( { status } ) => 'rejected' === status
						);

						if ( ! failed ) {
							return null;
						}

						// So that the next save tries again.
						slot.changed = true;
						return { label: slot.def.label, error: failed.reason };
					} )
				);

				return failures.filter( Boolean );
			},
		};
	}, [ grade, onMarkChanged ] );

	// A panel can use another's service as soon as it's there.
	useSyncExternalStore( host.services.subscribe, host.services.getNames );

	return host;
};

/**
 * Release a slot when its component unmounts.
 *
 * @param {Object} host Slot host.
 * @param {Object} def  Slot definition.
 */
export const useSlotRelease = ( host, def ) => {
	useEffect( () => () => host.release( def ), [ host, def ] );
};
