/**
 * Dashboard section of the General tab
 *
 * Which page holds the front-end dashboard, and how wide it is.
 *
 * @package
 * @since 3.0.0
 */

import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Alert,
	Button,
	Form,
	message,
	Radio,
	Select,
	Space,
	Typography,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { findPage, getPageLabel, getPageWarnings } from '../dashboardPage';

const { Title, Paragraph } = Typography;

/**
 * Dashboard section
 *
 * @param {Object}   props               Component props.
 * @param {Object}   props.settings      Current settings.
 * @param {Function} props.updateSetting Function to update a setting.
 * @param {Object}   props.dashboard     Dashboard data from PHP.
 * @param {Function} props.onPageCreated Called with the page the server created or already had.
 */
const DashboardSection = ( {
	settings,
	updateSetting,
	dashboard,
	onPageCreated,
} ) => {
	const [ creating, setCreating ] = useState( false );
	const pageId = settings.dashboard_page_id;
	const page = findPage( dashboard, pageId );

	const options = [
		{ value: 0, label: __( '— None —', 'pressprimer-assignment' ) },
		...dashboard.pages.map( ( item ) => ( {
			value: item.id,
			label: getPageLabel( item ),
		} ) ),
	];

	if ( pageId && ! page ) {
		options.push( {
			value: pageId,
			label: sprintf(
				/* translators: %d: page ID */
				__( 'Page #%d', 'pressprimer-assignment' ),
				pageId
			),
		} );
	}

	const handleCreate = async () => {
		setCreating( true );

		try {
			const result = await apiFetch( {
				path: '/ppa/v1/dashboard-page',
				method: 'POST',
			} );

			onPageCreated( {
				id: result.pageId,
				title: result.pageTitle,
				viewUrl: result.viewUrl,
				editUrl: result.editUrl,
				hasDashboard: true,
			} );
			message.success(
				result.created
					? __(
							'Dashboard page created and selected.',
							'pressprimer-assignment'
					  )
					: __(
							'Your site already has a dashboard page, so it was selected.',
							'pressprimer-assignment'
					  )
			);
		} catch ( error ) {
			message.error(
				error.message ||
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
		<div className="ppa-settings-section">
			<Title level={ 4 } className="ppa-settings-section-title">
				{ __( 'Dashboard', 'pressprimer-assignment' ) }
			</Title>
			<Paragraph className="ppa-settings-section-description">
				{ __(
					'Choose the page that holds the front-end dashboard, so the plugin can link to it.',
					'pressprimer-assignment'
				) }
			</Paragraph>

			<div className="ppa-settings-field">
				<Form.Item
					label={ __( 'Dashboard Page', 'pressprimer-assignment' ) }
					htmlFor="ppa-dashboard-page"
					help={
						dashboard.canCreate
							? __(
									'Select a page that contains the Dashboard block, or create one.',
									'pressprimer-assignment'
							  )
							: __(
									'Select a page that contains the Dashboard block. To create one, ask an administrator who can publish pages.',
									'pressprimer-assignment'
							  )
					}
				>
					<Space wrap>
						<Select
							id="ppa-dashboard-page"
							value={ pageId }
							onChange={ ( value ) =>
								updateSetting( 'dashboard_page_id', value )
							}
							options={ options }
							style={ { width: 300 } }
							showSearch
							optionFilterProp="label"
						/>
						{ dashboard.canCreate && (
							<Button
								icon={ <PlusOutlined /> }
								onClick={ handleCreate }
								loading={ creating }
							>
								{ __(
									'Create page for me',
									'pressprimer-assignment'
								) }
							</Button>
						) }
						{ page && (
							<a
								href={ page.viewUrl }
								target="_blank"
								rel="noopener noreferrer"
							>
								{ __( 'View page', 'pressprimer-assignment' ) }
							</a>
						) }
						{ page && page.editUrl && (
							<a
								href={ page.editUrl }
								target="_blank"
								rel="noopener noreferrer"
							>
								{ __( 'Edit page', 'pressprimer-assignment' ) }
							</a>
						) }
					</Space>
				</Form.Item>
			</div>

			{ getPageWarnings( dashboard, pageId ).map( ( warning ) => (
				<div className="ppa-settings-field" key={ warning }>
					<Alert type="warning" showIcon message={ warning } />
				</div>
			) ) }

			<div className="ppa-settings-field">
				<Form.Item
					label={ __( 'Dashboard Width', 'pressprimer-assignment' ) }
					help={ __(
						'A Dashboard block’s own Wide or Full alignment overrides this.',
						'pressprimer-assignment'
					) }
				>
					<Radio.Group
						value={ settings.dashboard_width }
						onChange={ ( event ) =>
							updateSetting(
								'dashboard_width',
								event.target.value
							)
						}
						options={ [
							{
								value: 'content',
								label: __(
									'Content width',
									'pressprimer-assignment'
								),
							},
							{
								value: 'wide',
								label: __( 'Wide', 'pressprimer-assignment' ),
							},
							{
								value: 'full',
								label: __(
									'Full width',
									'pressprimer-assignment'
								),
							},
						] }
					/>
				</Form.Item>
			</div>

			{ pageId > 0 && (
				<div className="ppa-settings-field">
					<Alert
						type="info"
						showIcon
						message={ __(
							'If your site uses a page cache, exclude this page from it.',
							'pressprimer-assignment'
						) }
					/>
				</div>
			) }
		</div>
	);
};

export default DashboardSection;
