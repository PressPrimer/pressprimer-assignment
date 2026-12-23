/**
 * Keeps a crash in an add-on's panel away from the screen around it
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';
import { Alert } from 'antd';
import { ErrorBoundary } from './ErrorBoundary';

/**
 * An error boundary that says so when a panel crashed.
 *
 * @param {Object} props Props for ErrorBoundary.
 */
export const PanelBoundary = ( props ) => (
	<ErrorBoundary
		fallback={
			<Alert
				type="warning"
				showIcon
				message={ __(
					'An add-on panel couldn’t be shown.',
					'pressprimer-assignment'
				) }
			/>
		}
		{ ...props }
	/>
);
