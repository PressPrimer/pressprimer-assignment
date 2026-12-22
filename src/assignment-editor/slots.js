/**
 * Editor slots
 *
 * Add-ons put their own panels and tabs in the assignment editor:
 *
 *     window.PPA.editors.registerSlot( 'assignment.settings.card', {
 *         key: 'my-card',
 *         surfaces: [ 'admin', 'dashboard' ], // Default [ 'admin' ].
 *         Component: MyCard,
 *     } );
 *
 * The registry is on window.PPA.editors, so every bundle on the page shares
 * it. A slot registered late appears in editors that are already open.
 *
 * @package
 * @since 3.0.0
 */

import {
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from '@wordpress/element';
import { Form } from 'antd';

/** The slots, with the editor tab each one is on. An assignment.tab slot is its own tab. */
const SLOT_TABS = {
	'assignment.grading': 'settings',
	'assignment.settings.card': 'settings',
	'assignment.scheduling.card': 'scheduling',
	'assignment.tab': null,
};

/** The editor's own fields that a slot can lock, hide or explain. */
const LOCKABLE_FIELDS = [ 'max_points', 'passing_score', 'grading_guidelines' ];

const createRegistry = () => {
	const defs = new Map();
	const listeners = new Set();
	let version = 0;
	let nextSeq = 0;

	return {
		register( slotId, def ) {
			if (
				! Object.hasOwn( SLOT_TABS, slotId ) ||
				! def?.key ||
				! def.Component
			) {
				return false;
			}

			const id = `${ slotId }:${ def.key }`;
			version++;

			// The same key again replaces the slot, in its old place.
			defs.set( id, {
				...def,
				id,
				slotId,
				uid: `${ id }:${ version }`,
				tab: SLOT_TABS[ slotId ] || id,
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
		subscribe( listener ) {
			listeners.add( listener );
			return () => listeners.delete( listener );
		},
		getVersion: () => version,
	};
};

/**
 * Get the page's slot registry, creating it and registerSlot() on first use.
 *
 * @return {Object} Registry.
 */
export const getSlotRegistry = () => {
	window.PPA = window.PPA || {};
	window.PPA.editors = window.PPA.editors || {};
	const { editors } = window.PPA;

	if ( ! editors.slotRegistry ) {
		editors.slotRegistry = createRegistry();

		/**
		 * Add a panel or tab to the assignment editor.
		 *
		 * @param {string} slotId One of SLOT_TABS.
		 * @param {Object} def    { key, order, label, surfaces, capability, isVisible, Component }.
		 * @return {boolean} False when the slot ID is unknown, or the key or component is missing.
		 */
		editors.registerSlot = editors.slotRegistry.register;
	}

	return editors.slotRegistry;
};

/**
 * Check whether an add-on registered a slot, visible or not.
 *
 * @param {string} slotId  Slot ID.
 * @param {string} key     The slot's key.
 * @param {string} surface Where the editor runs.
 * @return {boolean} True when it did.
 */
export const hasSlot = ( slotId, key, surface ) =>
	getSlotRegistry()
		.list( slotId, surface )
		.some( ( def ) => def.key === key );

/**
 * Check a slot's capability. The server still guards the data itself.
 *
 * @param {string} capability Capability name, or empty for none.
 * @param {Object} site       The editor data's site flags.
 * @return {boolean} False for a capability the editor doesn't know.
 */
const hasCapability = ( capability, site ) => {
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

/**
 * Get the slots to show, in order. Re-renders when that changes.
 *
 * @param {string} slotId Slot ID.
 * @param {Object} editor Editor context.
 * @return {Object[]} Slot definitions.
 */
export const useVisibleSlots = ( slotId, editor ) => {
	const { data, site, surface, form, getValues } = editor;
	const registry = getSlotRegistry();
	useSyncExternalStore( registry.subscribe, registry.getVersion );

	const getVisible = () =>
		registry.list( slotId, surface ).filter( ( def ) => {
			if ( ! hasCapability( def.capability, site ) ) {
				return false;
			}

			try {
				return (
					! def.isVisible ||
					def.isVisible( { surface, data, values: getValues() } )
				);
			} catch ( error ) {
				return false;
			}
		} );

	// Only re-render for a form change that shows or hides a slot.
	Form.useWatch(
		() =>
			getVisible()
				.map( ( def ) => def.uid )
				.join(),
		{ form, preserve: true }
	);

	return getVisible();
};

/**
 * The editor's side of its slots: what they changed, what they do to the
 * editor's own fields, and their validators and after-save hooks.
 *
 * @param {Object}   form      Ant Design form instance.
 * @param {Function} getValues Returns every form value.
 * @param {Function} markDirty Marks the editor as having unsaved changes.
 * @return {Object} Host. Only fieldStates changes between renders.
 */
export const useSlotHost = ( form, getValues, markDirty ) => {
	// { [slot uid]: { [field]: { disabled, hidden, help } } }
	const [ statesBySlot, setStatesBySlot ] = useState( {} );
	const slots = useRef( new Map() );
	const setNames = useRef( new Set() );

	const host = useMemo( () => {
		const register = ( hooks, fn ) => {
			hooks.add( fn );
			return () => hooks.delete( fn );
		};

		const createSlot = ( def ) => {
			const slot = {
				def,
				changed: false,
				validators: new Set(),
				afterSave: new Set(),
			};

			const markChanged = () => {
				slot.changed = true;
				markDirty();
			};

			slot.api = {
				getValues,
				markChanged,
				useFieldValue: ( name ) => {
					const watched = Form.useWatch( name, {
						form,
						preserve: true,
					} );

					// Nothing is watched yet on the first render.
					return undefined === watched
						? form.getFieldValue( name )
						: watched;
				},
				setFieldValue: ( name, value ) => {
					if ( Object.is( form.getFieldValue( name ), value ) ) {
						return;
					}
					form.setFieldValue( name, value );
					setNames.current.add( name );
					markChanged();
				},
				setFieldState: ( name, state ) => {
					if ( LOCKABLE_FIELDS.includes( name ) ) {
						setStatesBySlot( ( states ) => ( {
							...states,
							[ def.uid ]: {
								...states[ def.uid ],
								[ name ]: state,
							},
						} ) );
					}
				},
				registerValidator: ( fn ) => register( slot.validators, fn ),
				registerAfterSave: ( fn ) => register( slot.afterSave, fn ),
			};

			return slot;
		};

		return {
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
				slot.validators.clear();
				slot.afterSave.clear();
				slot.changed = false;
				setStatesBySlot(
					( { [ def.uid ]: gone, ...states } ) => states
				);
			},

			/**
			 * Get the form values that slots set, which may have no field.
			 *
			 * @return {Object} Values by name.
			 */
			getSetValues: () =>
				Object.fromEntries(
					[ ...setNames.current ].map( ( name ) => [
						name,
						form.getFieldValue( name ),
					] )
				),

			/**
			 * Run the validators.
			 *
			 * @param {Object} context { entityId, isNew, values }.
			 * @return {Promise<Object[]>} Problems, as { message, tab }.
			 */
			async validate( context ) {
				const problems = [];

				for ( const { def, validators } of slots.current.values() ) {
					for ( const validator of validators ) {
						try {
							const problem = await validator( context );
							if ( problem ) {
								problems.push( {
									message: problem,
									tab: def.tab,
								} );
							}
						} catch ( error ) {
							// A broken validator must not make saving impossible.
						}
					}
				}

				return problems;
			},

			/**
			 * Run the after-save hooks.
			 *
			 * @param {Object} context { entityId, isNew, values, response }.
			 * @return {Promise<Object[]>} Failures, as { label, error }.
			 */
			async afterSave( context ) {
				const failures = await Promise.all(
					[ ...slots.current.values() ].map( async ( slot ) => {
						const { changed } = slot;
						slot.changed = false;

						const results = await Promise.allSettled(
							[ ...slot.afterSave ].map( async ( hook ) =>
								hook( { ...context, changed } )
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
	}, [ form, getValues, markDirty ] );

	// Several slots can act on one field: any of them can lock or hide it.
	const fieldStates = useMemo(
		() =>
			Object.fromEntries(
				LOCKABLE_FIELDS.map( ( name ) => {
					const states = Object.values( statesBySlot )
						.map( ( slotStates ) => slotStates[ name ] )
						.filter( Boolean );

					return [
						name,
						{
							disabled: states.some( ( s ) => s.disabled ),
							hidden: states.some( ( s ) => s.hidden ),
							help: states.find( ( s ) => s.help )?.help,
						},
					];
				} )
			),
		[ statesBySlot ]
	);

	return { host, fieldStates };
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
