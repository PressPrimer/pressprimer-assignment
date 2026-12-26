/**
 * Dashboard contract types
 *
 * Add-on builds can import these to type their screens.
 *
 * @package
 * @since 3.0.0
 */

import type { ComponentType, ReactNode } from 'react';

export type ShellWidth = 'content' | 'wide' | 'full';

export interface ShellUser {
	id: number;
	name: string;
}

export interface ShellRoute {
	/** The open screen's ID. */
	screenId: string;
	/** The path after the screen's ID, which the screen owns. */
	subPath: string[];
	/** The route as it appears in the address, without '#/'. */
	raw: string;
}

export interface NavigateOptions {
	/** Replace the current history entry instead of adding one. */
	replace?: boolean;
	/** Don't ask the navigation guard, e.g. right after saving. */
	force?: boolean;
}

export interface NavigationAttempt {
	to: string;
	from: string;
	/**
	 * 'navigate': navigate() or a menu click. 'history': back, forward or a
	 * typed address. 'unload': reload or close; the browser asks the user
	 * itself, so don't open a dialog for it.
	 */
	reason: 'navigate' | 'history' | 'unload';
}

/** Returns false to keep the user on the current route. */
export type NavigationGuard = ( attempt: NavigationAttempt ) => boolean;

/** Returns false when the navigation guard refused. */
export type Navigate = ( route: string, options?: NavigateOptions ) => boolean;

/** Ant Design settings, for ConfigProvider's theme. */
export interface ShellTheme {
	token: Record< string, string | number >;
}

export type GetPopupContainer = ( el?: Element | null ) => HTMLElement;

export interface ScreenProps {
	user: ShellUser;
	route: ShellRoute;
	navigate: Navigate;
	/** Set the one navigation guard, or null to clear it. Clear it on unmount. */
	setNavigationGuard: ( guard: NavigationGuard | null ) => void;
	/** Read a message out to screen reader users. */
	announce: ( message: string ) => void;
	/** For Ant Design's ConfigProvider, with getPopupContainer. */
	theme: ShellTheme;
	getPopupContainer: GetPopupContainer;
	/** For file links. apiFetch adds its own. */
	restNonce: string;
}

export interface HomeCardProps {
	user: ShellUser;
	navigate: Navigate;
}

/**
 * A screen. Throw an apiFetch error while rendering and the dashboard shows
 * the right message for it ("You no longer have access" for a 403).
 */
export type ScreenComponent = ComponentType< ScreenProps >;
export type HomeCardComponent = ComponentType< HomeCardProps >;

/** Collapsed or not is remembered in the browser, per screen and section. */
export interface SectionProps {
	/** Unique within the screen. */
	id: string;
	title: string;
	collapsible?: boolean;
	defaultCollapsed?: boolean;
	/** Buttons at the end of the heading row. */
	actions?: ReactNode;
	children?: ReactNode;
}

/** window.PPA.shell */
export interface ShellApi {
	version: number;
	registerScreen: ( id: string, component: ScreenComponent ) => void;
	registerHomeCard: (
		id: string,
		component: HomeCardComponent,
		options?: { order?: number }
	) => void;
	navigate: Navigate;
	setNavigationGuard: ( guard: NavigationGuard | null ) => void;
	announce: ( message: string ) => void;
	getTheme: ( el?: Element | null ) => ShellTheme;
	getPopupContainer: GetPopupContainer;
	components: { Section: ComponentType< SectionProps > };
}

/** An Error, or the object apiFetch rejects with. */
export interface ApiError {
	name?: string;
	code?: string;
	data?: { status?: number };
}

/** 'grading' is also work that is graded but not returned yet. */
export type SubmissionStatus = 'submitted' | 'grading' | 'returned';

/** A submission in a list, from /ppa/v1/my-submissions. */
export interface SubmissionItem {
	id: number;
	assignment_id: number;
	assignment_title: string;
	submission_number: number;
	status: SubmissionStatus;
	/** UTC, for sorting. */
	submitted_at: string | null;
	submitted_display: string;
	is_late: boolean;
	/** Null until it's returned. */
	grade: {
		grade_display: string;
		is_result: boolean;
		passed: boolean | null;
	} | null;
}

export interface SubmissionFile {
	id: number;
	name: string;
	extension: string;
	mime_type: string;
	size: number;
	size_display: string;
	/** The addresses have a nonce of their own. */
	view_url: string;
	download_url: string;
}

/** A returned grade, with everything the learner may see. */
export type SubmissionGrade = NonNullable< SubmissionItem[ 'grade' ] > & {
	/** What a result means. */
	description: string;
	/** HTML. */
	feedback: string;
	/** 'ai' when nobody has changed an automatic grade. */
	graded_by: 'teacher' | 'ai' | null;
	/** Null when a computer graded it, or the grader's account is gone. */
	grader_name: string | null;
	graded_at: string | null;
	graded_display: string;
	/** HTML from add-ons, such as a rubric's scores. */
	after_grade_html: string;
};

/** From /ppa/v1/my-submissions/{id}. */
export interface SubmissionDetails extends SubmissionItem {
	grade: SubmissionGrade | null;
	student_notes: string;
	/** 'content' is as written, 'html' to show on a page. */
	text: { content: string; html: string; word_count: number } | null;
	files: SubmissionFile[];
	/** When automated cleanup removed the files. */
	files_removed: { date: string } | null;
	/** Whether to offer the document viewers. */
	show_document: boolean;
	/** Empty when it isn't known. */
	assignment_url: string;
	/** 'remaining' is null without a limit. */
	resubmit: { allowed: boolean; remaining: number | null };
	/** Earlier attempts, latest first. */
	previous: SubmissionItem[];
}

/** A file with the names the viewers use. */
export interface ViewerFile extends SubmissionFile {
	original_filename: string;
	file_extension: string;
	file_size: number;
	formatted_size: string;
}

/** See ../viewers/DocumentPanel.jsx. */
export type DocumentPanelComponent = ComponentType< {
	context: 'learner';
	surface: 'dashboard';
	readOnly: boolean;
	submissionId: number;
	files: ViewerFile[];
	textContent: string | null;
	wordCount: number | null;
	data: SubmissionDetails;
	fetchFile: ( file: ViewerFile ) => Promise< Response >;
	fileUrl: ( file: ViewerFile, options?: { purpose?: string } ) => string;
	theme: ShellTheme;
	getPopupContainer: GetPopupContainer;
} >;

export interface SubmissionPage {
	items: SubmissionItem[];
	total: number;
	total_pages: number;
	/** Every assignment the learner has submitted to, whatever the filters. */
	assignments: { id: number; title: string }[];
}

export interface SubmissionSummary {
	recent: SubmissionItem[];
	returned_since: number;
}

export interface ScreenEntry {
	id: string;
	label: string;
	group: string;
	icon: string;
	order: number;
}

/** window.pressprimerAssignmentShellData, from get_boot_payload() in PHP. */
export interface BootData {
	/** Null when logged out. */
	user: ShellUser | null;
	screens: ScreenEntry[];
	groups: Record< string, { label: string; order: number } >;
	/** Links to other pages, such as Quiz's dashboard. */
	externalLinks: { id: string; label: string; url: string }[];
	homeUrl: string;
	loginUrl: string;
	/** Empty when registration is closed. */
	registerUrl: string;
	branding: { logoUrl: string; productName: string; siteName: string };
	width: ShellWidth;
	restNonce: string;
	/** True when PHP rendered the page's content and the app must not. */
	serverView: boolean;
}

declare global {
	interface Window {
		PPA?: {
			shell?: ShellApi;
			/** The page has only load() until it's used. */
			viewers?: {
				load: () => Promise< {
					DocumentPanel: DocumentPanelComponent;
				} >;
			};
		};
		pressprimerAssignmentShellData?: BootData;
	}
}
