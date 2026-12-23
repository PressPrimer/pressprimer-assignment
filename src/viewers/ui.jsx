/**
 * The viewers' own controls
 *
 * They look like Ant Design's, which the grading screen around them uses.
 * Learners get the viewers without it, because it's twice the viewers' size.
 *
 * @package
 * @since 3.0.0
 */

import { useRef } from '@wordpress/element';
import {
	InfoCircleFilled,
	LoadingOutlined,
	WarningFilled,
} from '@ant-design/icons';

/**
 * A link to a file. Its address has a nonce, which can be renewed while the
 * page is open, so each use gets the address again.
 *
 * @param {Object}   props          Component props. Others go to the element.
 * @param {Function} props.getHref  Returns the address.
 * @param {*}        props.children Text.
 */
export const FileLink = ( { getHref, children, ...props } ) => {
	const update = ( event ) => {
		event.currentTarget.href = getHref();
	};

	return (
		<a
			{ ...props }
			href={ getHref() }
			onPointerDown={ update }
			onClick={ update }
		>
			{ children }
		</a>
	);
};

/**
 * A button, or a link that looks like one
 *
 * @param {Object}   props             Component props. Others go to the element.
 * @param {*}        [props.icon]      Icon.
 * @param {Function} [props.getHref]   Returns the address, for a link to a file.
 * @param {boolean}  [props.isPrimary] Whether it's the main action.
 * @param {boolean}  [props.isLoading] Whether it's busy.
 * @param {*}        [props.children]  Text. Without it, give a title.
 */
export const Button = ( {
	icon,
	getHref,
	isPrimary = false,
	isLoading = false,
	children,
	...props
} ) => {
	const content = (
		<>
			{ isLoading ? <LoadingOutlined /> : icon }
			{ children && <span>{ children }</span> }
		</>
	);
	const className = `ppa-viewer-button${
		isPrimary ? ' ppa-viewer-button-primary' : ''
	}`;

	return getHref ? (
		<FileLink { ...props } getHref={ getHref } className={ className }>
			{ content }
		</FileLink>
	) : (
		<button
			type="button"
			aria-label={ children ? undefined : props.title }
			{ ...props }
			className={ className }
			aria-busy={ isLoading }
			onClick={ isLoading ? undefined : props.onClick }
		>
			{ content }
		</button>
	);
};

/**
 * What shows while something loads
 *
 * @param {Object} props       Component props.
 * @param {string} props.label What is loading.
 */
export const Loading = ( { label } ) => (
	<div className="ppa-viewer-loading" role="status">
		<LoadingOutlined />
		<span>{ label }</span>
	</div>
);

/**
 * A message
 *
 * @param {Object}  props             Component props.
 * @param {string}  props.title       Message.
 * @param {string}  [props.children]  Details.
 * @param {boolean} [props.isWarning] Whether something went wrong.
 * @param {*}       [props.action]    Button.
 */
export const Notice = ( { title, children, isWarning = false, action } ) => (
	<div
		className={ `ppa-viewer-notice${
			isWarning ? ' ppa-viewer-notice-warning' : ''
		}` }
		role={ isWarning ? 'alert' : undefined }
	>
		{ isWarning ? <WarningFilled /> : <InfoCircleFilled /> }
		<div>
			<strong>{ title }</strong>
			{ children && <p>{ children }</p> }
		</div>
		{ action }
	</div>
);

/**
 * The bar above a document
 *
 * @param {Object} props            Component props.
 * @param {*}      props.info       What it says about the document.
 * @param {*}      [props.children] Buttons.
 */
export const Toolbar = ( { info, children } ) => (
	<div className="ppa-viewer-toolbar">
		<span>{ info }</span>
		{ children && (
			<span className="ppa-viewer-toolbar-buttons">{ children }</span>
		) }
	</div>
);

/**
 * Tabs. The page shows the chosen tab's content in the element with panelId.
 *
 * @param {Object}   props          Component props.
 * @param {Object[]} props.tabs     Tabs, as { key, label }.
 * @param {string}   props.active   The chosen tab's key.
 * @param {Function} props.onChange Called with a key.
 * @param {string}   props.label    What the tabs are.
 * @param {string}   props.panelId  ID of the content's element.
 */
export const Tabs = ( { tabs, active, onChange, label, panelId } ) => {
	const list = useRef( null );

	const handleKeyDown = ( event ) => {
		const { direction } = window.getComputedStyle( list.current );
		const step = 'rtl' === direction ? -1 : 1;
		const index = tabs.findIndex( ( { key } ) => key === active );
		const next = {
			ArrowRight: index + step,
			ArrowLeft: index - step,
			Home: 0,
			End: tabs.length - 1,
		}[ event.key ];

		if ( undefined === next ) {
			return;
		}

		event.preventDefault();
		const target = ( next + tabs.length ) % tabs.length;
		onChange( tabs[ target ].key );
		list.current.children[ target ].focus();
	};

	return (
		<div
			className="ppa-viewer-tabs"
			role="tablist"
			tabIndex={ -1 }
			aria-label={ label }
			ref={ list }
			onKeyDown={ handleKeyDown }
		>
			{ tabs.map( ( tab ) => (
				<button
					key={ tab.key }
					type="button"
					role="tab"
					id={ `${ panelId }-${ tab.key }` }
					aria-controls={ panelId }
					aria-selected={ tab.key === active }
					tabIndex={ tab.key === active ? 0 : -1 }
					onClick={ ( event ) => {
						onChange( tab.key );
						event.currentTarget.scrollIntoView( {
							block: 'nearest',
							inline: 'nearest',
						} );
					} }
				>
					{ tab.label }
				</button>
			) ) }
		</div>
	);
};
