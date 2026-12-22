/**
 * Lets add-ons register editor panels before the editor has loaded
 *
 * Add-on scripts depend on this handle (ppa-registries). What they register
 * waits here until the editor's own script takes over.
 *
 * @package
 * @since 3.0.0
 */

( function () {
	window.PPA = window.PPA || {};
	window.PPA.editors = window.PPA.editors || {};

	const editors = window.PPA.editors;

	if ( ! editors.registerSlot ) {
		editors.queuedSlots = [];
		editors.registerSlot = function ( slotId, def ) {
			editors.queuedSlots.push( [ slotId, def ] );
		};
	}
} )();
