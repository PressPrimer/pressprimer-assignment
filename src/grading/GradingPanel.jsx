/**
 * One of the grading screen's two halves
 *
 * On the dashboard it has a title that opens and closes it. Closed content
 * stays in the page, so nothing that was typed is lost.
 *
 * @package
 * @since 3.0.0
 */

import { useId, useRef } from '@wordpress/element';
import { DownOutlined } from '@ant-design/icons';

/**
 * Grading panel
 *
 * @param {Object}      props               Component props.
 * @param {string}      props.name          'document' or 'grading'.
 * @param {string}      props.title         Title.
 * @param {boolean}     props.isCollapsible Whether to show the title.
 * @param {Object}      props.layout        From useGradingLayout().
 * @param {JSX.Element} props.children      Content.
 */
const GradingPanel = ( { name, title, isCollapsible, layout, children } ) => {
	const id = useId();
	const isOpen = layout[ name ];

	// A document loads when it's first shown: viewers need its size. The form
	// is always there, for add-ons' save hooks.
	const isMounted = useRef( 'grading' === name );
	isMounted.current = isMounted.current || isOpen;

	return (
		<section
			className={ `ppa-grading-panel ppa-grading-panel-${ name }` }
			aria-label={ title }
			hidden={ layout.focus && 'grading' === name }
		>
			{ isCollapsible && (
				<h5 className="ppa-shell-section-title">
					<button
						type="button"
						className="ppa-shell-section-toggle"
						aria-expanded={ isOpen }
						aria-controls={ id }
						onClick={ () => layout.toggle( name ) }
					>
						<DownOutlined className="ppa-shell-icon" />
						{ title }
					</button>
				</h5>
			) }
			<div
				id={ id }
				className="ppa-grading-panel-body"
				hidden={ ! isOpen }
			>
				{ isMounted.current && children }
			</div>
		</section>
	);
};

export default GradingPanel;
