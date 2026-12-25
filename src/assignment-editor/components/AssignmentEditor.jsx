/**
 * Assignment Editor - Main Component
 *
 * @package
 * @since 1.0.0
 */

import { useCallback, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Form,
	Button,
	message,
	Modal,
	Spin,
	Space,
	Typography,
	Alert,
	Divider,
	Tabs,
} from 'antd';
import {
	SaveOutlined,
	CloseOutlined,
	CopyOutlined,
	QuestionCircleOutlined,
} from '@ant-design/icons';

import { EditorProvider } from '../EditorContext';
import { useDirtyTracker } from '../../shared/utils/dirty';
import { emitDuplicated, emitSaved } from '../events';
import { getInitialValues } from '../initialValues';
import { isQualitativeType } from '../gradingScale';
import { buildPayload, getChanges } from '../payload';
import { hasSlot, useSlotHost, useVisibleSlots } from '../slots';
import {
	getLegacyAfterSave,
	getLegacyRubricEditor,
	setLegacyAssignmentId,
} from '../legacyAddons';
import { getErrorMessage } from '../../shared/utils/errorMessage';
import { getPopupContainer as getShellPopupContainer } from '../../shell/theme';
import SettingsPanel from './SettingsPanel';
import SchedulingPanel from './SchedulingPanel';
import FileSettingsPanel from './FileSettingsPanel';
import CategoriesPanel from './CategoriesPanel';
import EditorSlot from './EditorSlot';

const { Title, Paragraph } = Typography;

const NO_THEME = {};

/** The fields that aren't on the Settings tab. */
const FIELD_TABS = {
	allowed_file_types: 'file-settings',
	max_file_size: 'file-settings',
	max_files: 'file-settings',
	due_at: 'scheduling',
	late_policy: 'scheduling',
	late_penalty_percent: 'scheduling',
	late_penalty_basis: 'scheduling',
	late_penalty_schedule: 'scheduling',
	late_cutoff_value: 'scheduling',
};

const getFieldTab = ( name ) => FIELD_TABS[ name ] || 'settings';

/**
 * Main Assignment Editor Component
 *
 * @param {Object}   props                 Component props.
 * @param {Object}   props.data            What to start with, from the editor data service.
 * @param {string}   props.surface         Where the editor runs: 'admin' or 'dashboard'.
 * @param {Object}   props.nav             Navigation adapter (see adminNav.js).
 * @param {Object}   [props.theme]         Ant Design theme, for add-on panels.
 * @param {Function} [props.onSaved]       Called after each save with the saved event's detail.
 * @param {Function} [props.onDirtyChange] Called with true or false when unsaved changes appear or go.
 */
const AssignmentEditor = ( {
	data: assignmentData,
	surface,
	nav,
	theme = NO_THEME,
	onSaved,
	onDirtyChange,
} ) => {
	const dirty = useDirtyTracker( onDirtyChange );
	const [ modal, modalHolder ] = Modal.useModal();
	const [ form ] = Form.useForm();
	const [ saving, setSaving ] = useState( false );
	const [ duplicating, setDuplicating ] = useState( false );
	const [ currentId, setCurrentId ] = useState(
		parseInt( assignmentData.id, 10 ) || 0
	);
	const [ activeTab, setActiveTab ] = useState( 'settings' );
	const [ selectedCategories, setSelectedCategories ] = useState(
		assignmentData.categories || []
	);
	const [ rubricData, setRubricData ] = useState(
		assignmentData.rubric || null
	);
	const [ initialValues ] = useState( () =>
		getInitialValues( assignmentData )
	);

	// What's stored, to compare with when saving. Empty until it's created.
	const savedPayload = useRef(
		assignmentData.id
			? buildPayload( initialValues, selectedCategories )
			: {}
	);
	const [ hasSavedRubric, setHasSavedRubric ] = useState(
		!! initialValues.rubric_enabled
	);

	// Every value, with or without a field on screen. The form itself is
	// empty until it renders.
	const getValues = useCallback(
		() => ( { ...initialValues, ...form.getFieldsValue( true ) } ),
		[ form, initialValues ]
	);
	const { host: slotHost, fieldStates } = useSlotHost(
		form,
		getValues,
		dirty.markDirty
	);

	// Pop-ups go inside the dashboard, so that its styles reach them.
	const containerRef = useRef( null );
	const getPopupContainer = useCallback(
		() => getShellPopupContainer( containerRef.current ),
		[]
	);

	const isNew = ! currentId;

	const editorContext = useMemo(
		() => ( {
			data: assignmentData,
			site: assignmentData.site,
			surface,
			nav,
			markDirty: dirty.markDirty,
			form,
			getValues,
			entityId: currentId,
			slotHost,
			fieldStates,
			getPopupContainer,
			theme,
		} ),
		[
			assignmentData,
			surface,
			nav,
			dirty,
			form,
			getValues,
			currentId,
			slotHost,
			fieldStates,
			getPopupContainer,
			theme,
		]
	);
	const tabSlots = useVisibleSlots( 'assignment.tab', editorContext );

	/**
	 * Save what 2.x add-ons keep for the assignment.
	 *
	 * @param {number} id     Assignment ID.
	 * @param {Object} values Form values.
	 * @return {Promise<Object[]>} Failures, as { label, error }.
	 */
	const saveLegacyAddons = async ( id, values ) => {
		const failures = [];

		// Educator's rubric. Only when its rubric editor was on the page:
		// otherwise the box wasn't shown, and an unchecked value doesn't mean
		// the author wants the rubric deleted.
		if (
			! isQualitativeType( values.grading_type ) &&
			getLegacyRubricEditor( surface ) &&
			! hasSlot( 'assignment.grading', 'educator-rubric', surface )
		) {
			const path = `/ppae/v1/assignments/${ id }/rubric`;

			const addFailure = ( error ) =>
				failures.push( {
					label: __( 'The rubric', 'pressprimer-assignment' ),
					error,
				} );

			if ( values.rubric_enabled && rubricData ) {
				await apiFetch( {
					path,
					method: 'POST',
					data: { criteria: rubricData.criteria },
				} ).then( () => setHasSavedRubric( true ), addFailure );
			} else if ( ! values.rubric_enabled && hasSavedRubric ) {
				await apiFetch( { path, method: 'DELETE' } ).then(
					() => setHasSavedRubric( false ),
					addFailure
				);
			}
		}

		for ( const callback of getLegacyAfterSave( surface ) ) {
			try {
				await callback( { id, values } );
			} catch ( error ) {
				failures.push( { error } );
			}
		}

		return failures;
	};

	/**
	 * Handle form submission.
	 */
	const handleSubmit = async () => {
		// Set once the assignment is stored: from then on, nothing may
		// report that it wasn't saved.
		let saved = null;
		let payload;
		const assignmentId = currentId;
		const isCreate = ! assignmentId;

		// Not only the fields on screen: slots can set values without one.
		const values = getValues();

		try {
			setSaving( true );

			const problems = await slotHost.validate( {
				entityId: assignmentId,
				isNew: isCreate,
				values,
			} );

			if ( problems.length ) {
				problems.forEach( ( problem ) =>
					message.error( problem.message )
				);
				setActiveTab( problems[ 0 ].tab );
				return;
			}

			payload = buildPayload( values, selectedCategories );

			// Submit via REST API. A new assignment has nothing saved, so it
			// sends everything.
			const endpoint = assignmentId
				? `/ppa/v1/assignments/${ assignmentId }`
				: '/ppa/v1/assignments';

			const method = assignmentId ? 'PUT' : 'POST';

			saved = await apiFetch( {
				path: endpoint,
				method,
				data: getChanges( savedPayload.current, payload ),
			} );
		} catch ( error ) {
			message.error(
				getErrorMessage(
					error,
					__( 'Failed to save assignment.', 'pressprimer-assignment' )
				)
			);
			if ( error.data?.field ) {
				setActiveTab( getFieldTab( error.data.field ) );
			}
			return;
		} finally {
			// Keep the form covered while add-ons save.
			if ( ! saved ) {
				setSaving( false );
			}
		}

		const savedId = assignmentId || saved.id;

		// Keep what this save left alone, such as a rejected late policy's
		// settings.
		savedPayload.current = {
			...savedPayload.current,
			...JSON.parse( JSON.stringify( payload ) ),
		};

		// New results get their keys from the server. Without them, a later
		// save would replace those results instead of changing them.
		if ( isQualitativeType( payload.grading_type ) ) {
			form.setFieldValue( 'grading_scale', saved.grading_scale );
			savedPayload.current.grading_scale = saved.grading_scale;
		}

		// Later saves must update this assignment, not create another.
		if ( isCreate ) {
			setLegacyAssignmentId( surface, savedId );
			setCurrentId( savedId );
			nav.edit( 'assignment', savedId, { replace: true } );
		}

		const failures = [
			...( await saveLegacyAddons( savedId, values ) ),
			...( await slotHost.afterSave( {
				entityId: savedId,
				isNew: isCreate,
				values,
				response: saved,
			} ) ),
		];

		if ( failures.length ) {
			failures.forEach( ( { label, error } ) => {
				const text = sprintf(
					/* translators: %s: name of an add-on's panel */
					__(
						'Saved. %s couldn’t save its settings.',
						'pressprimer-assignment'
					),
					label || __( 'An add-on panel', 'pressprimer-assignment' )
				);
				message.error(
					error?.message ? `${ text } ${ error.message }` : text
				);
			} );
		} else {
			dirty.markClean();
			message.success(
				__( 'Assignment saved successfully!', 'pressprimer-assignment' )
			);
		}

		const detail = {
			assignmentId: savedId,
			isNew: isCreate,
			status: saved.status,
			surface,
		};
		setSaving( false );
		emitSaved( detail );
		onSaved?.( detail );
	};

	/**
	 * Handle validation failure — switch to the tab containing the first error.
	 *
	 * @param {Object} errorInfo             Ant Design validation error info.
	 * @param {Array}  errorInfo.errorFields Array of fields that failed validation.
	 */
	const handleFinishFailed = ( { errorFields } ) => {
		if ( ! errorFields || errorFields.length === 0 ) {
			return;
		}

		// Show a viewport-pinned toast so the user sees feedback even
		// when they clicked Save from the bottom of a long form. The
		// inline field errors remain visible after the tab switch, so
		// the user can scroll up to see exactly what needs fixing.
		message.error(
			__(
				'Could not save: please correct the highlighted fields and try again.',
				'pressprimer-assignment'
			)
		);

		setActiveTab( getFieldTab( errorFields[ 0 ].name[ 0 ] ) );
	};

	/**
	 * Handle Duplicate toolbar action.
	 *
	 * Calls the REST duplicate endpoint and navigates the user to the new
	 * draft's edit screen. Disabled when the assignment is unsaved (no ID).
	 */
	const handleDuplicate = async () => {
		if ( ! currentId ) {
			return;
		}

		// The copy is made from what's saved, and the page is left for it.
		if (
			dirty.isDirty() &&
			! ( await modal.confirm( {
				title: __(
					'Duplicate without your unsaved changes?',
					'pressprimer-assignment'
				),
				content: __(
					'The copy won’t include them, and they will be lost here too. To keep them, save first.',
					'pressprimer-assignment'
				),
				okText: __( 'Duplicate', 'pressprimer-assignment' ),
				cancelText: __( 'Keep editing', 'pressprimer-assignment' ),
			} ) )
		) {
			return;
		}

		try {
			setDuplicating( true );

			const response = await apiFetch( {
				path: `/ppa/v1/assignments/${ currentId }/duplicate`,
				method: 'POST',
			} );

			if ( response?.id ) {
				emitDuplicated( {
					sourceId: currentId,
					assignmentId: response.id,
					surface,
				} );
				dirty.markClean();
				nav.edit( 'assignment', response.id );
				return;
			}

			message.error(
				__(
					'Duplicate succeeded but the response was malformed.',
					'pressprimer-assignment'
				)
			);
			setDuplicating( false );
		} catch ( error ) {
			message.error(
				getErrorMessage(
					error,
					__(
						'Failed to duplicate assignment.',
						'pressprimer-assignment'
					)
				)
			);
			setDuplicating( false );
		}
	};

	/**
	 * Handle cancel.
	 */
	const handleCancel = async () => {
		if (
			dirty.isDirty() &&
			! ( await modal.confirm( {
				title: __( 'Leave without saving?', 'pressprimer-assignment' ),
				content: __(
					'Your unsaved changes will be lost.',
					'pressprimer-assignment'
				),
				okText: __( 'Leave', 'pressprimer-assignment' ),
				okButtonProps: { danger: true },
				cancelText: __( 'Keep editing', 'pressprimer-assignment' ),
			} ) )
		) {
			return;
		}

		dirty.markClean();
		nav.list( 'assignment' );
	};

	const tabItems = [
		{
			key: 'settings',
			label: __( 'Settings', 'pressprimer-assignment' ),
			children: (
				<SettingsPanel
					form={ form }
					rubricData={ rubricData }
					hasSavedRubric={ hasSavedRubric }
					onRubricDataChange={ ( criteria ) =>
						// As Educator's editor takes it back, if the box is
						// turned off and on again.
						setRubricData( { criteria } )
					}
					onRubricTotalChange={ ( total ) => {
						// Sync assignment max_points to rubric total when rubric is enabled.
						if (
							total > 0 &&
							! isQualitativeType(
								form.getFieldValue( 'grading_type' )
							)
						) {
							form.setFieldValue( 'max_points', total );
						}
					} }
				/>
			),
		},
		{
			key: 'file-settings',
			label: __( 'File Settings', 'pressprimer-assignment' ),
			// So that an error in one of its fields can be shown.
			forceRender: true,
			children: <FileSettingsPanel form={ form } />,
		},
		{
			key: 'scheduling',
			label: __( 'Scheduling', 'pressprimer-assignment' ),
			// So that an error in one of its fields can be shown.
			forceRender: true,
			children: <SchedulingPanel form={ form } />,
		},
		{
			key: 'categories',
			label: __( 'Categories', 'pressprimer-assignment' ),
			children: (
				<CategoriesPanel
					categories={ selectedCategories }
					onCategoriesChange={ ( ids ) => {
						setSelectedCategories( ids );
						dirty.markDirty();
					} }
					availableCategories={
						assignmentData.availableCategories || []
					}
					availableTags={ assignmentData.availableTags || [] }
				/>
			),
		},
		...tabSlots.map( ( def ) => ( {
			key: def.tab,
			label: def.label || def.key,
			// Its validators and after-save hooks must work even if the tab
			// is never opened.
			forceRender: true,
			children: <EditorSlot key={ def.uid } def={ def } />,
		} ) ),
	];

	return (
		<EditorProvider value={ editorContext }>
			<div
				className="ppa-assignment-editor-container"
				ref={ containerRef }
			>
				{ modalHolder }
				<Spin
					spinning={ saving }
					tip={ __( 'Saving assignment…', 'pressprimer-assignment' ) }
				>
					<Form
						form={ form }
						layout="vertical"
						onFinish={ handleSubmit }
						onValuesChange={ dirty.markDirty }
						onFinishFailed={ handleFinishFailed }
						initialValues={ initialValues }
					>
						{ /* Header */ }
						<div className="ppa-editor-header">
							<Space
								direction="vertical"
								style={ { width: '100%' } }
							>
								<div
									className="ppa-editor-header-row"
									style={ {
										display: 'flex',
										justifyContent: 'space-between',
										alignItems: 'center',
									} }
								>
									<Title level={ 2 } style={ { margin: 0 } }>
										{ isNew
											? __(
													'Create New Assignment',
													'pressprimer-assignment'
											  )
											: __(
													'Edit Assignment',
													'pressprimer-assignment'
											  ) }
									</Title>
									<Space className="ppa-editor-header-actions">
										<Button
											icon={ <CloseOutlined /> }
											onClick={ handleCancel }
										>
											{ __(
												'Cancel',
												'pressprimer-assignment'
											) }
										</Button>
										<Button
											icon={ <CopyOutlined /> }
											onClick={ handleDuplicate }
											disabled={ isNew || saving }
											loading={ duplicating }
										>
											{ __(
												'Duplicate',
												'pressprimer-assignment'
											) }
										</Button>
										<Button
											type="primary"
											icon={ <SaveOutlined /> }
											htmlType="submit"
											loading={ saving }
											size="large"
										>
											{ __(
												'Save Assignment',
												'pressprimer-assignment'
											) }
										</Button>
									</Space>
								</div>

								<Alert
									message={ __(
										'Assignment Editor Guide',
										'pressprimer-assignment'
									) }
									description={
										<>
											<Paragraph
												style={ { marginBottom: 8 } }
											>
												{ __(
													'Create assignments for your students. Configure settings, set grading criteria, and manage file upload requirements.',
													'pressprimer-assignment'
												) }
											</Paragraph>
											<Paragraph
												style={ { marginBottom: 0 } }
											>
												<strong>
													{ __(
														'Pro Tip:',
														'pressprimer-assignment'
													) }
												</strong>{ ' ' }
												{ __(
													'Use the Settings tab to configure grading and submission options, and the File Settings tab to control which file types and sizes students can upload.',
													'pressprimer-assignment'
												) }
											</Paragraph>
										</>
									}
									type="info"
									icon={ <QuestionCircleOutlined /> }
									showIcon
									closable
								/>
							</Space>
						</div>

						<Divider />

						{ /* Tabbed Content */ }
						<Tabs
							activeKey={
								tabItems.some(
									( { key } ) => key === activeTab
								)
									? activeTab
									: 'settings'
							}
							onChange={ setActiveTab }
							items={ tabItems.map( ( item ) => ( {
								...item,
								label: (
									<span data-tab-key={ item.key }>
										{ item.label }
									</span>
								),
							} ) ) }
							size="large"
						/>

						{ /* Bottom Action Buttons */ }
						<div
							className="ppa-editor-footer"
							style={ {
								display: 'flex',
								justifyContent: 'flex-end',
								gap: 12,
							} }
						>
							<Button
								icon={ <CloseOutlined /> }
								onClick={ handleCancel }
								size="large"
							>
								{ __( 'Cancel', 'pressprimer-assignment' ) }
							</Button>
							<Button
								icon={ <CopyOutlined /> }
								onClick={ handleDuplicate }
								disabled={ isNew || saving }
								loading={ duplicating }
								size="large"
							>
								{ __( 'Duplicate', 'pressprimer-assignment' ) }
							</Button>
							<Button
								type="primary"
								icon={ <SaveOutlined /> }
								htmlType="submit"
								loading={ saving }
								size="large"
							>
								{ __(
									'Save Assignment',
									'pressprimer-assignment'
								) }
							</Button>
						</div>
					</Form>
				</Spin>
			</div>
		</EditorProvider>
	);
};

export default AssignmentEditor;
