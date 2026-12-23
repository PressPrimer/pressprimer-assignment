/**
 * Lets add-ons register editor and grading panels before those screens have loaded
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
} )();
