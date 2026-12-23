/**
 * What shows when a file can't be shown
 *
 * @package
 * @since 3.0.0
 */

import { __ } from '@wordpress/i18n';
import { DownloadOutlined } from '@ant-design/icons';
import { Button, Notice } from './ui';

/**
 * Load error
 *
 * @param {Object}   props         Component props.
 * @param {string}   props.title   Message.
 * @param {Error}    props.error   What went wrong.
 * @param {Function} props.fileUrl From the viewer's props.
 */
const LoadError = ( { title, error, fileUrl } ) => (
	<div className="ppa-viewer-fallback">
		<Notice isWarning title={ title }>
			{ error.message }
		</Notice>
		<Button
			isPrimary
			icon={ <DownloadOutlined /> }
			getHref={ () => fileUrl( { purpose: 'download' } ) }
		>
			{ __( 'Download File', 'pressprimer-assignment' ) }
		</Button>
	</div>
);

export default LoadError;
