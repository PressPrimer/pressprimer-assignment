/**
 * Asks whether to delete assignments, then deletes them
 *
 * Each request deletes some of an assignment's submissions, so a large one
 * takes several. If it's stopped halfway, the list offers "Finish deleting".
 *
 * @package
 * @since 3.0.0
 */

import { useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { Alert, Button, Modal, Progress } from 'antd';
import { getErrorMessage } from '../shared/utils/errorMessage';

const formatNumber = ( number ) =>
	number.toLocaleString( document.documentElement.lang || undefined );

const showList = ( args = {} ) => {
	window.location.href = addQueryArgs(
		window.pressprimerAssignmentAdmin.listUrl,
		args
	);
};

const getTitle = ( assignments, submissions ) => {
	if ( assignments.length > 1 ) {
		return sprintf(
			/* translators: %s: number of assignments */
			_n(
				'Delete %s assignment?',
				'Delete %s assignments?',
				assignments.length,
				'pressprimer-assignment'
			),
			formatNumber( assignments.length )
		);
	}

	return submissions
		? sprintf(
				/* translators: %s: number of submissions */
				_n(
					'Delete this assignment and its %s submission?',
					'Delete this assignment and its %s submissions?',
					submissions,
					'pressprimer-assignment'
				),
				formatNumber( submissions )
		  )
		: __( 'Delete this assignment?', 'pressprimer-assignment' );
};

const getWarning = ( assignments, submissions ) => {
	if ( ! submissions ) {
		return __( 'This can’t be undone.', 'pressprimer-assignment' );
	}

	return assignments.length > 1
		? sprintf(
				/* translators: %s: number of submissions */
				_n(
					'Their %s submission is deleted too, with its files, grade and feedback. This can’t be undone.',
					'Their %s submissions are deleted too, with their files, grades and feedback. This can’t be undone.',
					submissions,
					'pressprimer-assignment'
				),
				formatNumber( submissions )
		  )
		: _n(
				'The submission’s files, grade and feedback are deleted too. This can’t be undone.',
				'The submissions’ files, grades and feedback are deleted too. This can’t be undone.',
				submissions,
				'pressprimer-assignment'
		  );
};

/**
 * The dialog
 *
 * @param {Object}   props             Component props.
 * @param {Object[]} props.assignments Each with id, title, submissions and refused: why this user can't delete it, or ''.
 */
const DeleteDialog = ( { assignments } ) => {
	const allowed = assignments.filter( ( { refused } ) => ! refused );
	const refused = assignments.filter( ( item ) => item.refused );
	const submissions = allowed.reduce( ( sum, a ) => sum + a.submissions, 0 );

	const [ isOpen, setIsOpen ] = useState( true );
	const [ step, setStep ] = useState( 'ask' );
	const [ percent, setPercent ] = useState( 0 );
	const [ errors, setErrors ] = useState( [] );
	const isStopping = useRef( false );
	const [ hasStopped, setHasStopped ] = useState( false );

	const deleteAll = async () => {
		setStep( 'delete' );

		const failed = [];
		let deleted = 0;

		for ( const [ index, { id, title } ] of allowed.entries() ) {
			let total = 0;
			let remaining = 1;

			while ( remaining > 0 && ! isStopping.current ) {
				try {
					const result = await apiFetch( {
						path: `/ppa/v1/assignments/${ id }`,
						method: 'DELETE',
					} );
					remaining = result.remaining;
				} catch ( error ) {
					// Someone else may have finished it.
					if ( 404 !== error?.data?.status ) {
						failed.push( {
							id,
							title,
							text: getErrorMessage(
								error || {},
								__(
									'It couldn’t be deleted.',
									'pressprimer-assignment'
								)
							),
						} );
						break;
					}
					remaining = 0;
				}

				// The first answer comes after the first batch.
				total = total || remaining + 25;
				setPercent(
					Math.floor(
						( 100 * ( index + 1 - remaining / total ) ) /
							allowed.length
					)
				);
			}

			if ( 0 === remaining ) {
				deleted++;
			}

			if ( isStopping.current ) {
				break;
			}
		}

		if ( failed.length ) {
			setErrors( failed );
			setStep( 'failed' );
		} else {
			showList( deleted ? { deleted } : {} );
		}
	};

	const stop = () => {
		isStopping.current = true;
		setHasStopped( true );
	};

	if ( 'delete' === step ) {
		return (
			<Modal
				open
				title={ __( 'Deleting…', 'pressprimer-assignment' ) }
				closable={ false }
				keyboard={ false }
				maskClosable={ false }
				footer={
					<Button onClick={ stop } loading={ hasStopped }>
						{ __( 'Stop', 'pressprimer-assignment' ) }
					</Button>
				}
			>
				<Progress
					percent={ percent }
					status="active"
					aria-label={ __( 'Progress', 'pressprimer-assignment' ) }
				/>
				<p>
					{ __(
						'Keep this page open. If it stops, choose “Finish deleting” in the list.',
						'pressprimer-assignment'
					) }
				</p>
			</Modal>
		);
	}

	if ( 'failed' === step ) {
		return (
			<Modal
				open
				title={ __(
					'Not everything was deleted',
					'pressprimer-assignment'
				) }
				onCancel={ () => showList() }
				footer={
					<Button type="primary" onClick={ () => showList() }>
						{ __( 'Back to the list', 'pressprimer-assignment' ) }
					</Button>
				}
			>
				{ errors.map( ( { id, title, text } ) => (
					<Alert
						key={ id }
						type="error"
						showIcon
						message={ title }
						description={ text }
					/>
				) ) }
			</Modal>
		);
	}

	const close = () => setIsOpen( false );

	// Nothing to ask.
	if ( ! allowed.length ) {
		return (
			<Modal
				open={ isOpen }
				title={ _n(
					'You can’t delete this assignment',
					'You can’t delete these assignments',
					refused.length,
					'pressprimer-assignment'
				) }
				onCancel={ close }
				footer={
					<Button type="primary" onClick={ close }>
						{ __( 'OK', 'pressprimer-assignment' ) }
					</Button>
				}
			>
				{ refused.map( ( item ) => (
					<p key={ item.id }>
						{ refused.length > 1 && (
							<>
								<strong>{ item.title }</strong>
								<br />
							</>
						) }
						{ item.refused }
					</p>
				) ) }
			</Modal>
		);
	}

	return (
		<Modal
			open={ isOpen }
			title={ getTitle( allowed, submissions ) }
			onCancel={ close }
			onOk={ deleteAll }
			okText={ __( 'Delete', 'pressprimer-assignment' ) }
			okButtonProps={ { danger: true } }
			cancelText={ __( 'Cancel', 'pressprimer-assignment' ) }
		>
			{ 1 === allowed.length && (
				<p>
					<strong>{ allowed[ 0 ].title }</strong>
				</p>
			) }
			<p>{ getWarning( allowed, submissions ) }</p>
			{ refused.length > 0 && (
				<p>
					{ sprintf(
						/* translators: %s: number of assignments */
						_n(
							'%s assignment you chose stays: it has submissions, and only an administrator can delete it.',
							'%s assignments you chose stay: they have submissions, and only an administrator can delete them.',
							refused.length,
							'pressprimer-assignment'
						),
						formatNumber( refused.length )
					) }
				</p>
			) }
		</Modal>
	);
};

export default DeleteDialog;
