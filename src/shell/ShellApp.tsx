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
import { __ } from '@wordpress/i18n';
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
	const { screens, groups, branding } = boot;

	const [ first, ...subPath ] = raw.split( '/' ).filter( Boolean );
	const entry = first
		? screens.find( ( { id } ) => id === first )
		: screens.find( ( { id } ) => id === 'home' ) ?? screens[ 0 ];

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

		if ( moved ) {
			setMenuOpen( false );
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
					branding={ branding }
					activeId={ entry?.id }
					open={ menuOpen }
					collapsed={ collapsed }
					onNavigate={ onNavigate }
					onToggleCollapsed={ toggleCollapsed }
				/>
				<div className="ppa-shell-main">
					<div className="ppa-shell-header">
						{ entry && (
							<h1 className="ppa-shell-screen-title">
								{ entry.label }
							</h1>
						) }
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
								screenId: entry?.id ?? first,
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
