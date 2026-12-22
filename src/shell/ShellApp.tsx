/**
 * The dashboard app
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';
import { announce, Announcer } from './announcer';
import ScreenHost from './components/ScreenHost';
import { LoggedOut, NoScreens } from './components/states';
import { navigate, setNavigationGuard, useRoute } from './router';
import type { BootData } from './types';

export default function ShellApp( { boot }: { boot: BootData } ) {
	const raw = useRoute();
	const { user, screens } = boot;

	if ( ! user ) {
		return (
			<LoggedOut
				loginUrl={ boot.loginUrl }
				registerUrl={ boot.registerUrl }
			/>
		);
	}

	if ( ! screens.length ) {
		return <NoScreens homeUrl={ boot.homeUrl } />;
	}

	const [ first, ...subPath ] = raw.split( '/' ).filter( Boolean );
	const entry = first
		? screens.find( ( { id } ) => id === first )
		: screens.find( ( { id } ) => id === 'home' ) ?? screens[ 0 ];

	return (
		<div className="ppa-shell-app">
			<Announcer />
			<main className="ppa-shell-main">
				{ entry && (
					<h1 className="ppa-shell-screen-title">{ entry.label }</h1>
				) }
				<ScreenHost
					entry={ entry }
					screenProps={ {
						user,
						route: { screenId: entry?.id ?? first, subPath, raw },
						navigate,
						setNavigationGuard,
						announce,
						restNonce: boot.restNonce,
					} }
				/>
			</main>
		</div>
	);
}
