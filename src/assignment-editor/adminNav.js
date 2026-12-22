/**
 * wp-admin navigation adapter
 *
 * The editor navigates only through a `nav` adapter. This one goes to the
 * wp-admin pages. On the front-end dashboard the host supplies its own, so the
 * editor never builds a wp-admin address there.
 *
 * @package
 * @since 3.0.0
 */

const PAGES = {
	assignment: 'pressprimer-assignment-assignments',
};

/**
 * Build the wp-admin navigation adapter.
 *
 * @param {string} adminUrl The wp-admin address, with a trailing slash.
 * @return {Object} Adapter with list, edit, afterCreate, editUrl and back.
 */
export const createAdminNav = ( adminUrl ) => {
	const listUrl = ( type ) =>
		`${ adminUrl }admin.php?page=${ PAGES[ type ] }`;
	const editUrl = ( type, id ) =>
		`${ listUrl( type ) }&action=edit&${ type }=${ id }`;

	/**
	 * Go to an item's editor.
	 *
	 * @param {string}  type            Item type.
	 * @param {number}  id              Item ID.
	 * @param {Object}  options         Options.
	 * @param {boolean} options.replace Only change the address, without loading the page. For the first save of a new item.
	 */
	const edit = ( type, id, { replace = false } = {} ) => {
		if ( replace ) {
			window.history.replaceState( {}, '', editUrl( type, id ) );
		} else {
			window.location.href = editUrl( type, id );
		}
	};

	return {
		list: ( type ) => {
			window.location.href = listUrl( type );
		},
		edit,
		afterCreate: ( type, id ) => edit( type, id, { replace: true } ),
		editUrl,
		back: () => window.history.back(),
	};
};
