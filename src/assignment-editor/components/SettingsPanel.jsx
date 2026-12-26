/**
 * Assignment Settings Panel Component
 *
 * @package
 * @since 1.0.0
 */

import { Fragment } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	Form,
	Input,
	InputNumber,
	Select,
	Switch,
	Card,
	Checkbox,
	Divider,
	Space,
	Col,
	Row,
	Typography,
	Tooltip,
	Alert,
} from 'antd';
import {
	QuestionCircleOutlined,
	TrophyOutlined,
	FileTextOutlined,
	EditOutlined,
	MailOutlined,
	FormatPainterOutlined,
} from '@ant-design/icons';

import RichTextEditor from '../../shared/components/RichTextEditor';
import UpsellPrompt from '../../shared/components/UpsellPrompt';
import { useEditorContext } from '../EditorContext';
import {
	getLegacyRubricEditor,
	getLegacySettingsPanels,
} from '../legacyAddons';
import { hasSlot, useVisibleSlots } from '../slots';
import { isQualitativeType } from '../gradingScale';
import AddonPanel from './AddonPanel';
import EditorSlot from './EditorSlot';
import GradingTypeField from './GradingTypeField';
import RubricCheckbox from './RubricCheckbox';
import ScaleEditor from './ScaleEditor';

const { Title } = Typography;

/**
 * Settings Panel Component
 *
 * @param {Object}   props                     Component props.
 * @param {Object}   props.form                Ant Design form instance.
 * @param {Object}   props.rubricData          Current rubric criteria data.
 * @param {boolean}  props.hasSavedRubric      Whether the assignment has a rubric stored.
 * @param {Function} props.onRubricDataChange  Callback when rubric data changes.
 * @param {Function} props.onRubricTotalChange Callback when rubric total points changes.
 */
const SettingsPanel = ( {
	form,
	rubricData,
	hasSavedRubric,
	onRubricDataChange,
	onRubricTotalChange,
} ) => {
	const editor = useEditorContext();
	const { data, site, surface, fieldStates } = editor;
	const gradingSlots = useVisibleSlots( 'assignment.grading', editor );
	const cardSlots = useVisibleSlots( 'assignment.settings.card', editor );

	// Educator 2.x's rubric editor, or null. Its 3.0 slot replaces it.
	const RubricEditor = hasSlot(
		'assignment.grading',
		'educator-rubric',
		surface
	)
		? null
		: getLegacyRubricEditor( surface );

	// Prompts for add-ons the site doesn't have. Empty for everyone but
	// administrators, and on the dashboard.
	const { touchpoints } = data;

	// School 3.0 can grade and return the work too.
	const isAutoFinalized = !! data.school_auto_finalize?.effective;
	// Auto-grading needs School with an AI provider set up.
	const canAutoGrade =
		site.addons.school && !! data.school_provider_configured;

	// Watch allow_resubmission to show/hide max_resubmissions.
	const allowResubmission = Form.useWatch( 'allow_resubmission', form );

	// Watch rubric_enabled to toggle between grading guidelines and rubric editor.
	// Educator 2.x's rubrics are in points.
	const isQualitative = isQualitativeType(
		Form.useWatch( 'grading_type', { form, preserve: true } )
	);
	const isRubricChecked = Form.useWatch( 'rubric_enabled', form );
	const rubricEnabled = isRubricChecked && ! isQualitative;

	return (
		<Space direction="vertical" size="large" style={ { width: '100%' } }>
			{ /* Basic Information */ }
			<Card
				className="ppa-editor-card-basic"
				title={
					<Space>
						<Title level={ 4 } style={ { margin: 0 } }>
							{ __(
								'Basic Information',
								'pressprimer-assignment'
							) }{ ' ' }
							<span style={ { color: '#ff4d4f' } }>*</span>
						</Title>
					</Space>
				}
				style={ { marginBottom: 24 } }
			>
				<Form.Item
					label={
						<Space>
							<FileTextOutlined />
							<span>
								{ __(
									'Assignment Title',
									'pressprimer-assignment'
								) }
							</span>
						</Space>
					}
					name="title"
					rules={ [
						{
							required: true,
							message: __(
								'Please enter an assignment title',
								'pressprimer-assignment'
							),
						},
					] }
				>
					<Input
						placeholder={ __(
							'e.g., "Week 5 Essay" or "Final Project Submission"',
							'pressprimer-assignment'
						) }
						style={ { width: 300 } }
						size="small"
					/>
				</Form.Item>

				<Row gutter={ 16 }>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<FileTextOutlined />
									<span>
										{ __(
											'Description',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Brief description shown in assignment lists',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="description"
						>
							<RichTextEditor
								rows={ 5 }
								placeholder={ __(
									'Brief description of the assignment…',
									'pressprimer-assignment'
								) }
							/>
						</Form.Item>
					</Col>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<span>
										{ __(
											'Instructions',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Detailed instructions shown to students on the assignment page',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="instructions"
						>
							<RichTextEditor
								rows={ 5 }
								placeholder={ __(
									'Provide detailed instructions for completing this assignment…',
									'pressprimer-assignment'
								) }
							/>
						</Form.Item>
					</Col>
				</Row>

				<Row gutter={ 16 }>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<span>
										{ __(
											'Status',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Draft = work in progress. Published = visible to students. Archived = hidden but preserved.',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="status"
						>
							<Select
								style={ { width: 200 } }
								size="small"
								options={ [
									{
										value: 'draft',
										label: __(
											'Draft',
											'pressprimer-assignment'
										),
									},
									{
										value: 'published',
										label: __(
											'Published',
											'pressprimer-assignment'
										),
									},
									{
										value: 'archived',
										label: __(
											'Archived',
											'pressprimer-assignment'
										),
									},
								] }
							/>
						</Form.Item>
					</Col>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<FormatPainterOutlined />
									<span>
										{ __(
											'Theme',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Visual theme for this assignment. Overrides the global default set in Settings.',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="theme"
						>
							<Select
								style={ { width: 200 } }
								size="small"
								options={ [
									{
										value: 'default',
										label: __(
											'Default',
											'pressprimer-assignment'
										),
									},
									{
										value: 'modern',
										label: __(
											'Modern',
											'pressprimer-assignment'
										),
									},
									{
										value: 'minimal',
										label: __(
											'Minimal',
											'pressprimer-assignment'
										),
									},
								] }
							/>
						</Form.Item>
					</Col>
				</Row>

				{ /* Groups touchpoint — where the group assignment selector
				    lives once Educator is active. Server-gated. */ }
				{ touchpoints[ 'editor-sidebar' ] && (
					<UpsellPrompt
						touchpoint={ touchpoints[ 'editor-sidebar' ] }
						style={ { marginTop: 8 } }
					/>
				) }
			</Card>

			{ /* Grading Settings */ }
			<Card
				className="ppa-editor-card-grading"
				title={
					<Space>
						<Title level={ 4 } style={ { margin: 0 } }>
							{ __( 'Grading', 'pressprimer-assignment' ) }
						</Title>
					</Space>
				}
				style={ { marginBottom: 24 } }
			>
				<GradingTypeField isQualitative={ isQualitative } />

				{ isQualitative ? (
					<ScaleEditor />
				) : (
					<Row gutter={ 16 }>
						<Col span={ 12 }>
							<Form.Item
								label={
									<Space>
										<TrophyOutlined />
										<span>
											{ __(
												'Maximum Points',
												'pressprimer-assignment'
											) }
										</span>
										<Tooltip
											title={
												rubricEnabled
													? __(
															'Automatically set from rubric criteria totals',
															'pressprimer-assignment'
													  )
													: __(
															'The maximum number of points for this assignment',
															'pressprimer-assignment'
													  )
											}
										>
											<QuestionCircleOutlined
												style={ {
													fontSize: 12,
													color: '#8c8c8c',
												} }
											/>
										</Tooltip>
									</Space>
								}
								name="max_points"
								hidden={ fieldStates.max_points.hidden }
								extra={
									rubricEnabled
										? __(
												'Synced to rubric total.',
												'pressprimer-assignment'
										  )
										: fieldStates.max_points.help
								}
							>
								<InputNumber
									min={ 0.01 }
									max={ 100000 }
									step={ 1 }
									style={ { width: 150 } }
									size="small"
									disabled={
										!! rubricEnabled ||
										fieldStates.max_points.disabled
									}
									addonAfter={ __(
										'pts',
										'pressprimer-assignment'
									) }
								/>
							</Form.Item>
						</Col>
						<Col span={ 12 }>
							<Form.Item
								label={
									<Space>
										<span>
											{ __(
												'Passing Score',
												'pressprimer-assignment'
											) }
										</span>
										<Tooltip
											title={ __(
												'Minimum points needed to pass',
												'pressprimer-assignment'
											) }
										>
											<QuestionCircleOutlined
												style={ {
													fontSize: 12,
													color: '#8c8c8c',
												} }
											/>
										</Tooltip>
									</Space>
								}
								name="passing_score"
								hidden={ fieldStates.passing_score.hidden }
								extra={ fieldStates.passing_score.help }
								dependencies={ [ 'max_points' ] }
								rules={ [
									( { getFieldValue } ) => ( {
										validator( _, value ) {
											if (
												value === null ||
												value === undefined ||
												value === ''
											) {
												return Promise.resolve();
											}
											const max = parseFloat(
												getFieldValue( 'max_points' )
											);
											const score = parseFloat( value );
											if (
												! isNaN( max ) &&
												! isNaN( score ) &&
												score > max
											) {
												return Promise.reject(
													new Error(
														__(
															'Passing score cannot be greater than maximum points.',
															'pressprimer-assignment'
														)
													)
												);
											}
											return Promise.resolve();
										},
									} ),
								] }
							>
								<InputNumber
									min={ 0 }
									max={ 100000 }
									step={ 1 }
									disabled={
										fieldStates.passing_score.disabled
									}
									style={ { width: 150 } }
									size="small"
									addonAfter={ __(
										'pts',
										'pressprimer-assignment'
									) }
								/>
							</Form.Item>
						</Col>
					</Row>
				) }

				{ /* Grading guidelines — hidden when rubric is enabled */ }
				{ ! rubricEnabled && (
					<Form.Item
						hidden={ fieldStates.grading_guidelines.hidden }
						extra={ fieldStates.grading_guidelines.help }
						label={
							<Space>
								<span>
									{ __(
										'Grading Guidelines',
										'pressprimer-assignment'
									) }
								</span>
								<Tooltip
									title={ __(
										'Internal guidelines for graders (not shown to students)',
										'pressprimer-assignment'
									) }
								>
									<QuestionCircleOutlined
										style={ {
											fontSize: 12,
											color: '#8c8c8c',
										} }
									/>
								</Tooltip>
							</Space>
						}
						name="grading_guidelines"
					>
						<RichTextEditor
							rows={ 4 }
							disabled={ fieldStates.grading_guidelines.disabled }
							placeholder={ __(
								'Grading criteria and rubric notes for graders…',
								'pressprimer-assignment'
							) }
						/>
					</Form.Item>
				) }

				{ /* Rubric section — only with Educator's rubric editor */ }
				{ RubricEditor && ! isQualitative && (
					<>
						<Divider />
						<Form.Item
							name="rubric_enabled"
							valuePropName="checked"
							style={ { marginBottom: rubricEnabled ? 16 : 0 } }
						>
							<RubricCheckbox needsConfirm={ hasSavedRubric }>
								<Space>
									<span>
										{ __(
											'Use rubric for grading',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Replaces the grading guidelines text box with a structured rubric. Criteria and levels will be visible to students on the assignment page.',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							</RubricCheckbox>
						</Form.Item>

						{ rubricEnabled && (
							<AddonPanel>
								<RubricEditor
									initialData={ rubricData }
									onDataChange={ onRubricDataChange }
									onTotalChange={ onRubricTotalChange }
								/>
							</AddonPanel>
						) }
					</>
				) }

				{ gradingSlots.map( ( def ) => (
					<Fragment key={ def.uid }>
						<Divider />
						<EditorSlot def={ def } />
					</Fragment>
				) ) }

				{ /* Auto-grade — only when School addon is active and provider configured */ }
				{ canAutoGrade && (
					<>
						<Divider />
						<Form.Item
							name="ai_auto_grade"
							valuePropName="checked"
							style={ { marginBottom: 8 } }
						>
							<Checkbox>
								<Space>
									<span
										style={ {
											fontWeight: 500,
										} }
									>
										{ __(
											'Auto-grade with AI',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={
											isAutoFinalized
												? __(
														'When enabled, each student submission is graded by AI and returned automatically.',
														'pressprimer-assignment'
												  )
												: __(
														'When enabled, an AI grading suggestion is generated automatically after each student submission. Instructors review and apply the suggestion on the grading page.',
														'pressprimer-assignment'
												  )
										}
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							</Checkbox>
						</Form.Item>
						<Alert
							type="info"
							showIcon
							message={
								isAutoFinalized
									? __(
											'AI grades and returns submissions on this assignment automatically. Teachers can change a returned grade.',
											'pressprimer-assignment'
									  )
									: __(
											'AI grading generates feedback suggestions automatically after each submission. Instructors review, edit, and apply the suggestions before returning grades to students.',
											'pressprimer-assignment'
									  )
							}
							style={ {
								marginBottom: 0,
							} }
						/>
					</>
				) }

				{ /* Anonymous grading touchpoint — where the Enterprise
				    per-assignment toggle lives once active. Server-gated. */ }
				{ touchpoints[ 'grading-options' ] && (
					<>
						<Divider />
						<UpsellPrompt
							touchpoint={ touchpoints[ 'grading-options' ] }
						/>
					</>
				) }
			</Card>

			{ /* Addon settings panels — registered via the
			    window.PPAEditorSettingsAddons array so addons can
			    inject their own settings sections without coupling.
			    Each entry is a React component rendered with no
			    props; the addon reads context (e.g., assignmentId)
			    from window.pressprimerAssignmentEditorData. */ }
			{ getLegacySettingsPanels( surface ).map( ( Panel, index ) => (
				<AddonPanel key={ `ppa-addon-settings-${ index }` }>
					<Panel />
				</AddonPanel>
			) ) }

			{ cardSlots.map( ( def ) => (
				<EditorSlot key={ def.uid } def={ def } />
			) ) }

			{ /* Submission Settings */ }
			<Card
				title={
					<Space>
						<Title level={ 4 } style={ { margin: 0 } }>
							{ __(
								'Submission Settings',
								'pressprimer-assignment'
							) }
						</Title>
					</Space>
				}
				style={ { marginBottom: 24 } }
			>
				<Row gutter={ 16 }>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<EditOutlined />
									<span>
										{ __(
											'Submission Type',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Choose how students submit their work: file upload, text editor, or either',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="submission_type"
						>
							<Select
								style={ { width: 300 } }
								size="small"
								options={ [
									{
										value: 'file',
										label: __(
											'File Upload Only',
											'pressprimer-assignment'
										),
									},
									{
										value: 'text',
										label: __(
											'Text Editor Only',
											'pressprimer-assignment'
										),
									},
									{
										value: 'either',
										label: __(
											'Either (Student Chooses)',
											'pressprimer-assignment'
										),
									},
								] }
							/>
						</Form.Item>

						<Form.Item
							label={
								<Space>
									<MailOutlined />
									<span>
										{ __(
											'Notification Email',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Additional email addresses to notify when a student submits. The assignment author always receives the notification.',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="notification_email"
							extra={ __(
								'Comma-separated email addresses. Leave blank to only notify the assignment author.',
								'pressprimer-assignment'
							) }
						>
							<Input
								placeholder={ __(
									'e.g., instructor@school.edu, ta@school.edu',
									'pressprimer-assignment'
								) }
								style={ { width: 300 } }
								size="small"
							/>
						</Form.Item>
					</Col>
					<Col span={ 12 }>
						<Form.Item
							label={
								<Space>
									<span>
										{ __(
											'Allow Resubmission',
											'pressprimer-assignment'
										) }
									</span>
									<Tooltip
										title={ __(
											'Allow students to resubmit after their initial submission',
											'pressprimer-assignment'
										) }
									>
										<QuestionCircleOutlined
											style={ {
												fontSize: 12,
												color: '#8c8c8c',
											} }
										/>
									</Tooltip>
								</Space>
							}
							name="allow_resubmission"
							valuePropName="checked"
							extra={
								! allowResubmission
									? __(
											'When disabled, students can only submit once.',
											'pressprimer-assignment'
									  )
									: undefined
							}
						>
							<Switch size="small" />
						</Form.Item>

						{ allowResubmission && (
							<Form.Item
								label={
									<Space>
										<span>
											{ __(
												'Maximum Resubmissions',
												'pressprimer-assignment'
											) }
										</span>
										<Tooltip
											title={ __(
												'Maximum number of times a student can resubmit',
												'pressprimer-assignment'
											) }
										>
											<QuestionCircleOutlined
												style={ {
													fontSize: 12,
													color: '#8c8c8c',
												} }
											/>
										</Tooltip>
									</Space>
								}
								name="max_resubmissions"
								extra={ __(
									'Set to 0 for unlimited resubmissions.',
									'pressprimer-assignment'
								) }
							>
								<InputNumber
									min={ 0 }
									max={ 100 }
									style={ { width: 300 } }
									size="small"
								/>
							</Form.Item>
						) }
					</Col>
				</Row>
			</Card>
		</Space>
	);
};

export default SettingsPanel;
