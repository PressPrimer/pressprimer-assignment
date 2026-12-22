/**
 * The 2.x add-on contracts, in wp-admin only
 *
 * Add-ons put panels and callbacks in window arrays, and their panels read
 * the assignment from the localized data. Everything here is read when it's
 * needed, because an add-on's script can load after the editor's.
 *
 * @package
 * @since 3.0.0
 */

const readArray = ( surface, name ) =>
	'admin' === surface && Array.isArray( window[ name ] )
		? window[ name ]
		: [];

/**
 * Get the panels for the Settings tab.
 *
 * @param {string} surface Where the editor runs.
 * @return {Function[]} Components that take no props.
 */
export const getLegacySettingsPanels = ( surface ) =>
	readArray( surface, 'PPAEditorSettingsAddons' );

/**
 * Get the panels for the Scheduling tab.
 *
 * @param {string} surface Where the editor runs.
 * @return {Function[]} Components that take no props.
 */
export const getLegacySchedulingPanels = ( surface ) =>
	readArray( surface, 'PPAEditorSchedulingAddons' );

/**
 * Get the callbacks to run after a save.
 *
 * @param {string} surface Where the editor runs.
 * @return {Function[]} Callbacks that take { id, values }.
 */
export const getLegacyAfterSave = ( surface ) =>
	readArray( surface, 'PPAEditorAfterSave' ).filter(
		( callback ) => 'function' === typeof callback
	);

/**
 * Get Educator's rubric editor.
 *
 * @param {string} surface Where the editor runs.
 * @return {Function|null} Component, or null without Educator.
 */
export const getLegacyRubricEditor = ( surface ) =>
	( 'admin' === surface && window.PPAERubricEditor ) || null;

/**
 * Tell the panels the ID of an assignment that was just created.
 *
 * @param {string} surface Where the editor runs.
 * @param {number} id      Assignment ID.
 */
export const setLegacyAssignmentId = ( surface, id ) => {
	if ( 'admin' === surface && window.pressprimerAssignmentEditorData ) {
		window.pressprimerAssignmentEditorData.id = id;
	}
};
