/**
 * Loads a submission for the grading and detail screens
 *
 * wp-admin prints the data on the page and passes it in. Without it, it's
 * fetched.
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Alert, Spin } from 'antd';
import { getErrorMessage } from '../shared/utils/errorMessage';
import { GradingProvider } from './GradingContext';

const getBody = () => document.body;

const getLoadErrorMessage = ( error ) => {
	switch ( error.data?.status ) {
		case 403:
			return error.code === 'rest_cookie_invalid_nonce'
				? __(
						'You’ve been signed out. Sign in again, then reload this page.',
						'pressprimer-assignment'
				  )
				: __(
						'You don’t have access to this submission.',
						'pressprimer-assignment'
				  );
		case 404:
			return __( 'Submission not found.', 'pressprimer-assignment' );
		default:
			return getErrorMessage(
				error,
				__( 'Failed to load submission.', 'pressprimer-assignment' )
			);
	}
};

/**
 * Submission loader
 *
 * @param {Object}   props                     Component props.
 * @param {number}   props.submissionId        Submission ID.
 * @param {string}   props.view                'grade' or 'detail'.
 * @param {string}   props.surface             'admin' or 'dashboard'.
 * @param {Object}   props.nav                 Navigation adapter.
 * @param {Object}   [props.data]              The screen's data, when the page has it.
 * @param {Function} [props.getPopupContainer] Returns the element popups belong in.
 * @param {Object}   [props.theme]             Ant Design's theme.
 * @param {Function} [props.onError]           Called with { status, code } when loading fails. The screen then shows nothing.
 * @param {Function} props.children            Gets the data and a function that loads the screen again, returns the screen.
 */
const SubmissionLoader = ( {
	submissionId,
	view,
	surface,
	nav,
	data: initialData,
	getPopupContainer = getBody,
	theme,
	onError,
	children,
} ) => {
	const [ data, setData ] = useState( initialData );
	const [ error, setError ] = useState( null );
	const [ attempt, setAttempt ] = useState( 0 );

	const reload = () => {
		setData( null );
		setAttempt( attempt + 1 );
	};

	useEffect( () => {
		if ( data ) {
			return;
		}

		let isCurrent = true;

		apiFetch( {
			path: addQueryArgs( `/ppa/v1/grading-data/${ submissionId }`, {
				view,
				surface,
			} ),
		} ).then(
			( response ) => isCurrent && setData( response ),
			( loadError ) => {
				if ( isCurrent ) {
					setError( loadError );
					onError?.( {
						status: loadError.data?.status || 0,
						code: loadError.code || '',
					} );
				}
			}
		);

		return () => {
			isCurrent = false;
		};
		// Once, and when asked: a screen for another submission is mounted again.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ attempt ] );

	// Front of the browser tab's title. wp-admin has it from the server.
	const title = 'dashboard' === surface ? data?.title : '';
	useEffect( () => {
		if ( ! title ) {
			return;
		}

		const pageTitle = document.title;
		const newTitle = `${ title } – ${ pageTitle }`;
		document.title = newTitle;

		return () => {
			// Not when the dashboard has changed it since.
			if ( document.title === newTitle ) {
				document.title = pageTitle;
			}
		};
	}, [ title ] );

	const context = useMemo(
		() => ( {
			surface,
			nav,
			site: data?.site,
			restNonce: data?.nonce || apiFetch.nonceMiddleware?.nonce || '',
			getPopupContainer,
			theme,
		} ),
		[ surface, nav, data, getPopupContainer, theme ]
	);

	if ( error ) {
		// The host shows its own.
		return onError ? null : (
			<Alert
				message={ getLoadErrorMessage( error ) }
				type="error"
				showIcon
			/>
		);
	}

	if ( ! data ) {
		return (
			<div
				role="status"
				style={ {
					display: 'flex',
					justifyContent: 'center',
					alignItems: 'center',
					minHeight: 400,
				} }
			>
				<Spin size="large" />
				<span className="screen-reader-text">
					{ __(
						'Loading the submission…',
						'pressprimer-assignment'
					) }
				</span>
			</div>
		);
	}

	return (
		<GradingProvider value={ context }>
			{ children( data, reload ) }
		</GradingProvider>
	);
};

export default SubmissionLoader;
