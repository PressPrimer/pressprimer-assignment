/**
 * The dashboard app
 *
 * @package
 * @since 3.0.0
 */

import {
	createElement,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { announce, Announcer } from './announcer';
import Icon from './components/Icon';
import ScreenHost from './components/ScreenHost';
import Sidebar from './components/Sidebar';
import { LoggedOut, NoScreens } from './components/states';
import TopBar from './components/TopBar';
import { navigate, setNavigationGuard, useRoute } from './router';
import { useStoredFlag } from './storage';
import { getPopupContainer, getTheme } from './theme';
import type { BootData, Navigate, ShellUser } from './types';
import { fitWidth } from './width';

interface ShellAppProps {
	boot: BootData;
	container: HTMLElement;
}

export default function ShellApp( { boot, container }: ShellAppProps ) {
	const [ expanded, toggleExpanded ] = useStoredFlag( 'expanded' );
	const { user, screens } = boot;
	const showsScreens = !! user && screens.length > 0;
	const width = showsScreens && expanded ? 'full' : boot.width;

	useLayoutEffect( () => fitWidth( container, width ), [ container, width ] );

	if ( showsScreens ) {
		return (
			<Dashboard
				boot={ boot }
				user={ user }
				expanded={ expanded }
				onToggleExpanded={ toggleExpanded }
			/>
		);
	}

	return (
		<div className="ppa-shell-app">
			{ user ? (
				<NoScreens homeUrl={ boot.homeUrl } />
			) : (
				<LoggedOut
					loginUrl={ boot.loginUrl }
					registerUrl={ boot.registerUrl }
				/>
			) }
		</div>
	);
}

function Dashboard( {
	boot,
	user,
	expanded,
	onToggleExpanded,
}: {
	boot: BootData;
	user: ShellUser;
	expanded: boolean;
	onToggleExpanded: () => void;
} ) {
	const raw = useRoute();
	const theme = useMemo( () => getTheme(), [] );
	const [ collapsed, toggleCollapsed ] = useStoredFlag( 'nav_collapsed' );
	const [ menuOpen, setMenuOpen ] = useState( false );
	const menuButton = useRef< HTMLButtonElement >( null );
	const heading = useRef< HTMLHeadingElement >( null );
	const { screens, groups, branding } = boot;

	const [ first, ...subPath ] = raw.split( '/' ).filter( Boolean );
	const entry = first
		? screens.find( ( { id } ) => id === first )
		: screens.find( ( { id } ) => id === 'home' ) ?? screens[ 0 ];

	const screenId = entry?.id ?? first;
	const title = entry?.label ?? __( 'Dashboard', 'pressprimer-assignment' );
	const siteName = branding.productName || branding.siteName;
	const lastScreenId = useRef( screenId );

	useEffect( () => {
		document.title = siteName
			? sprintf(
					/* translators: 1: dashboard screen, 2: site or product name. For the browser tab. */
					__( '%1$s – %2$s', 'pressprimer-assignment' ),
					title,
					siteName
			  )
			: title;
	}, [ title, siteName ] );

	// Take keyboard and screen reader users to the new screen, but leave the
	// focus alone when the page has only just loaded.
	useEffect( () => {
		if ( lastScreenId.current !== screenId ) {
			lastScreenId.current = screenId;
			setMenuOpen( false );
			heading.current?.focus();
			announce( title );
		}
	}, [ screenId, title ] );

	useEffect( () => {
		if ( ! menuOpen ) {
			return;
		}

		const onKeyDown = ( event: KeyboardEvent ) => {
			if ( event.key === 'Escape' ) {
				setMenuOpen( false );
				menuButton.current?.focus();
			}
		};

		document.addEventListener( 'keydown', onKeyDown );
		return () => document.removeEventListener( 'keydown', onKeyDown );
	}, [ menuOpen ] );

	const onNavigate: Navigate = ( route ) => {
		const moved = navigate( route );

		// The open screen's own menu item: closing the menu would lose the focus.
		if ( moved && route === screenId ) {
			setMenuOpen( false );
			heading.current?.focus();
		}

		return moved;
	};

	return (
		<div
			className={ `ppa-shell-app${
				collapsed ? ' is-nav-collapsed' : ''
			}` }
		>
			<Announcer />
			<TopBar
				branding={ branding }
				open={ menuOpen }
				onToggle={ () => setMenuOpen( ! menuOpen ) }
				buttonRef={ menuButton }
			/>
			<div className="ppa-shell-body">
				<Sidebar
					screens={ screens }
					groups={ groups }
					externalLinks={ boot.externalLinks }
					branding={ branding }
					activeId={ entry?.id }
					open={ menuOpen }
					collapsed={ collapsed }
					onNavigate={ onNavigate }
					onToggleCollapsed={ toggleCollapsed }
				/>
				<div className="ppa-shell-main">
					<div className="ppa-shell-header">
						<h1
							ref={ heading }
							className="ppa-shell-screen-title"
							tabIndex={ -1 }
						>
							{ title }
						</h1>
						{ boot.width !== 'full' && (
							<button
								type="button"
								className="ppa-shell-tool ppa-shell-expand"
								onClick={ onToggleExpanded }
							>
								<Icon name={ expanded ? 'fit' : 'expand' } />
								{ expanded
									? __(
											'Fit to page',
											'pressprimer-assignment'
									  )
									: __( 'Expand', 'pressprimer-assignment' ) }
							</button>
						) }
					</div>
					<ScreenHost
						entry={ entry }
						screenProps={ {
							user,
							route: {
								screenId,
								subPath,
								raw,
							},
							navigate,
							setNavigationGuard,
							announce,
							theme,
							getPopupContainer,
							restNonce: boot.restNonce,
						} }
					/>
				</div>
			</div>
		</div>
	);
}
