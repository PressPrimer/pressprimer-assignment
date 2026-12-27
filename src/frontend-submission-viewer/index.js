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

const fetchFile = async ( file ) => {
	const response = await window.fetch( file.download_url, {
		credentials: 'same-origin',
	} );

	if ( ! response.ok ) {
		throw new Error(
			`HTTP ${ response.status }: ${ response.statusText }`
		);
	}

	return response;
};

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
			fetchFile={ fetchFile }
			// The page's own addresses, with a nonce of their own.
			fileUrl={ ( file, { disposition } = {} ) =>
				'inline' === disposition ? file.download_url : file.save_url
			}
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
