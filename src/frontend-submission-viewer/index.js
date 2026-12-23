/**
 * Submission viewer on the assignment page
 *
 * Shows a learner the document they submitted inside the "Your Submission"
 * card, with what add-ons show in it, such as School's annotations. The
 * viewers come from the ppa-viewers script.
 *
 * @since 2.1.0
 */

import { createRoot } from '@wordpress/element';
import { createFileAccess } from '../viewers/fileAccess';

document.addEventListener( 'DOMContentLoaded', () => {
	const root = document.getElementById(
		'ppa-frontend-submission-viewer-root'
	);
	if ( ! root ) {
		return;
	}

	const { DocumentPanel } = window.PPA.viewers;
	const data = window.pressprimerAssignmentFrontendSubmission || {};

	createRoot( root ).render(
		<DocumentPanel
			{ ...createFileAccess( data.restNonce || '' ) }
			files={ data.files }
			textContent={ data.textContent }
			wordCount={ data.wordCount }
			context="learner"
			surface="page"
			submissionId={ Number( data.submissionId ) }
			data={ data }
		/>
	);
} );
