/**
 * Events other scripts on the page can listen for, on document
 *
 * @package
 * @since 3.0.0
 */

const emit = ( name, detail ) =>
	document.dispatchEvent( new CustomEvent( name, { detail } ) );

/**
 * Announce a saved grade, and that it was returned when it was.
 *
 * Changing a grade the student already has doesn't return it again.
 *
 * @param {{submissionId: number, status: string, surface: string, regrade: boolean}} detail Event detail.
 */
export const emitGradeSaved = ( detail ) => {
	emit( 'ppa-grade-saved', detail );

	if ( 'returned' === detail.status && ! detail.regrade ) {
		emit( 'ppa-submission-returned', {
			submissionId: detail.submissionId,
			surface: detail.surface,
		} );
	}
};

/**
 * Announce a deleted submission.
 *
 * @param {{submissionId: number, surface: string}} detail Event detail.
 */
export const emitSubmissionDeleted = ( detail ) =>
	emit( 'ppa-submission-deleted', detail );
