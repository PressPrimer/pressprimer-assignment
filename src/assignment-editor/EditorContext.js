/**
 * Editor context
 *
 * What the editor shares with its panels, which read no window globals: the
 * data it started with, where it runs, how it navigates, and how to say that
 * something changed.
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
 * @return {{data: Object, site: Object, surface: string, nav: Object, markDirty: Function}} Context.
 */
export const useEditorContext = () => useContext( EditorContext );
