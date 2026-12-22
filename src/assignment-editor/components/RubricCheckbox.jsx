/**
 * Turns Educator 2.x's rubric on and off
 *
 * @package
 * @since 3.0.0
 */

import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Checkbox, Popconfirm } from 'antd';

/**
 * Rubric checkbox
 *
 * @param {Object}   props              Component props.
 * @param {string}   props.id           Field ID. From Form.Item.
 * @param {boolean}  props.checked      Whether the rubric is on. From Form.Item.
 * @param {Function} props.onChange     Called with the new state. From Form.Item.
 * @param {boolean}  props.needsConfirm Whether turning it off deletes a stored rubric.
 * @param {*}        props.children     Label.
 */
const RubricCheckbox = ( {
	id,
	checked,
	onChange,
	needsConfirm,
	children,
} ) => {
	const [ isAsking, setIsAsking ] = useState( false );

	return (
		<Popconfirm
			open={ isAsking }
			placement="topLeft"
			onOpenChange={ ( open ) => ! open && setIsAsking( false ) }
			title={ __(
				'Turning off the rubric deletes it and every rubric grade on this assignment.',
				'pressprimer-assignment'
			) }
			description={ __(
				'This happens when you save.',
				'pressprimer-assignment'
			) }
			okText={ __( 'Turn off', 'pressprimer-assignment' ) }
			okButtonProps={ { danger: true } }
			cancelText={ __( 'Keep the rubric', 'pressprimer-assignment' ) }
			onConfirm={ () => onChange( false ) }
			styles={ { root: { maxWidth: 360 } } }
		>
			<Checkbox
				id={ id }
				checked={ checked }
				onChange={ ( event ) => {
					if ( ! event.target.checked && needsConfirm ) {
						setIsAsking( true );
					} else {
						onChange( event.target.checked );
					}
				} }
			>
				{ children }
			</Checkbox>
		</Popconfirm>
	);
};

export default RubricCheckbox;
