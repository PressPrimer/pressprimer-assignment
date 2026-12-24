/**
 * Puts the assignment editor in a page's element
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Alert, Spin } from 'antd';
import AssignmentEditor from '../assignment-editor/components/AssignmentEditor';
import { mountScreen } from '../shared/mountScreen';

/** What a host's nav doesn't have does nothing. */
const EMPTY_NAV = {
	list: () => {},
	edit: () => {},
	afterCreate: () => {},
	editUrl: () => '',
	back: () => {},
};

/**
 * Fetches the editor's data, then shows the editor.
 *
 * @param {Object} props         Component props.
 * @param {Object} props.options Options from mount().
 * @param {Object} props.theme   Ant Design's theme.
 */
const MountedEditor = ( { options, theme } ) => {
	const {
		id = 0,
		surface,
		nav,
		initial,
		onError,
		onSaved,
		onDirtyChange,
	} = options;
	const [ data, setData ] = useState( null );
	const [ hasFailed, setHasFailed ] = useState( false );

	useEffect( () => {
		let isCurrent = true;

		apiFetch( {
			path: addQueryArgs( `/ppa/v1/editor-data/assignment/${ id }`, {
				surface,
				template: initial?.template,
			} ),
		} ).then(
			( response ) => isCurrent && setData( response ),
			( error ) => {
				if ( ! isCurrent ) {
					return;
				}

				setHasFailed( true );
				onError?.( {
					status: error.data?.status || 0,
					code: error.code || '',
				} );
			}
		);

		return () => {
			isCurrent = false;
		};
		// Once: to show another assignment, a host mounts again.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	if ( hasFailed ) {
		return onError ? null : (
			<Alert
				type="error"
				showIcon
				message={ __(
					'The assignment couldn’t be loaded. Reload the page to try again.',
					'pressprimer-assignment'
				) }
			/>
		);
	}

	return data ? (
		<AssignmentEditor
			data={ data }
			surface={ surface }
			nav={ nav }
			theme={ theme }
			onSaved={ onSaved }
			onDirtyChange={ onDirtyChange }
		/>
	) : (
		<div role="status" style={ { padding: 48, textAlign: 'center' } }>
			<Spin size="large" />
			<span className="screen-reader-text">
				{ __( 'Loading the assignment…', 'pressprimer-assignment' ) }
			</span>
		</div>
	);
};

/**
 * Show the assignment editor.
 *
 * After the first save of a new assignment, the editor calls
 * nav.edit( 'assignment', id, { replace: true } ) and stays open. Update the
 * address then, but don't mount again.
 *
 * @param {Element}  el                      Element to fill. An editor already in it is replaced.
 * @param {Object}   options                 Options.
 * @param {string}   options.type            'assignment'.
 * @param {number}   [options.id]            Assignment ID. Default 0, a new one.
 * @param {string}   [options.surface]       Default 'dashboard'.
 * @param {Object}   [options.nav]           Where the editor goes: list, edit, afterCreate, editUrl and back.
 * @param {Object}   [options.initial]       For a new one: { template }, a sample assignment's key.
 * @param {Function} [options.onSaved]       Called with the ppa-assignment-saved event's detail.
 * @param {Function} [options.onError]       Called with { status, code } when the assignment can't be opened. The editor then shows nothing.
 * @param {Function} [options.onDirtyChange] Called with true or false when unsaved changes appear or go.
 * @return {Function} Removes the editor.
 */
export const mount = ( el, options ) => {
	if ( 'assignment' !== options.type ) {
		throw new TypeError( `Unknown editor type: ${ options.type }` );
	}

	return mountScreen(
		el,
		options,
		EMPTY_NAV,
		( screenOptions, { theme } ) => (
			<MountedEditor options={ screenOptions } theme={ theme } />
		)
	);
};
