/**
 * Result scale editor
 *
 * The results a qualitative assignment is graded with, in the order students
 * and graders see them.
 *
 * @package
 * @since 3.0.0
 */

import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Button,
	Flex,
	Form,
	Input,
	Select,
	Space,
	Switch,
	Tooltip,
	Typography,
	theme,
} from 'antd';
import {
	ArrowDownOutlined,
	ArrowUpOutlined,
	DeleteOutlined,
	PlusOutlined,
} from '@ant-design/icons';
import { useEditorContext } from '../EditorContext';
import {
	CUSTOM,
	MAX_DESCRIPTION_LENGTH,
	MAX_LABEL_LENGTH,
	MAX_RESULTS,
	MIN_RESULTS,
	findPreset,
} from '../gradingScale';

const { Text } = Typography;

const NAME = 'grading_scale';

/**
 * At least one result passes and at least one doesn't.
 *
 * @param {Object}   rule  Ant Design rule.
 * @param {Object[]} scale Results.
 * @return {Promise} Rejects with the message to show.
 */
const checkPassing = async ( rule, scale = [] ) => {
	const passing = scale.filter( ( entry ) => entry?.passing ).length;

	if ( 0 === passing ) {
		throw new Error(
			__(
				'At least one result must count as passing.',
				'pressprimer-assignment'
			)
		);
	}

	if ( passing === scale.length ) {
		throw new Error(
			__(
				'At least one result must not count as passing.',
				'pressprimer-assignment'
			)
		);
	}
};

/**
 * One result.
 *
 * @param {Object}   props           Component props.
 * @param {number}   props.name      Its place in the form's list, from 0.
 * @param {number}   props.total     How many results there are.
 * @param {number}   props.usedCount Submissions the result was given to.
 * @param {Function} props.onMove    Called with -1 for up or 1 for down.
 * @param {Function} props.onRemove  Called to remove it.
 * @param {Function} props.onPassing Called after "Counts as passing" changes.
 */
const ResultRow = ( {
	name,
	total,
	usedCount,
	onMove,
	onRemove,
	onPassing,
} ) => {
	const { token } = theme.useToken();
	const place = name + 1;

	const canRemove = total > MIN_RESULTS && ! usedCount;
	const upLabel = sprintf(
		/* translators: %d: a result's place on the scale */
		__( 'Move result %d up', 'pressprimer-assignment' ),
		place
	);
	const downLabel = sprintf(
		/* translators: %d: a result's place on the scale */
		__( 'Move result %d down', 'pressprimer-assignment' ),
		place
	);
	const removeLabel = sprintf(
		/* translators: %d: a result's place on the scale */
		__( 'Remove result %d', 'pressprimer-assignment' ),
		place
	);

	return (
		<div
			className="ppa-scale-result"
			role="group"
			aria-label={ sprintf(
				/* translators: %d: a result's place on the scale */
				__( 'Result %d', 'pressprimer-assignment' ),
				place
			) }
			style={ {
				marginBottom: 12,
				padding: 12,
				border: `1px solid ${ token.colorBorderSecondary }`,
				borderRadius: token.borderRadius,
			} }
		>
			<Flex gap="small" align="flex-start" justify="space-between">
				<Form.Item
					name={ [ name, 'label' ] }
					style={ { flex: '0 1 300px', marginBottom: 8 } }
					validateTrigger="onBlur"
					rules={ [
						{
							required: true,
							whitespace: true,
							message: sprintf(
								/* translators: %d: a result's place on the scale */
								__(
									'Result %d needs a label.',
									'pressprimer-assignment'
								),
								place
							),
						},
					] }
				>
					<Input
						size="small"
						maxLength={ MAX_LABEL_LENGTH }
						placeholder={ __(
							'e.g., "Competent"',
							'pressprimer-assignment'
						) }
						aria-label={ sprintf(
							/* translators: %d: a result's place on the scale */
							__( 'Result %d label', 'pressprimer-assignment' ),
							place
						) }
					/>
				</Form.Item>

				<Space size={ 0 }>
					<Button
						type="text"
						size="small"
						icon={ <ArrowUpOutlined /> }
						disabled={ 0 === name }
						onClick={ () => onMove( -1 ) }
						title={ upLabel }
						aria-label={ upLabel }
						data-move="up"
					/>
					<Button
						type="text"
						size="small"
						icon={ <ArrowDownOutlined /> }
						disabled={ place === total }
						onClick={ () => onMove( 1 ) }
						title={ downLabel }
						aria-label={ downLabel }
						data-move="down"
					/>
					<Button
						type="text"
						size="small"
						danger
						icon={ <DeleteOutlined /> }
						disabled={ ! canRemove }
						onClick={ onRemove }
						title={ removeLabel }
						aria-label={ removeLabel }
					/>
				</Space>
			</Flex>

			<Form.Item
				name={ [ name, 'description' ] }
				style={ { maxWidth: 500, marginBottom: 8 } }
			>
				<Input.TextArea
					rows={ 2 }
					maxLength={ MAX_DESCRIPTION_LENGTH }
					placeholder={ __(
						'What this result means (optional). Students see this.',
						'pressprimer-assignment'
					) }
					aria-label={ sprintf(
						/* translators: %d: a result's place on the scale */
						__( 'Result %d description', 'pressprimer-assignment' ),
						place
					) }
				/>
			</Form.Item>

			<Space>
				<Form.Item
					name={ [ name, 'passing' ] }
					valuePropName="checked"
					noStyle
				>
					<Switch
						size="small"
						disabled={ usedCount > 0 }
						onChange={ onPassing }
						aria-label={ sprintf(
							/* translators: %d: a result's place on the scale */
							__(
								'Result %d counts as passing',
								'pressprimer-assignment'
							),
							place
						) }
					/>
				</Form.Item>
				<span aria-hidden="true">
					{ __( 'Counts as passing', 'pressprimer-assignment' ) }
				</span>
			</Space>

			{ usedCount > 0 && (
				<Text
					type="secondary"
					style={ { display: 'block', marginTop: 8, fontSize: 12 } }
				>
					{ sprintf(
						/* translators: %d: number of submissions */
						_n(
							'Given to %d submission, so it can’t be removed, and whether it counts as passing can’t change.',
							'Given to %d submissions, so it can’t be removed, and whether it counts as passing can’t change.',
							usedCount,
							'pressprimer-assignment'
						),
						usedCount
					) }
				</Text>
			) }
		</div>
	);
};

/**
 * Result scale editor
 */
const ScaleEditor = () => {
	const { data, form, markDirty } = useEditorContext();
	const presets = data.grading_presets;
	const usedCounts = data.grading_locks?.results || {};

	const scale =
		Form.useWatch( NAME, { form, preserve: true } ) ||
		form.getFieldValue( NAME );

	// "Custom" shows as soon as the results differ from every preset. Picking
	// it keeps them, or brings back the author's own.
	const [ isCustom, setIsCustom ] = useState( false );
	const ownScale = useRef( null );
	const match = findPreset( presets, scale );
	const preset = isCustom ? CUSTOM : match;

	const hasUsedResults = scale.some( ( { key } ) => usedCounts[ key ] );

	const handlePreset = ( key ) => {
		if ( CUSTOM === key ) {
			if ( ownScale.current ) {
				form.setFieldValue( NAME, ownScale.current );
				markDirty();
			}
			setIsCustom( true );
			return;
		}

		if ( CUSTOM === match ) {
			ownScale.current = scale;
		}
		form.setFieldValue(
			NAME,
			presets.find( ( item ) => item.key === key ).scale
		);
		setIsCustom( false );
		markDirty();
	};

	// Moving or removing a result can take the button that had the focus, and a
	// new result needs its label.
	const listRef = useRef( null );
	const [ focusTarget, setFocusTarget ] = useState( null );

	useEffect( () => {
		if ( ! focusTarget ) {
			return;
		}
		const row =
			listRef.current.querySelectorAll( '.ppa-scale-result' )[
				focusTarget.row
			];
		(
			row?.querySelector( focusTarget.selector ) ||
			row?.querySelector( '[data-move]:not(:disabled)' )
		)?.focus();
	}, [ focusTarget ] );

	return (
		<div className="ppa-scale-editor" ref={ listRef }>
			<Form.Item
				label={ __( 'Result Scale', 'pressprimer-assignment' ) }
				htmlFor="ppa-scale-preset"
				extra={
					hasUsedResults
						? __(
								'Some of these results have already been given, so you can’t switch to another scale.',
								'pressprimer-assignment'
						  )
						: __(
								'Pick a scale to start from, then change anything you like.',
								'pressprimer-assignment'
						  )
				}
			>
				<Select
					id="ppa-scale-preset"
					style={ { width: 300 } }
					value={ preset }
					onChange={ handlePreset }
					disabled={ hasUsedResults }
					options={ [
						...presets.map( ( { key, label } ) => ( {
							value: key,
							label,
						} ) ),
						{
							value: CUSTOM,
							label: __( 'Custom', 'pressprimer-assignment' ),
						},
					] }
				/>
			</Form.Item>

			<Form.List name={ NAME } rules={ [ { validator: checkPassing } ] }>
				{ ( fields, { add, remove, move }, { errors } ) => {
					const recheck = () => {
						if ( errors.length ) {
							form.validateFields( [ NAME ] ).catch( () => {} );
						}
					};

					return (
						<>
							{ fields.map( ( { key, name } ) => (
								<ResultRow
									key={ key }
									name={ name }
									total={ fields.length }
									usedCount={
										usedCounts[ scale[ name ]?.key ] || 0
									}
									onMove={ ( step ) => {
										move( name, name + step );
										setFocusTarget( {
											row: name + step,
											selector: `[data-move="${
												step < 0 ? 'up' : 'down'
											}"]:not(:disabled)`,
										} );
									} }
									onRemove={ () => {
										remove( name );
										setFocusTarget( {
											row: Math.min(
												name,
												fields.length - 2
											),
											selector:
												'[data-move]:not(:disabled)',
										} );
										recheck();
									} }
									onPassing={ recheck }
								/>
							) ) }

							<Form.Item>
								<Tooltip
									title={
										fields.length >= MAX_RESULTS
											? sprintf(
													/* translators: %d: number of results */
													__(
														'A scale can have at most %d results.',
														'pressprimer-assignment'
													),
													MAX_RESULTS
											  )
											: undefined
									}
								>
									<Button
										icon={ <PlusOutlined /> }
										disabled={
											fields.length >= MAX_RESULTS
										}
										onClick={ () => {
											add( {
												label: '',
												description: '',
												passing: false,
											} );
											setFocusTarget( {
												row: fields.length,
												selector: 'input',
											} );
										} }
									>
										{ __(
											'Add Result',
											'pressprimer-assignment'
										) }
									</Button>
								</Tooltip>
								<Form.ErrorList errors={ errors } />
							</Form.Item>
						</>
					);
				} }
			</Form.List>
		</div>
	);
};

export default ScaleEditor;
