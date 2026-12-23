/**
 * Lets add-ons register panels and document viewers before those have loaded
 *
 * Add-on scripts depend on this handle (ppa-registries). What they register
 * waits here until the screen's own script takes over.
 *
 * @package
 * @since 3.0.0
 */

( function () {
	window.PPA = window.PPA || {};

	[ 'editors', 'grading' ].forEach( function ( name ) {
		const screen = ( window.PPA[ name ] = window.PPA[ name ] || {} );

		if ( ! screen.registerSlot ) {
			screen.queuedSlots = [];
			screen.registerSlot = function ( slotId, def ) {
				screen.queuedSlots.push( [ slotId, def ] );
			};
		}
	} );

	const viewers = ( window.PPA.viewers = window.PPA.viewers || {} );

	if ( ! viewers.registerViewer ) {
		viewers.queuedViewers = [];
		viewers.registerViewer = function ( key, def ) {
			viewers.queuedViewers.push( [ key, def ] );
		};
	}
} )();
