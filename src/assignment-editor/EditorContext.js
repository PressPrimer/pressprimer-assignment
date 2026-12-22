/**
 * Editor context
 *
 * What the editor shares with its panels and slots, which read no window
 * globals. See the value AssignmentEditor builds.
 *
 * @package
 * @since 3.0.0
 */

import { createContext, useContext } from '@wordpress/element';

const EditorContext = createContext( null );

export const EditorProvider = EditorContext.Provider;

/**
 * Read the editor context.
 *
 * @return {Object} Context.
 */
export const useEditorContext = () => useContext( EditorContext );
