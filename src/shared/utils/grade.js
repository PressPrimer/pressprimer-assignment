/**
 * A submission's grade as people read it
 *
 * @package
 * @since 3.0.0
 */

/**
 * Get a grade's text: "85 / 100", or a result such as "Competent".
 *
 * The server makes it, with format_grade(), so that every screen, email and
 * export says the same, with the site's number format.
 *
 * @param {Object} submission Submission from any of our REST routes.
 * @return {string} Plain text. Empty without a grade.
 */
export const formatGrade = ( submission ) => submission.grade_display || '';
