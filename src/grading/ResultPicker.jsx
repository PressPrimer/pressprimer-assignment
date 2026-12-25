/**
 * Choose a result, such as Competent, instead of a score
 *
 * @package
 * @since 3.0.0
 */

import {
	forwardRef,
	useId,
	useImperativeHandle,
	useRef,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, Radio, Tag } from 'antd';
import { findResult } from './results';
import ResultTag from './ResultTag';

/**
 * Say who suggests a result.
 *
 * @param {string} source 'rubric', 'ai', or a name to show as it is.
 * @param {string} label  The result's label.
 * @return {string} Text.
 */
const getSuggestionText = ( source, label ) => {
	if ( 'rubric' === source ) {
		return sprintf(
			/* translators: %s: a result, such as Competent */
			__( 'Rubric suggests: %s', 'pressprimer-assignment' ),
			label
		);
	}
	if ( 'ai' === source ) {
		return sprintf(
			/* translators: %s: a result, such as Competent */
			__( 'AI suggests: %s', 'pressprimer-assignment' ),
			label
		);
	}
	return sprintf(
		/* translators: 1: who suggests it, 2: a result, such as Competent */
		__( '%1$s suggests: %2$s', 'pressprimer-assignment' ),
		source,
		label
	);
};

/**
 * Result picker
 *
 * @param {Object}      props             Component props.
 * @param {Object[]}    props.scale       Results, in order.
 * @param {string|null} props.value       Key of the chosen result.
 * @param {Function}    props.onChange    Called with a key.
 * @param {Object}      props.suggestions Suggested keys, by who suggests them.
 * @param {Object|null} props.preview     From getResultPreview().
 * @param {boolean}     props.disabled    Whether the grade can't be changed.
 * @param {Object}      ref               Gets { focus( key ) }: to a result, or else the chosen or first one.
 */
const ResultPicker = (
	{ scale, value, onChange, suggestions, preview, disabled },
	ref
) => {
	const id = useId();
	const root = useRef( null );

	const focus = ( key ) => {
		const inputs = root.current.querySelectorAll( 'input[type="radio"]' );
		const index = scale.findIndex(
			( result ) => result.key === ( key || value )
		);

		inputs[ Math.max( index, 0 ) ]?.focus();
	};
	useImperativeHandle( ref, () => ( { focus } ) );

	return (
		<div className="ppa-result-picker" ref={ root }>
			<div id={ id } className="ppa-result-heading">
				{ __( 'Result', 'pressprimer-assignment' ) }
			</div>
			<Radio.Group
				className="ppa-result-options"
				role="radiogroup"
				aria-labelledby={ id }
				value={ value }
				onChange={ ( event ) => onChange( event.target.value ) }
				disabled={ disabled }
			>
				{ scale.map(
					( { key, label, description, passing }, index ) => (
						<Radio key={ key } value={ key }>
							<span className="ppa-result-label">
								<span className="ppa-result-name">
									<strong>{ label }</strong>
									{ passing && (
										<Tag color="success">
											{ __(
												'Passing',
												'pressprimer-assignment'
											) }
										</Tag>
									) }
								</span>
								{ ! disabled && (
									<kbd className="ppa-result-key" aria-hidden>
										{ index + 1 }
									</kbd>
								) }
							</span>
							{ description && (
								<span className="ppa-result-description">
									{ description }
								</span>
							) }
						</Radio>
					)
				) }
			</Radio.Group>

			<div className="ppa-result-suggestions" aria-live="polite">
				{ ! disabled &&
					Object.entries( suggestions ).map( ( [ source, key ] ) => (
						<div key={ source } className="ppa-result-suggestion">
							<span>
								{ getSuggestionText(
									source,
									findResult( scale, key ).label
								) }
							</span>
							{ key !== value && (
								<Button
									size="small"
									onClick={ () => {
										onChange( key );
										// This button goes away.
										focus( key );
									} }
								>
									{ __( 'Use', 'pressprimer-assignment' ) }
								</Button>
							) }
						</div>
					) ) }
			</div>

			{ preview && (
				<div className="ppa-pass-preview">
					<ResultTag { ...preview } />
				</div>
			) }
		</div>
	);
};

export default forwardRef( ResultPicker );
