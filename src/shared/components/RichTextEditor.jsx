/**
 * Rich Text Editor Component (TinyMCE wrapper)
 *
 * Thin React wrapper over window.wp.editor (TinyMCE) that exposes a
 * value/onChange contract compatible with Ant Design's Form.Item
 * cloneElement injection. Toolbar matches the 005 spec exactly:
 * bold, italic, bullet list, numbered list, link, undo, redo.
 *
 * Modeled on PressPrimer Quiz's RichTextEditor in
 * src/question-editor/components/RichTextEditor.jsx, with the spec's
 * minimal toolbar and external value-update support so Ant Form's
 * setFieldsValue() after async data load propagates into the editor.
 *
 * @package
 * @since 2.1.0
 */

import {
	useState,
	useRef,
	useEffect,
	forwardRef,
	useImperativeHandle,
} from '@wordpress/element';

import { getContentStyle } from '../../shell/theme';
import './RichTextEditor.css';

let editorCounter = 0;

const TOOLBAR = 'bold italic bullist numlist link undo redo';
const PLUGINS = 'lists link';

// How long to wait for TinyMCE before leaving the plain field in place.
const MAX_WAIT = 5000;

const RichTextEditor = forwardRef(
	(
		{
			value,
			onChange,
			onKeyDown,
			placeholder,
			rows = 8,
			disabled = false,
			id,
		},
		ref
	) => {
		const editorRef = useRef( null );
		const editorInstanceRef = useRef( null );
		const onChangeRef = useRef( onChange );
		const onKeyDownRef = useRef( onKeyDown );
		// TinyMCE tidies the HTML it's given and reports key presses that
		// change nothing, so compare with its own copy before reporting.
		const lastContentRef = useRef( '' );
		// Until the person has been in the text, there's no cursor to insert at.
		const hasCursorRef = useRef( false );
		const [ editorId ] = useState(
			() => id || `ppa-rte-${ ++editorCounter }`
		);
		const [ isInitialized, setIsInitialized ] = useState( false );

		// Always keep the latest callbacks in refs so the TinyMCE event
		// listeners (registered once) use the current ones.
		useEffect( () => {
			onChangeRef.current = onChange;
			onKeyDownRef.current = onKeyDown;
		}, [ onChange, onKeyDown ] );

		const reportChange = ( editor ) => {
			const content = editor.getContent();

			if ( content !== lastContentRef.current ) {
				lastContentRef.current = content;
				onChangeRef.current?.( content );
			}
		};

		// Initialize the editor once after mount.
		useEffect( () => {
			let timeoutId;
			let isStarted = false;
			const giveUpAt = Date.now() + MAX_WAIT;

			const initEditor = () => {
				if ( ! editorRef.current ) {
					return;
				}

				if ( ! window.wp?.editor?.initialize ) {
					if ( Date.now() < giveUpAt ) {
						timeoutId = setTimeout( initEditor, 100 );
					}
					return;
				}

				try {
					window.wp.editor.remove( editorId );
				} catch ( e ) {
					// No prior instance to remove — first init.
				}

				isStarted = true;
				try {
					window.wp.editor.initialize( editorId, {
						tinymce: {
							wpautop: true,
							plugins: PLUGINS,
							toolbar1: TOOLBAR,
							toolbar2: '',
							menubar: false,
							statusbar: false,
							branding: false,
							elementpath: false,
							// rows * line-height plus one extra line of room
							// to compensate for the toolbar overhead, plus a
							// few pixels of breathing room at the bottom.
							height: rows * 24 + 36,
							placeholder,
							content_style: getContentStyle( editorRef.current ),
							// Force every link to open in a new tab. Removing
							// target_list hides the "Open in" dropdown from the
							// Insert Link dialog so the user can't override it.
							default_link_target: '_blank',
							target_list: false,
							init_instance_callback: ( editor ) => {
								// Gone before it was ready.
								if ( ! editorRef.current ) {
									return;
								}
								editorInstanceRef.current = editor;
								setIsInitialized( true );

								if ( value ) {
									editor.setContent( value );
								}
								lastContentRef.current = editor.getContent();

								// The writing area is a page of its own: keys
								// pressed there never reach this one. First in
								// line, so that a shortcut with Enter doesn't
								// also add a paragraph.
								editor.on(
									'keydown',
									( event ) =>
										onKeyDownRef.current?.( event ),
									true
								);

								editor.on( 'focus', () => {
									hasCursorRef.current = true;
								} );

								editor.on( 'input change keyup undo redo', () =>
									reportChange( editor )
								);
							},
						},
						quicktags: false,
						mediaButtons: false,
					} );
				} catch ( e ) {
					// Initialization failed — leave the textarea fallback in place.
				}
			};

			timeoutId = setTimeout( initEditor, 50 );

			return () => {
				clearTimeout( timeoutId );
				// Also when it's still starting.
				if ( isStarted ) {
					try {
						window.wp.editor.remove( editorId );
					} catch ( e ) {
						// Ignore cleanup errors.
					}
					editorInstanceRef.current = null;
				}
				setIsInitialized( false );
			};
			// editorId is stable; reinit only on mount/unmount.
			// eslint-disable-next-line react-hooks/exhaustive-deps
		}, [ editorId ] );

		// Propagate external value changes (e.g. Ant Form setFieldsValue
		// after async data load) into the editor without breaking
		// in-progress typing.
		useEffect( () => {
			if ( ! isInitialized || ! editorInstanceRef.current ) {
				// The plain field, until then.
				if ( editorRef.current.value !== ( value || '' ) ) {
					editorRef.current.value = value || '';
				}
				return;
			}
			const current = editorInstanceRef.current.getContent();
			if ( ( value || '' ) !== current ) {
				editorInstanceRef.current.setContent( value || '' );
				hasCursorRef.current = false;
				lastContentRef.current = editorInstanceRef.current.getContent();
			}
		}, [ value, isInitialized ] );

		// Toggle disabled state on the editor body when the prop changes.
		useEffect( () => {
			if ( ! isInitialized || ! editorInstanceRef.current ) {
				return;
			}
			editorInstanceRef.current.setMode(
				disabled ? 'readonly' : 'design'
			);
		}, [ disabled, isInitialized ] );

		useImperativeHandle( ref, () => ( {
			focus: () => {
				if ( editorInstanceRef.current ) {
					editorInstanceRef.current.focus();
				}
			},

			/**
			 * Insert HTML, already safe, as if the person had typed it.
			 *
			 * @param {string} html HTML.
			 * @param {string} at   'cursor', or 'end' for after everything. Without a cursor it's the end too.
			 */
			insertAtCursor: ( html, at = 'cursor' ) => {
				const editor = editorInstanceRef.current;

				// Not ready, or it never loaded and the plain field is in use.
				if ( ! editor ) {
					const field = editorRef.current;
					field.value += html;
					onChangeRef.current?.( field.value );
					return;
				}

				if ( 'end' === at || ! hasCursorRef.current ) {
					editor.selection.select( editor.getBody(), true );
					editor.selection.collapse( false );
				}

				editor.insertContent( html );
				reportChange( editor );
			},
		} ) );

		return (
			<div className="ppa-rich-text-editor">
				<textarea
					ref={ editorRef }
					id={ editorId }
					className="wp-editor-area"
					style={ { width: '100%' } }
					rows={ rows }
					defaultValue={ value || '' }
					onChange={ ( event ) => onChange?.( event.target.value ) }
					disabled={ disabled }
				/>
			</div>
		);
	}
);

export default RichTextEditor;
