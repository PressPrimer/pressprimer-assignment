/**
 * Assignment Editor Entry Point
 *
 * @package
 * @since 1.0.0
 */

import { createRoot } from '@wordpress/element';
import { message } from 'antd';
import PageDirection from '../shared/components/PageDirection';
import AssignmentEditor from './components/AssignmentEditor';
import { createAdminNav } from './adminNav';
import { getSlotRegistry } from './slots';
import './style.css';

// Configure Ant Design message component.
message.config( {
	top: 50,
	duration: 10,
	maxCount: 3,
} );

// Create registerSlot() now, for add-on scripts that load after this one.
getSlotRegistry();

// Wait for DOM to be ready.
document.addEventListener( 'DOMContentLoaded', () => {
	const root = document.getElementById( 'ppa-assignment-editor-root' );

	if ( root ) {
		// Get assignment data from localized script.
		const data = window.pressprimerAssignmentEditorData;

		// A copy, because add-on panels need the original's ID to change
		// after the first save.
		createRoot( root ).render(
			<PageDirection>
				<AssignmentEditor
					key={ `assignment-${ data.id || 'new' }` }
					data={ { ...data } }
					surface="admin"
					nav={ createAdminNav( data.site.adminUrl ) }
				/>
			</PageDirection>
		);
	}
} );
