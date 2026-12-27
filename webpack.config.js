const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );
const path = require( 'path' );
// eslint-disable-next-line import/no-extraneous-dependencies
const CopyPlugin = require( 'copy-webpack-plugin' );

module.exports = {
	...defaultConfig,
	entry: {
		'assignment-editor': path.resolve(
			process.cwd(),
			'src',
			'assignment-editor',
			'index.js'
		),
		'assignment-list': path.resolve(
			process.cwd(),
			'src',
			'assignment-list',
			'index.js'
		),
		editors: path.resolve( process.cwd(), 'src', 'editors', 'index.js' ),
		'editors-loader': path.resolve(
			process.cwd(),
			'src',
			'editors',
			'loader.js'
		),
		'grading-interface': path.resolve(
			process.cwd(),
			'src',
			'grading-interface',
			'index.js'
		),
		grading: path.resolve( process.cwd(), 'src', 'grading', 'index.js' ),
		'grading-loader': path.resolve(
			process.cwd(),
			'src',
			'grading',
			'loader.js'
		),
		dashboard: path.resolve(
			process.cwd(),
			'src',
			'dashboard',
			'index.js'
		),
		reports: path.resolve( process.cwd(), 'src', 'reports', 'index.js' ),
		'settings-panel': path.resolve(
			process.cwd(),
			'src',
			'settings-panel',
			'index.js'
		),
		onboarding: path.resolve(
			process.cwd(),
			'src',
			'onboarding',
			'index.js'
		),
		'submission-detail': path.resolve(
			process.cwd(),
			'src',
			'submission-detail',
			'index.js'
		),
		'frontend-submission-viewer': path.resolve(
			process.cwd(),
			'src',
			'frontend-submission-viewer',
			'index.js'
		),
		viewers: path.resolve( process.cwd(), 'src', 'viewers', 'index.js' ),
		'viewers-loader': path.resolve(
			process.cwd(),
			'src',
			'viewers',
			'loader.js'
		),
		shell: path.resolve( process.cwd(), 'src', 'shell', 'index.tsx' ),
		'blocks/assignment/index': path.resolve(
			process.cwd(),
			'blocks',
			'assignment',
			'index.js'
		),
		'blocks/my-submissions/index': path.resolve(
			process.cwd(),
			'blocks',
			'my-submissions',
			'index.js'
		),
		'blocks/dashboard/index': path.resolve(
			process.cwd(),
			'blocks',
			'dashboard',
			'index.js'
		),
	},
	output: {
		path: path.resolve( process.cwd(), 'build' ),
		filename: ( pathData ) => {
			// Output blocks to their own directories
			if ( pathData.chunk.name.startsWith( 'blocks/' ) ) {
				return '[name].js';
			}
			return '[name].js';
		},
		// The viewers' libraries (src/viewers/libraries.js). The version keeps
		// browsers from using a file from before an update.
		chunkFilename: '[name].js?ver=[chunkhash:8]',
		// libraries.js sets it.
		publicPath: '',
	},
	optimization: {
		...defaultConfig.optimization,
		splitChunks: {
			cacheGroups: {
				...defaultConfig.optimization.splitChunks.cacheGroups,
				// Keeps each library in the one file that's named after it.
				defaultVendors: false,
			},
		},
	},
	plugins: [
		...( defaultConfig.plugins || [] ),
		new CopyPlugin( {
			patterns: [
				{
					from: path.resolve(
						process.cwd(),
						'node_modules',
						'pdfjs-dist',
						'build',
						'pdf.worker.min.js'
					),
					to: path.resolve(
						process.cwd(),
						'build',
						'pdf.worker.min.js'
					),
				},
			],
		} ),
	],
};
