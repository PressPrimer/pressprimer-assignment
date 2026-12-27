/**
 * Submission Detail Entry Point
 *
 * This bundle is loaded on the submissions page when action=view
 * to render the React-based submission detail with document viewers,
 * editable score/feedback, and admin actions.
 *
 * The submissions list view uses a standard WP_List_Table
 * and does not require this bundle.
 *
 * @since 1.0.0
 */

import { createRoot } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';
import { message } from 'antd';
import PageDirection from '../shared/components/PageDirection';
import { createGradingAdminNav } from '../grading/adminNav';
import { getGradingRegistry } from '../grading/slots';
import { publishViewers } from '../viewers/api';
import SubmissionDetail from './components/SubmissionDetail';

// Configure Ant Design message component.
message.config( {
	top: 50, // Position below WordPress admin bar.
	duration: 5,
	maxCount: 3,
} );

// Create registerSlot() and registerViewer() now, for add-on scripts that load
// after this one.
getGradingRegistry();
publishViewers();

// Wait for DOM to be ready.
document.addEventListener( 'DOMContentLoaded', () => {
	const root = document.getElementById( 'ppa-submission-detail-root' );

	if ( root ) {
		const detailData =
			window.pressprimerAssignmentSubmissionDetailData || {};
		const submissionId = parseInt( detailData.submissionId, 10 );

		if ( submissionId > 0 ) {
			const nav = createGradingAdminNav( detailData.adminUrl );

			// The server's address: an add-on can change where someone grades.
			if ( detailData.gradeUrl ) {
				nav.gradeUrl = () => detailData.gradeUrl;
				nav.grade = () => {
					window.location.href = detailData.gradeUrl;
				};
			}

			createRoot( root ).render(
				<PageDirection>
					<SubmissionDetail
						key={ submissionId }
						submissionId={ submissionId }
						surface="admin"
						nav={ nav }
						data={ detailData.submission ? detailData : undefined }
						onDeleted={ () => {
							// The list says that it's deleted.
							window.location.href = addQueryArgs(
								`${ detailData.adminUrl }admin.php`,
								{
									page: 'pressprimer-assignment-submissions',
									deleted: 1,
								}
							);
						} }
					/>
				</PageDirection>
			);
		}
	}
} );
