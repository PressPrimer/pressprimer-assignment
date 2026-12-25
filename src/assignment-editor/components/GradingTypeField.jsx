/**
 * Points or qualitative
 *
 * @package
 * @since 3.0.0
 */

import { useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Alert, Form, Segmented } from 'antd';
import { useEditorContext } from '../EditorContext';
import { isQualitativeType } from '../gradingScale';

/**
 * Grading type
 *
 * Late penalties need points, so choosing Qualitative turns one off, and
 * choosing Points again before saving turns it back on.
 *
 * @param {Object}  props               Component props.
 * @param {boolean} props.isQualitative Whether Qualitative is chosen.
 */
const GradingTypeField = ( { isQualitative } ) => {
	const { data, form } = useEditorContext();
	const isLocked = data.grading_locks?.graded > 0;
	const [ penaltyWasOff, setPenaltyWasOff ] = useState( false );
	const cutoffBefore = useRef( false );

	const handleChange = ( type ) => {
		if ( isQualitativeType( type ) ) {
			if ( 'penalty' === form.getFieldValue( 'late_policy' ) ) {
				cutoffBefore.current = form.getFieldValue(
					'late_cutoff_enabled'
				);
				form.setFieldsValue( {
					late_policy: 'accept',
					// Submissions still close when they did.
					late_cutoff_enabled: form.getFieldValue(
						'late_penalty_cutoff_enabled'
					),
				} );
				setPenaltyWasOff( true );
			}
			return;
		}

		if ( penaltyWasOff ) {
			if ( 'accept' === form.getFieldValue( 'late_policy' ) ) {
				form.setFieldsValue( {
					late_policy: 'penalty',
					late_penalty_cutoff_enabled: form.getFieldValue(
						'late_cutoff_enabled'
					),
					late_cutoff_enabled: cutoffBefore.current,
				} );
			}
			setPenaltyWasOff( false );
		}
	};

	let help = __( 'Submissions get a score.', 'pressprimer-assignment' );
	if ( isQualitative ) {
		help = __(
			'Submissions get a result, such as Competent, instead of a score.',
			'pressprimer-assignment'
		);
	}
	if ( isLocked ) {
		help = __(
			'This assignment has graded submissions, so its grading type can’t change.',
			'pressprimer-assignment'
		);
	}

	return (
		<>
			<Form.Item
				label={ __( 'Grading Type', 'pressprimer-assignment' ) }
				name="grading_type"
				extra={ help }
			>
				<Segmented
					className="ppa-grading-type"
					name="ppa-grading-type"
					aria-label={ __(
						'Grading Type',
						'pressprimer-assignment'
					) }
					disabled={ isLocked }
					onChange={ handleChange }
					options={ [
						{
							value: 'points',
							label: __( 'Points', 'pressprimer-assignment' ),
						},
						{
							value: 'qualitative',
							label: __(
								'Qualitative',
								'pressprimer-assignment'
							),
						},
					] }
				/>
			</Form.Item>

			{ isQualitative && penaltyWasOff && (
				<Alert
					className="ppa-penalty-notice"
					type="warning"
					showIcon
					role="status"
					style={ { marginBottom: 24, maxWidth: 500 } }
					message={ __(
						'Late penalties need points, so this assignment now accepts late submissions with no penalty. You can change this on the Scheduling tab.',
						'pressprimer-assignment'
					) }
				/>
			) }
		</>
	);
};

export default GradingTypeField;
