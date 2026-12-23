/**
 * Keeps a crash in an add-on's component away from the screen around it
 *
 * @package
 * @since 3.0.0
 */

import { Component } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Alert } from 'antd';

/**
 * Error boundary
 *
 * Props: children; fallback, shown after a crash instead of a message;
 * resetKey, which tries the children again when it changes; onCrash.
 */
export class PanelBoundary extends Component {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch() {
		this.props.onCrash?.();
	}

	componentDidUpdate( previous ) {
		if ( this.state.failed && previous.resetKey !== this.props.resetKey ) {
			this.setState( { failed: false } );
		}
	}

	render() {
		if ( ! this.state.failed ) {
			return this.props.children;
		}

		return (
			this.props.fallback ?? (
				<Alert
					type="warning"
					showIcon
					message={ __(
						'An add-on panel couldn’t be shown.',
						'pressprimer-assignment'
					) }
				/>
			)
		);
	}
}
