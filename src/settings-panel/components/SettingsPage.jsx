/**
 * Settings Page - Main Component
 *
 * Vertical tabs layout matching PressPrimer Quiz settings page.
 *
 * @package
 * @since 1.0.0
 */

import { useState, useCallback, useEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Button, message, Spin } from 'antd';
import {
	SettingOutlined,
	MailOutlined,
	ToolOutlined,
	SaveOutlined,
	ApiOutlined,
	BgColorsOutlined,
	InfoCircleOutlined,
	SkinOutlined,
	AuditOutlined,
	ClearOutlined,
	ExperimentOutlined,
	FileSearchOutlined,
	KeyOutlined,
	LockOutlined,
	TeamOutlined,
	FileProtectOutlined,
} from '@ant-design/icons';

import GeneralTab from './GeneralTab';
import AppearanceTab from './AppearanceTab';
import EmailTab from './EmailTab';
import IntegrationsTab from './IntegrationsTab';
import AdvancedTab from './AdvancedTab';
import StatusTab from './StatusTab';

/**
 * Icon map for addon tabs.
 *
 * Keys are the tab ID an addon registers via the
 * `pressprimer_assignment_settings_tabs` PHP filter; values are the
 * Ant Design icon rendered next to the tab label. Matches the
 * convention used by PressPrimer Quiz so the two suites share the
 * same icon for the same feature (e.g., xAPI uses ExperimentOutlined
 * in both plugins).
 */
const ADDON_ICONS = {
	'white-label': <SkinOutlined />,
	'audit-log': <AuditOutlined />,
	'data-cleanup': <ClearOutlined />,
	xapi: <ExperimentOutlined />,
	plagiarism: <FileSearchOutlined />,
	// KeyOutlined matches Quiz's license tab; Team and FileProtect
	// match the icons those features use on their own screens. Every
	// registered tab id needs an entry here — an unmapped id falls
	// back to the same generic icon as the General tab, and duplicate
	// icons in this nav are a defect.
	license: <KeyOutlined />,
	groups: <TeamOutlined />,
	'dashboard-access': <LockOutlined />,
	watermarking: <FileProtectOutlined />,
	default: <SettingOutlined />,
};

/**
 * Core tab configuration (built into free plugin).
 * Order values match the server-side settingsTabs filter.
 */
const CORE_TABS = [
	{
		id: 'general',
		label: __( 'General', 'pressprimer-assignment' ),
		icon: <SettingOutlined />,
		component: GeneralTab,
		order: 10,
	},
	{
		id: 'appearance',
		label: __( 'Appearance', 'pressprimer-assignment' ),
		icon: <BgColorsOutlined />,
		component: AppearanceTab,
		order: 20,
	},
	{
		id: 'email',
		label: __( 'Email', 'pressprimer-assignment' ),
		icon: <MailOutlined />,
		component: EmailTab,
		order: 30,
	},
	{
		id: 'integration',
		label: __( 'Integrations', 'pressprimer-assignment' ),
		icon: <ApiOutlined />,
		component: IntegrationsTab,
		order: 50,
	},
	{
		id: 'status',
		label: __( 'Status', 'pressprimer-assignment' ),
		icon: <InfoCircleOutlined />,
		component: StatusTab,
		order: 100,
	},
	{
		id: 'advanced',
		label: __( 'Advanced', 'pressprimer-assignment' ),
		icon: <ToolOutlined />,
		component: AdvancedTab,
		order: 110,
	},
];

/**
 * Read-only tabs that don't show the Save button.
 * These tabs display information only and have no editable settings.
 */
const READ_ONLY_TABS = [ 'status' ];

/**
 * Settings Page Component
 *
 * @param {Object} props              Component props.
 * @param {Object} props.settingsData Initial settings data from PHP.
 */
const SettingsPage = ( { settingsData = {} } ) => {
	// Get initial tab from URL query parameter, default to 'general'.
	const getInitialTab = () => {
		const params = new URLSearchParams( window.location.search );
		return params.get( 'tab' ) || 'general';
	};

	const [ activeTab, setActiveTab ] = useState( getInitialTab );
	const [ settings, setSettings ] = useState( settingsData.settings || {} );
	const [ savedSettings, setSavedSettings ] = useState( settings );
	const [ dashboard, setDashboard ] = useState( settingsData.dashboard );
	const [ saving, setSaving ] = useState( false );

	// Only these are sent, so a save can't overwrite what someone else changed.
	const changedSettings = useMemo(
		() =>
			Object.fromEntries(
				Object.entries( settings ).filter(
					( [ key, value ] ) =>
						JSON.stringify( value ) !==
						JSON.stringify( savedSettings[ key ] )
				)
			),
		[ settings, savedSettings ]
	);
	const hasChanges = Object.keys( changedSettings ).length > 0;

	/**
	 * Build combined tabs from core tabs and addon tabs from settingsTabs.
	 * Addon plugins can register additional tabs via PHP filter.
	 */
	const allTabs = useMemo( () => {
		const serverTabs = settingsData.settingsTabs || {};
		const combined = [];

		// Add core tabs with their components.
		CORE_TABS.forEach( ( coreTab ) => {
			combined.push( {
				...coreTab,
				isAddon: false,
			} );
		} );

		// Add addon tabs - only those explicitly marked with isAddon: true.
		const coreIds = CORE_TABS.map( ( t ) => t.id );
		Object.entries( serverTabs ).forEach( ( [ id, tabConfig ] ) => {
			if ( coreIds.includes( id ) ) {
				return;
			}

			if ( tabConfig.isAddon === true ) {
				combined.push( {
					id,
					label: tabConfig.label || id,
					icon: ADDON_ICONS[ id ] || ADDON_ICONS.default,
					component: null,
					order: tabConfig.order ?? 50,
					isAddon: true,
				} );
			}
		} );

		// Sort by order.
		combined.sort( ( a, b ) => a.order - b.order );

		return combined;
	}, [ settingsData.settingsTabs ] );

	/**
	 * Check if active tab is an addon tab or read-only tab.
	 */
	const activeTabConfig = allTabs.find( ( tab ) => tab.id === activeTab );
	const isAddonTab = activeTabConfig?.isAddon ?? false;
	const isReadOnly = READ_ONLY_TABS.includes( activeTab );

	/**
	 * Dispatch custom event when addon tab becomes active.
	 * Addon scripts can listen for this to mount their React components.
	 */
	useEffect( () => {
		if ( isAddonTab ) {
			const event = new CustomEvent( 'ppa-settings-addon-tab-active', {
				detail: { tab: activeTab },
			} );
			window.dispatchEvent( event );
		}
	}, [ activeTab, isAddonTab ] );

	/**
	 * Update a setting value.
	 */
	const updateSetting = useCallback( ( key, value ) => {
		setSettings( ( prev ) => ( {
			...prev,
			[ key ]: value,
		} ) );
	}, [] );

	/**
	 * Record what was saved, and tell add-ons.
	 *
	 * Add-on tabs are separate React apps and can't see this one's state.
	 *
	 * @param {Object} values The saved settings that changed.
	 */
	const markSaved = ( values ) => {
		setSavedSettings( ( prev ) => ( { ...prev, ...values } ) );
		document.dispatchEvent(
			new CustomEvent( 'ppa-settings-saved', {
				detail: { settings: values },
			} )
		);
	};

	/**
	 * Select the dashboard page the server created. It's already saved.
	 *
	 * @param {Object} page Page.
	 */
	const handlePageCreated = ( page ) => {
		setDashboard( ( prev ) => ( {
			...prev,
			pages: [
				page,
				...prev.pages.filter( ( item ) => item.id !== page.id ),
			],
		} ) );
		updateSetting( 'dashboard_page_id', page.id );

		if ( page.id !== savedSettings.dashboard_page_id ) {
			markSaved( { dashboard_page_id: page.id } );
		}
	};

	/**
	 * Save the changed settings.
	 */
	const handleSave = async () => {
		try {
			setSaving( true );

			const response = await apiFetch( {
				path: '/ppa/v1/settings',
				method: 'POST',
				data: changedSettings,
			} );

			if ( response.success ) {
				message.success(
					__(
						'Settings saved successfully!',
						'pressprimer-assignment'
					)
				);
				markSaved( changedSettings );
			} else {
				message.error(
					response.message ||
						__(
							'Failed to save settings.',
							'pressprimer-assignment'
						)
				);
			}
		} catch ( error ) {
			message.error(
				error.message ||
					__( 'Failed to save settings.', 'pressprimer-assignment' )
			);
		} finally {
			setSaving( false );
		}
	};

	/**
	 * Get the active tab component (for core tabs).
	 */
	const ActiveTabComponent = activeTabConfig?.component || null;

	// Get the mascot image from localized data. '' means no image.
	const pluginUrl = settingsData.pluginUrl || '';
	const settingsMascot =
		settingsData.settingsMascot ??
		`${ pluginUrl }assets/images/construction-mascot.png`;

	return (
		<div className="ppa-settings-container">
			{ /* Header */ }
			<div className="ppa-settings-header">
				<div className="ppa-settings-header-content">
					<h1>
						{ __(
							'Assignment Settings',
							'pressprimer-assignment'
						) }
					</h1>
					<p>
						{ __(
							'Configure your assignment plugin settings, email notifications, and preferences.',
							'pressprimer-assignment'
						) }
					</p>
				</div>
				{ settingsMascot && (
					<img
						src={ settingsMascot }
						alt=""
						className="ppa-settings-header-mascot"
					/>
				) }
			</div>

			{ /* Main Layout */ }
			<div className="ppa-settings-layout">
				{ /* Vertical Tab Navigation */ }
				<nav className="ppa-settings-tabs">
					{ allTabs.map( ( tab ) => (
						<button
							key={ tab.id }
							type="button"
							className={ `ppa-settings-tab ${
								activeTab === tab.id
									? 'ppa-settings-tab--active'
									: ''
							}` }
							onClick={ () => setActiveTab( tab.id ) }
						>
							{ tab.icon }
							<span>{ tab.label }</span>
						</button>
					) ) }
				</nav>

				{ /* Tab Content */ }
				<div className="ppa-settings-content">
					{ /* Read-only tab content (no save button) */ }
					{ ! isAddonTab && isReadOnly && ActiveTabComponent && (
						<ActiveTabComponent
							settings={ savedSettings }
							updateSetting={ updateSetting }
							settingsData={ settingsData }
							dashboard={ dashboard }
						/>
					) }

					{ /* Editable tab content */ }
					{ ! isAddonTab && ! isReadOnly && ActiveTabComponent && (
						<Spin
							spinning={ saving }
							tip={ __(
								'Saving\u2026',
								'pressprimer-assignment'
							) }
						>
							<ActiveTabComponent
								settings={ settings }
								updateSetting={ updateSetting }
								settingsData={ settingsData }
								dashboard={ dashboard }
								onPageCreated={ handlePageCreated }
							/>

							{ /* Save Button Footer */ }
							<div className="ppa-settings-footer">
								<Button
									type="primary"
									size="large"
									icon={ <SaveOutlined /> }
									onClick={ handleSave }
									loading={ saving }
									disabled={ ! hasChanges }
								>
									{ __(
										'Save Settings',
										'pressprimer-assignment'
									) }
								</Button>
							</div>
						</Spin>
					) }

					{ /* Addon tab mount points */ }
					{ allTabs
						.filter( ( t ) => t.isAddon )
						.map( ( tab ) => (
							<div
								key={ tab.id }
								id={ `ppa-settings-addon-${ tab.id }` }
								className="ppa-settings-addon-content"
								style={ {
									display:
										activeTab === tab.id ? 'block' : 'none',
								} }
							/>
						) ) }
				</div>
			</div>
		</div>
	);
};

export default SettingsPage;
