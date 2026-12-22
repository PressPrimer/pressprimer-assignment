/**
 * Top bar with the menu button, shown when the dashboard is narrow
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';
import type { Ref } from 'react';
import { __ } from '@wordpress/i18n';
import type { BootData } from '../types';
import Icon from './Icon';

export default function TopBar( {
	branding,
	open,
	onToggle,
	buttonRef,
}: {
	branding: BootData[ 'branding' ];
	open: boolean;
	onToggle: () => void;
	buttonRef: Ref< HTMLButtonElement >;
} ) {
	const { logoUrl, productName, siteName } = branding;

	return (
		<div className="ppa-shell-topbar">
			<button
				ref={ buttonRef }
				type="button"
				className="ppa-shell-tool"
				aria-expanded={ open }
				aria-controls="ppa-shell-nav"
				onClick={ onToggle }
			>
				<Icon name="menu" />
				{ __( 'Menu', 'pressprimer-assignment' ) }
			</button>
			<span className="ppa-shell-topbar-name">
				{ logoUrl ? (
					<img src={ logoUrl } alt={ productName } />
				) : (
					productName || siteName
				) }
			</span>
		</div>
	);
}
