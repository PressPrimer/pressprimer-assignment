/**
 * Dashboard navigation
 *
 * A sidebar that collapses to icons, or a panel under the top bar when the
 * dashboard is narrow. Both are the same markup; style.css decides.
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { BootData, Navigate } from '../types';
import Icon from './Icon';

interface SidebarProps {
	screens: BootData[ 'screens' ];
	groups: BootData[ 'groups' ];
	externalLinks: BootData[ 'externalLinks' ];
	branding: BootData[ 'branding' ];
	activeId?: string;
	open: boolean;
	collapsed: boolean;
	onNavigate: Navigate;
	onToggleCollapsed: () => void;
}

export default function Sidebar( {
	screens,
	groups,
	externalLinks,
	branding,
	activeId,
	open,
	collapsed,
	onNavigate,
	onToggleCollapsed,
}: SidebarProps ) {
	const { logoUrl, productName, siteName } = branding;

	// PHP sorted the screens by group, so the first of each gives the order.
	const keys = [ ...new Set( screens.map( ( { group } ) => group ) ) ];
	const collapseLabel = collapsed
		? __( 'Expand menu', 'pressprimer-assignment' )
		: __( 'Collapse menu', 'pressprimer-assignment' );

	return (
		<nav
			id="ppa-shell-nav"
			className={ `ppa-shell-nav${ open ? ' is-open' : '' }` }
			aria-label={ __( 'Dashboard', 'pressprimer-assignment' ) }
		>
			{ ( logoUrl || productName ) && (
				<div className="ppa-shell-brand">
					{ logoUrl ? (
						<img src={ logoUrl } alt={ productName || siteName } />
					) : (
						productName
					) }
				</div>
			) }
			{ keys.map( ( key ) => {
				const label = groups[ key ]?.label;
				const labelId = `ppa-shell-group-${ key }`;

				return (
					<div className="ppa-shell-nav-group" key={ key }>
						{ label && (
							<div
								id={ labelId }
								className="ppa-shell-nav-group-title"
							>
								{ label }
							</div>
						) }
						<ul
							className="ppa-shell-nav-list"
							aria-labelledby={ label ? labelId : undefined }
						>
							{ screens
								.filter( ( { group } ) => group === key )
								.map( ( screen ) => (
									<li key={ screen.id }>
										<button
											type="button"
											className="ppa-shell-nav-item"
											aria-current={
												screen.id === activeId
													? 'page'
													: undefined
											}
											title={
												collapsed
													? screen.label
													: undefined
											}
											onClick={ () =>
												onNavigate( screen.id )
											}
										>
											<Icon name={ screen.icon } />
											<span className="ppa-shell-nav-label">
												{ screen.label }
											</span>
										</button>
									</li>
								) ) }
						</ul>
					</div>
				);
			} ) }
			{ externalLinks.length > 0 && (
				<div className="ppa-shell-nav-group">
					<ul className="ppa-shell-nav-list">
						{ externalLinks.map( ( { id, label, url } ) => (
							<li key={ id }>
								<a
									className="ppa-shell-nav-item"
									href={ url }
									title={ collapsed ? label : undefined }
								>
									<Icon name="leave" />
									<span className="ppa-shell-nav-label">
										{ label }
									</span>
								</a>
							</li>
						) ) }
					</ul>
				</div>
			) }
			<div className="ppa-shell-nav-footer">
				<button
					type="button"
					className="ppa-shell-nav-item"
					title={ collapsed ? collapseLabel : undefined }
					onClick={ onToggleCollapsed }
				>
					<Icon name="collapse" />
					<span className="ppa-shell-nav-label">
						{ collapseLabel }
					</span>
				</button>
			</div>
		</nav>
	);
}
