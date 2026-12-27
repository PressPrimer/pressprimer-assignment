/**
 * Deleting on the Assignments list
 *
 * Asks first, says how many submissions go with it, and shows the progress.
 * The list itself is a WP_List_Table.
 *
 * @package
 * @since 3.0.0
 */

import { createRoot } from '@wordpress/element';
import { ConfigProvider } from 'antd';
import DeleteDialog from './DeleteDialog';

document.addEventListener( 'DOMContentLoaded', () => {
	const el = document.createElement( 'div' );
	document.body.append( el );
	const root = createRoot( el );
	let count = 0;

	const ask = ( links ) => {
		const assignments = links.map( ( { dataset } ) => ( {
			id: Number( dataset.id ),
			title: dataset.title,
			submissions: Number( dataset.submissions ),
			refused: dataset.refused,
		} ) );

		count++;
		root.render(
			<ConfigProvider
				direction={ 'rtl' === document.dir ? 'rtl' : 'ltr' }
			>
				<DeleteDialog key={ count } assignments={ assignments } />
			</ConfigProvider>
		);
	};

	document.addEventListener( 'click', ( event ) => {
		const link = event.target.closest( 'a.ppa-delete-assignment' );

		if ( link ) {
			event.preventDefault();
			ask( [ link ] );
		}
	} );

	document.addEventListener( 'submit', ( event ) => {
		const name = { doaction: 'action', doaction2: 'action2' }[
			event.submitter?.id
		];
		const form = event.target;

		if ( ! name || 'delete' !== form.elements[ name ]?.value ) {
			return;
		}

		const links = [
			...form.querySelectorAll( 'input[name="assignments[]"]:checked' ),
		]
			.map( ( box ) =>
				box.closest( 'tr' ).querySelector( 'a.ppa-delete-assignment' )
			)
			.filter( Boolean );

		if ( links.length ) {
			event.preventDefault();
			ask( links );
		}
	} );
} );
