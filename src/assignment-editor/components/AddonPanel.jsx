/**
 * Holds an add-on's panel in the editor
 *
 * A panel that crashes shows a message instead of taking the editor down. The
 * editor can't see a panel's own state, so using any control in it counts as
 * an unsaved change.
 *
 * @package
 * @since 3.0.0
 */

import { Component } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Alert } from 'antd';
import { useEditorContext } from '../EditorContext';

const CONTROLS = 'button, [role="switch"], .ant-select-item-option';

export class PanelBoundary extends Component {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch() {
		this.props.onCrash?.();
	}

	render() {
		return this.state.failed ? (
			<Alert
				type="warning"
				showIcon
				message={ __(
					'An add-on panel couldn’t be shown.',
					'pressprimer-assignment'
				) }
			/>
		) : (
			this.props.children
		);
	}
}

/**
 * Add-on panel
 *
 * @param {Object}  props             Component props.
 * @param {boolean} props.savesItself Whether the panel saves its changes at once, so they never count as unsaved.
 * @param {*}       props.children    The panel.
 */
const AddonPanel = ( { savesItself = false, children } ) => {
	const { markDirty } = useEditorContext();

	if ( savesItself ) {
		return <PanelBoundary>{ children }</PanelBoundary>;
	}

	// Capture handlers, so a panel that stops an event is noticed too. They
	// only watch: the controls inside handle the mouse and keyboard.
	return (
		<div
			role="presentation"
			onChangeCapture={ markDirty }
			onClickCapture={ ( event ) => {
				if ( event.target.closest( CONTROLS ) ) {
					markDirty();
				}
			} }
		>
			<PanelBoundary>{ children }</PanelBoundary>
		</div>
	);
};

export default AddonPanel;
