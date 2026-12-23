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
import { getRegistry, hasCapability } from '../shared/slotRegistry';

/** The slots, with the editor tab each one is on. An assignment.tab slot is its own tab. */
const SLOT_TABS = {
	'assignment.grading': 'settings',
	'assignment.settings.card': 'settings',
	'assignment.scheduling.card': 'scheduling',
	'assignment.tab': null,
};

/** The editor's own fields that a slot can lock, hide or explain. */
const LOCKABLE_FIELDS = [ 'max_points', 'passing_score', 'grading_guidelines' ];

/**
 * Get the page's slot registry, creating it and registerSlot() on first use.
 *
 * @return {Object} Registry.
 */
export const getSlotRegistry = () =>
	getRegistry( 'editors', ( slotId, id ) =>
		Object.hasOwn( SLOT_TABS, slotId )
			? { tab: SLOT_TABS[ slotId ] || id }
			: null
	);

/**
 * Check whether an add-on registered a slot, visible or not.
 *
 * @param {string} slotId  Slot ID.
 * @param {string} key     The slot's key.
 * @param {string} surface Where the editor runs.
 * @return {boolean} True when it did.
 */
export const hasSlot = ( slotId, key, surface ) =>
	getSlotRegistry().has( slotId, key, surface );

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
