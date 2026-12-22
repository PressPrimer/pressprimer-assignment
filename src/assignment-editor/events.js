/**
 * Editor events
 *
 * Fired on document after the server confirms, and before the editor goes
 * anywhere. The setup tour and add-ons listen for them.
 *
 * @package
 * @since 3.0.0
 */

const emit = ( target, name, detail ) =>
	target.dispatchEvent( new CustomEvent( name, { detail } ) );

/**
 * Announce a save.
 *
 * @param {{assignmentId: number, isNew: boolean, status: string, surface: string}} detail Event detail.
 */
export const emitSaved = ( detail ) => {
	emit( document, 'ppa-assignment-saved', detail );

	// The 2.x event, for one more release.
	if ( 'admin' === detail.surface ) {
		emit( window, 'ppa:assignment-saved', {
			id: detail.assignmentId,
			status: detail.status,
		} );
	}
};

/**
 * Announce a copy.
 *
 * @param {{sourceId: number, assignmentId: number, surface: string}} detail Event detail.
 */
export const emitDuplicated = ( detail ) =>
	emit( document, 'ppa-assignment-duplicated', detail );
