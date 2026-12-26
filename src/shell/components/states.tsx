/**
 * What the dashboard shows when it can't show a screen
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';
import type { ReactNode } from 'react';
import { __ } from '@wordpress/i18n';
import type { Navigate } from '../types';

interface StateProps {
	message: string;
	/** 'alert' interrupts a screen reader; use it for failures. */
	role?: 'status' | 'alert';
	children?: ReactNode;
}

/**
 * A message in the middle of a screen, with an optional way on.
 *
 * @param props          Props.
 * @param props.message  Message.
 * @param props.role     How a screen reader treats it.
 * @param props.children A button or link.
 * @return The state.
 */
export function State( { message, role = 'status', children }: StateProps ) {
	return (
		<div className="ppa-shell-state" role={ role }>
			<p>{ message }</p>
			{ children }
		</div>
	);
}

function TryAgain( { onClick }: { onClick: () => void } ) {
	return (
		<button
			type="button"
			className="ppa-button ppa-button-secondary"
			onClick={ onClick }
		>
			{ __( 'Try again', 'pressprimer-assignment' ) }
		</button>
	);
}

/**
 * Login prompt that brings the visitor back to the same screen.
 *
 * @param props             Props.
 * @param props.loginUrl    Login page.
 * @param props.registerUrl Registration page, or '' when closed.
 * @return The prompt.
 */
export function LoggedOut( {
	loginUrl,
	registerUrl,
}: {
	loginUrl: string;
	registerUrl: string;
} ) {
	const login = new URL( loginUrl, window.location.href );
	login.searchParams.set( 'redirect_to', window.location.href );

	return (
		<div className="ppa-login-required">
			<div className="ppa-login-required-icon" aria-hidden="true">
				🔒
			</div>
			<div className="ppa-login-required-message">
				<p>
					{ __(
						'You need to be logged in to see your dashboard.',
						'pressprimer-assignment'
					) }
				</p>
			</div>
			<a
				className="ppa-button ppa-button-primary ppa-button-large"
				href={ login.href }
			>
				{ __( 'Log In to Continue', 'pressprimer-assignment' ) }
			</a>
			{ registerUrl && (
				<p className="ppa-register-prompt">
					{ __( 'Don’t have an account?', 'pressprimer-assignment' ) }{ ' ' }
					<a href={ registerUrl }>
						{ __( 'Register here', 'pressprimer-assignment' ) }
					</a>
				</p>
			) }
		</div>
	);
}

export function NoScreens( { homeUrl }: { homeUrl: string } ) {
	return (
		<State
			message={ __(
				'There’s nothing here for you yet.',
				'pressprimer-assignment'
			) }
		>
			<a className="ppa-button ppa-button-secondary" href={ homeUrl }>
				{ __( 'Back to the site', 'pressprimer-assignment' ) }
			</a>
		</State>
	);
}

/**
 * For a screen that doesn't exist or that the user can't open. It doesn't say which.
 *
 * @param props          Props.
 * @param props.navigate Navigate function.
 * @return The state.
 */
export function NotAvailable( { navigate }: { navigate: Navigate } ) {
	return (
		<State
			message={ __(
				'This page isn’t available.',
				'pressprimer-assignment'
			) }
		>
			<button
				type="button"
				className="ppa-button ppa-button-secondary"
				onClick={ () => navigate( '' ) }
			>
				{ __( 'Go to the dashboard', 'pressprimer-assignment' ) }
			</button>
		</State>
	);
}

/**
 * For a screen whose script never registered it. Only a reload fetches it again.
 *
 * @return The state.
 */
export function LoadFailed() {
	return (
		<State
			role="alert"
			message={ __(
				'This section couldn’t load.',
				'pressprimer-assignment'
			) }
		>
			<TryAgain onClick={ () => window.location.reload() } />
		</State>
	);
}

export function ScreenCrashed( { onRetry }: { onRetry: () => void } ) {
	return (
		<State
			role="alert"
			message={ __(
				'Something went wrong in this section.',
				'pressprimer-assignment'
			) }
		>
			<TryAgain onClick={ onRetry } />
		</State>
	);
}

/**
 * For data that couldn't be loaded, when asking again may work.
 *
 * @param props         Props.
 * @param props.onRetry Loads it again.
 * @return The state.
 */
export function NotLoaded( { onRetry }: { onRetry: () => void } ) {
	return (
		<State
			role="alert"
			message={ __(
				'Your submissions couldn’t load.',
				'pressprimer-assignment'
			) }
		>
			<TryAgain onClick={ onRetry } />
		</State>
	);
}

export function ScreenForbidden() {
	return (
		<State
			role="alert"
			message={ __(
				'You no longer have access to this.',
				'pressprimer-assignment'
			) }
		/>
	);
}

export function Skeleton() {
	return (
		<div className="ppa-shell-skeleton" role="status">
			<span className="screen-reader-text">
				{ __( 'Loading…', 'pressprimer-assignment' ) }
			</span>
			<span className="ppa-shell-skeleton-bar" />
			<span className="ppa-shell-skeleton-bar" />
			<span className="ppa-shell-skeleton-bar" />
		</div>
	);
}
