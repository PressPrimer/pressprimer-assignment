/**
 * A titled part of a screen that the user can collapse
 *
 * @package
 * @since 3.0.0
 */

import {
	createContext,
	createElement,
	useContext,
	useRef,
} from '@wordpress/element';
import { useStoredSection } from '../storage';
import type { SectionProps } from '../types';
import Icon from './Icon';

/** The open screen's ID, so two screens can use the same section ID. */
export const ScreenContext = createContext( '' );

export default function Section( {
	id,
	title,
	collapsible = true,
	defaultCollapsed = false,
	actions,
	children,
}: SectionProps ) {
	const screenId = useContext( ScreenContext );
	const [ stored, toggle ] = useStoredSection(
		`${ screenId }:${ id }`,
		defaultCollapsed
	);
	const collapsed = collapsible && stored;

	// Content mounts when first shown, then stays, so collapsing keeps its state.
	const shown = useRef( false );
	shown.current = shown.current || ! collapsed;

	const titleId = `ppa-shell-section-${ screenId }-${ id }`;
	const bodyId = `${ titleId }-body`;

	return (
		<section className="ppa-shell-section" aria-labelledby={ titleId }>
			<div className="ppa-shell-section-header">
				<h2 id={ titleId } className="ppa-shell-section-title">
					{ collapsible ? (
						<button
							type="button"
							className="ppa-shell-section-toggle"
							aria-expanded={ ! collapsed }
							aria-controls={ bodyId }
							onClick={ toggle }
						>
							<Icon name="chevron" />
							{ title }
						</button>
					) : (
						title
					) }
				</h2>
				{ actions && (
					<div className="ppa-shell-section-actions">{ actions }</div>
				) }
			</div>
			<div
				id={ bodyId }
				className="ppa-shell-section-body"
				hidden={ collapsed }
			>
				{ shown.current && children }
			</div>
		</section>
	);
}
