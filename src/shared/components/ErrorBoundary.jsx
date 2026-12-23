/**
 * Keeps a crash away from the screen around it
 *
 * @package
 * @since 3.0.0
 */

import { Component } from '@wordpress/element';

/**
 * Error boundary
 *
 * Props: children; fallback, shown after a crash; resetKey, which tries the
 * children again when it changes; onCrash.
 */
export class ErrorBoundary extends Component {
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
		return this.state.failed ? this.props.fallback : this.props.children;
	}
}
