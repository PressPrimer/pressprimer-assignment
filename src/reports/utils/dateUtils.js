/**
 * Date Utilities for Reports
 *
 * @package
 * @since 1.0.0
 */

import dayjs from 'dayjs';

const PRESET_DAYS = { '7days': 7, '30days': 30, '90days': 90 };

/**
 * Get date range based on preset.
 *
 * @param {string} preset Preset name (7days, 30days, 90days, all).
 * @return {Object} from: the first of the site's days (YYYY-MM-DD), or null for all. to: null, for up to now.
 */
export const getDateRange = ( preset ) => {
	const days = PRESET_DAYS[ preset ];

	if ( ! days ) {
		return { from: null, to: null };
	}

	// Today where the site is, which can be another day than here.
	const today = dayjs( window.pressprimerAssignmentAdmin?.siteDate );

	return {
		// Today is one of the days.
		from: today.subtract( days - 1, 'day' ).format( 'YYYY-MM-DD' ),
		to: null,
	};
};

/**
 * Format grading turnaround time from seconds to human-readable string.
 *
 * @param {number} seconds Total seconds.
 * @return {string} Formatted duration (e.g., "2h 30m", "1d 5h").
 */
export const formatGradingTime = ( seconds ) => {
	if ( ! seconds || seconds === 0 ) {
		return '-';
	}

	const minutes = Math.floor( seconds / 60 );
	const hours = Math.floor( minutes / 60 );
	const days = Math.floor( hours / 24 );

	if ( days > 0 ) {
		const remainingHours = hours % 24;
		if ( remainingHours === 0 ) {
			return `${ days }d`;
		}
		return `${ days }d ${ remainingHours }h`;
	}

	if ( hours > 0 ) {
		const remainingMins = minutes % 60;
		if ( remainingMins === 0 ) {
			return `${ hours }h`;
		}
		return `${ hours }h ${ remainingMins }m`;
	}

	if ( minutes === 0 ) {
		return '< 1m';
	}

	return `${ minutes }m`;
};
