/**
 * Dashboard Page Offer Component
 *
 * Updated sites have no front-end dashboard page yet. The What's New
 * panel offers to create one, or points to Settings when the user
 * can't publish pages.
 *
 * @package
 * @since 3.0.0
 */

import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Alert, Button } from 'antd';

/**
 * Dashboard page offer
 *
 * @param {Object}  props             Component props.
 * @param {boolean} props.offer       Whether the site has no dashboard page and the user can set one.
 * @param {boolean} props.canCreate   Whether the user can publish pages.
 * @param {string}  props.settingsUrl Settings, General tab.
 * @return {JSX.Element|null} Rendered component.
 */
const DashboardPageOffer = ( {
	offer = false,
	canCreate = false,
	settingsUrl = '',
} ) => {
	const [ creating, setCreating ] = useState( false );
	const [ page, setPage ] = useState( null );
	const [ error, setError ] = useState( '' );

	if ( ! offer ) {
		return null;
	}

	const handleCreate = async () => {
		setCreating( true );
		setError( '' );

		try {
			setPage(
				await apiFetch( {
					path: '/ppa/v1/dashboard-page',
					method: 'POST',
				} )
			);
		} catch ( err ) {
			setError(
				err.message ||
					__(
						'Could not create the dashboard page.',
						'pressprimer-assignment'
					)
			);
		} finally {
			setCreating( false );
		}
	};

	return (
		<div className="ppa-whats-new__dashboard">
			<div role="status">
				{ page && (
					<p>
						{ page.created
							? __(
									'Your dashboard page is ready.',
									'pressprimer-assignment'
							  )
							: __(
									'Your site already has a dashboard page.',
									'pressprimer-assignment'
							  ) }{ ' ' }
						<a
							href={ page.viewUrl }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __( 'View page', 'pressprimer-assignment' ) }
						</a>
						{ page.editUrl && (
							<>
								{ ' ' }
								<a
									href={ page.editUrl }
									target="_blank"
									rel="noopener noreferrer"
								>
									{ __(
										'Edit page',
										'pressprimer-assignment'
									) }
								</a>
							</>
						) }
					</p>
				) }
			</div>

			{ ! page && canCreate && (
				<Button
					type="primary"
					loading={ creating }
					onClick={ handleCreate }
				>
					{ __(
						'Create your dashboard page',
						'pressprimer-assignment'
					) }
				</Button>
			) }

			{ ! canCreate && (
				<a href={ settingsUrl }>
					{ __(
						'Set up the dashboard in Settings',
						'pressprimer-assignment'
					) }
				</a>
			) }

			{ error && <Alert type="error" showIcon message={ error } /> }
		</div>
	);
};

export default DashboardPageOffer;
