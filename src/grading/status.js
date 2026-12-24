/**
 * Submission statuses, as graders see them
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';

/**
 * Label and tag color by status.
 */
export const STATUS_CONFIG = {
	draft: { label: __( 'Draft', 'pressprimer-assignment' ), color: 'default' },
	submitted: {
		label: __( 'Submitted', 'pressprimer-assignment' ),
		color: 'blue',
	},
	grading: {
		label: __( 'Grading', 'pressprimer-assignment' ),
		color: 'orange',
	},
	graded: {
		label: __( 'Graded', 'pressprimer-assignment' ),
		color: 'purple',
	},
	returned: {
		label: __( 'Returned', 'pressprimer-assignment' ),
		color: 'green',
	},
};
