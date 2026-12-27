/**
 * Onboarding Entry Point
 *
 * Bootstraps the onboarding React app when the PHP backend has
 * determined the current user should see the onboarding wizard.
 * Follows the same pattern as PressPrimer Quiz onboarding.
 *
 * @package
 * @since 1.0.0
 */

import { render, unmountComponentAtNode } from '@wordpress/element';
import PageDirection from '../shared/components/PageDirection';
import Onboarding from './components/Onboarding';
import MilestoneNotice from './components/MilestoneNotice';
import { clearSavedAssignment } from './setupSession';
import './style.css';

/**
 * Initialize the milestone prompt (011)
 *
 * Server-resolved eligibility (threshold, admin-only, review-prompt
 * priority, What's New yield). Renders on PPA admin screens except
 * the dashboard, which carries its own ask surfaces — one ask per
 * moment, never stack.
 */
const initMilestoneNotice = () => {
	const data = window.pressprimerAssignmentOnboardingData;

	if ( ! data?.milestone?.eligible ) {
		return;
	}

	const page = new URLSearchParams( window.location.search ).get( 'page' );
	if ( 'pressprimer-assignment' === page ) {
		return;
	}

	const host = document.getElementById( 'wpbody-content' );
	if ( ! host ) {
		return;
	}

	const container = document.createElement( 'div' );
	container.id = 'ppa-milestone-root';
	host.insertBefore( container, host.firstChild );

	render(
		<PageDirection>
			<MilestoneNotice />
		</PageDirection>,
		container
	);
};

/**
 * Initialize the onboarding overlay
 */
const initOnboarding = () => {
	const data = window.pressprimerAssignmentOnboardingData;

	if ( ! data || ! data.state || ! data.state.should_show ) {
		return;
	}

	// Create a root container if it doesn't exist.
	let root = document.getElementById( 'ppa-onboarding-root' );
	if ( ! root ) {
		root = document.createElement( 'div' );
		root.id = 'ppa-onboarding-root';
		document.body.appendChild( root );
	}

	render(
		<PageDirection>
			<Onboarding />
		</PageDirection>,
		root
	);
};

/**
 * Expose a global function to relaunch the onboarding tour.
 * Called from the dashboard "Relaunch Tour" button.
 */
window.ppaLaunchOnboarding = () => {
	const data = window.pressprimerAssignmentOnboardingData;

	if ( ! data ) {
		return;
	}

	// A relaunched tour starts fresh — forget the previous run's
	// assignment.
	clearSavedAssignment();

	// Reset via AJAX.
	const formData = new FormData();
	formData.append( 'action', 'pressprimer_assignment_onboarding_progress' );
	formData.append( 'nonce', data.nonce || '' );
	formData.append( 'action_type', 'reset' );

	fetch( data.ajaxUrl || '', {
		method: 'POST',
		credentials: 'same-origin',
		body: formData,
	} ).then( () => {
		// Update local state.
		data.state.should_show = true;
		data.state.current_step = 1;
		data.state.completed = false;
		data.state.started = false;

		// Unmount and re-render.
		const root = document.getElementById( 'ppa-onboarding-root' );
		if ( root ) {
			unmountComponentAtNode( root );
		}

		initOnboarding();
	} );
};

/**
 * Boot everything when DOM is ready
 */
const boot = () => {
	initOnboarding();
	initMilestoneNotice();
};

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', boot );
} else {
	boot();
}
