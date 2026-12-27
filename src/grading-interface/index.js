/**
 * Grading Interface Entry Point
 *
 * This bundle is loaded on the grading page when action=grade
 * to render the React-based grading form with document viewers.
 *
 * The grading queue list view uses a standard WP_List_Table
 * and does not require this bundle.
 *
 * @since 1.0.0
 */

import { createRoot } from '@wordpress/element';
import { message } from 'antd';
import PageDirection from '../shared/components/PageDirection';
import { createGradingAdminNav, readQueueContext } from '../grading/adminNav';
import { getGradingRegistry } from '../grading/slots';
import { publishViewers } from '../viewers/api';
import GradingScreen from './components/GradingScreen';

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
	const root = document.getElementById( 'ppa-grading-interface-root' );

	if ( root ) {
		const gradingData = window.pressprimerAssignmentGradingData || {};
		const submissionId = parseInt( gradingData.submissionId, 10 );

		if ( submissionId > 0 ) {
			const queueContext = readQueueContext( window.location.search );

			createRoot( root ).render(
				<PageDirection>
					<GradingScreen
						key={ submissionId }
						submissionId={ submissionId }
						surface="admin"
						nav={ createGradingAdminNav(
							gradingData.adminUrl,
							queueContext
						) }
						queueContext={ queueContext }
						data={
							gradingData.submission ? gradingData : undefined
						}
					/>
				</PageDirection>
			);
		}
	}
} );
