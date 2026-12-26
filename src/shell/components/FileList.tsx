/**
 * The files of a submission
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import type { SubmissionFile } from '../types';

/** What browsers open themselves. They'd download the rest. */
const VIEWABLE = [ 'pdf', 'txt', 'jpg', 'jpeg', 'png', 'gif' ];

export default function FileList( { files }: { files: SubmissionFile[] } ) {
	return (
		<ul className="ppa-file-list">
			{ files.map( ( file ) => (
				<li key={ file.id } className="ppa-file-item">
					<span className="ppa-file-icon" aria-hidden="true">
						{ file.extension }
					</span>
					<span className="ppa-file-info">
						<span className="ppa-file-name">
							<bdi>{ file.name }</bdi>
						</span>
						<span className="ppa-file-size">
							<bdi>{ file.size_display }</bdi>
						</span>
					</span>
					<span className="ppa-file-actions">
						{ VIEWABLE.includes( file.extension.toLowerCase() ) && (
							<a
								href={ file.view_url }
								target="_blank"
								rel="noopener noreferrer"
								aria-label={ sprintf(
									/* translators: %s: file name */
									__(
										'View %s (opens in a new tab)',
										'pressprimer-assignment'
									),
									file.name
								) }
							>
								{ __( 'View', 'pressprimer-assignment' ) }
							</a>
						) }
						<a
							href={ file.download_url }
							aria-label={ sprintf(
								/* translators: %s: file name */
								__( 'Download %s', 'pressprimer-assignment' ),
								file.name
							) }
						>
							{ __( 'Download', 'pressprimer-assignment' ) }
						</a>
					</span>
				</li>
			) ) }
		</ul>
	);
}
