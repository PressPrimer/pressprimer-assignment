/**
 * Shows the open screen, or why it can't be shown
 *
 * @package
 * @since 3.0.0
 */

import {
	createElement,
	Suspense,
	useEffect,
	useState,
} from '@wordpress/element';
import { getScreen, useRegistry } from '../registry';
import type { ScreenEntry, ScreenProps } from '../types';
import ErrorBoundary from './ErrorBoundary';
import { ScreenContext } from './Section';
import { LoadFailed, NotAvailable, Skeleton } from './states';

/**
 * Check whether the page's scripts have finished loading, or failed to.
 *
 * @return True once they have.
 */
function usePageLoaded(): boolean {
	const [ loaded, setLoaded ] = useState(
		document.readyState === 'complete'
	);

	useEffect( () => {
		const onLoad = () => setLoaded( true );

		if ( document.readyState === 'complete' ) {
			onLoad();
		}

		window.addEventListener( 'load', onLoad );
		return () => window.removeEventListener( 'load', onLoad );
	}, [] );

	return loaded;
}

export default function ScreenHost( {
	entry,
	screenProps,
}: {
	entry?: ScreenEntry;
	screenProps: ScreenProps;
} ) {
	useRegistry();
	const pageLoaded = usePageLoaded();

	if ( ! entry ) {
		return <NotAvailable navigate={ screenProps.navigate } />;
	}

	const Screen = getScreen( entry.id );

	if ( ! Screen ) {
		return pageLoaded ? <LoadFailed /> : <Skeleton />;
	}

	return (
		<ErrorBoundary key={ entry.id }>
			<Suspense fallback={ <Skeleton /> }>
				<ScreenContext.Provider value={ entry.id }>
					<Screen { ...screenProps } />
				</ScreenContext.Provider>
			</Suspense>
		</ErrorBoundary>
	);
}
