/**
 * Dashboard icons
 *
 * Decorative: the text beside an icon carries its meaning.
 *
 * @package
 * @since 3.0.0
 */

import { createElement } from '@wordpress/element';

// The screens' keys match PressPrimer_Assignment_Shell::ICON_KEYS.
const PATHS: Record< string, string > = {
	home: 'M12 3 2 12h3v8h6v-6h2v6h6v-8h3L12 3z',
	submissions:
		'M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm7 1.5V9h5.5L13 3.5zM8 12v2h8v-2H8zm0 4v2h8v-2H8z',
	assignments:
		'M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm-2 14-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
	grading:
		'M3 17.25V21h3.75L17.8 9.95 14.05 6.2 3 17.25zM20.7 7.05a1 1 0 0 0 0-1.4L18.35 3.3a1 1 0 0 0-1.4 0L15.1 5.15l3.75 3.75 1.85-1.85z',
	groups: 'M16 11a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm0 2c-2.7 0-8 1.3-8 4v3h10v-3c0-1 .4-1.8 1-2.5C9.9 13.1 8.7 13 8 13zm8 0c-.3 0-.7 0-1.1.1 1.3 1 2.1 2.3 2.1 3.9v3h7v-3c0-2.7-5.3-4-8-4z',
	rubrics:
		'M3 4h18v16H3V4zm2 2v3h6V6H5zm8 0v3h6V6h-6zm-8 5v3h6v-3H5zm8 0v3h6v-3h-6zm-8 5v2h6v-2H5zm8 0v2h6v-2h-6z',
	reports:
		'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2 12h2v3H7v-3zm4-6h2v9h-2V9zm4 3h2v6h-2v-6z',
	students:
		'M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm0 2c-3.3 0-8 1.7-8 5v3h16v-3c0-3.3-4.7-5-8-5z',
	assigned:
		'M7 2v2H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7zM5 9h14v10H5V9z',
	comments:
		'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7l-5 5V5a2 2 0 0 1 2-2zm3 4v2h10V7H7zm0 4v2h7v-2H7z',
	settings:
		'M19.4 13a7.8 7.8 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1l-.4-2.6h-3.8l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.8 7.8 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h3.8l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4-2-1.6zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z',
	default: 'M4 4h16v16H4V4zm2 2v12h12V6H6z',

	// The dashboard's own.
	menu: 'M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z',
	collapse:
		'M11.7 6.3 10.3 4.9 3.2 12l7.1 7.1 1.4-1.4L6 12l5.7-5.7zm8 0-1.4-1.4-7.1 7.1 7.1 7.1 1.4-1.4L14 12l5.7-5.7z',
	expand: 'M13 4h7v7h-2V7.4l-4.3 4.3-1.4-1.4L16.6 6H13V4zm-2 16H4v-7h2v3.6l4.3-4.3 1.4 1.4L7.4 18H11v2z',
	fit: 'M20.7 4.7 16.4 9H20v2h-7V4h2v3.6l4.3-4.3 1.4 1.4zM3.3 19.3 7.6 15H4v-2h7v7H9v-3.6l-4.3 4.3-1.4-1.4z',
	leave: 'M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4v-2z',
	chevron: 'M7.4 8.6 6 10l6 6 6-6-1.4-1.4L12 13.2 7.4 8.6z',
};

export default function Icon( {
	name,
	size = 20,
}: {
	name: string;
	size?: number;
} ) {
	return (
		<svg
			className={ `ppa-shell-icon ppa-shell-icon-${ name }` }
			width={ size }
			height={ size }
			viewBox="0 0 24 24"
			aria-hidden="true"
			focusable="false"
		>
			<path
				fill="currentColor"
				fillRule={ name === 'groups' ? 'nonzero' : 'evenodd' }
				d={ PATHS[ name ] ?? PATHS.default }
			/>
		</svg>
	);
}
