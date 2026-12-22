/**
 * Dashboard block
 *
 * The editor shows a static placeholder, never the live app. The page itself
 * is rendered in PHP by PressPrimer_Assignment_Shell::render().
 *
 * @package
 * @since 3.0.0
 */

import { registerBlockType, getBlockType } from '@wordpress/blocks';
import { useBlockProps } from '@wordpress/block-editor';
import { Placeholder } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

/**
 * Editor placeholder.
 *
 * @param {Object} props      Block props.
 * @param {string} props.name Block name.
 * @return {JSX.Element} The placeholder.
 */
function Edit( { name } ) {
	return (
		<div { ...useBlockProps() }>
			<Placeholder
				icon="dashboard"
				// The title registered in PHP carries the white-label name.
				label={ getBlockType( name )?.title }
				instructions={ __(
					'The dashboard appears here on the published page. A page can have only one.',
					'pressprimer-assignment'
				) }
			/>
		</div>
	);
}

registerBlockType( 'pressprimer-assignment/dashboard', {
	edit: Edit,
	save: () => null,
} );
