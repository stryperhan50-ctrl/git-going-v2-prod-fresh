/*---------------------------------------------------------------------------------------------
 *  VS Code Web Extension Webpack Configuration
 *  Target: webworker (for vscode.dev / github.dev)
 *--------------------------------------------------------------------------------------------*/

//@ts-check
'use strict';

const path = require('path');
const webpack = require('webpack');

/** @type {import('webpack').Configuration} */
const webExtensionConfig = {
    mode: 'none',
    target: 'webworker',
    entry: {
        extension: './src/web/extension.ts'
    },
    output: {
        filename: '[name].js',
        path: path.join(__dirname, './dist/web'),
        libraryTarget: 'commonjs',
        devtoolModuleFilenameTemplate: '../../[resource-path]'
    },
    resolve: {
        mainFields: ['browser', 'module', 'main'],
        extensions: ['.ts', '.js'],
        alias: {},
        fallback: {
            // Node.js polyfills - we don't need them, so set to false
            'path': false,
            'fs': false,
            'os': false,
            'crypto': false,
            'stream': false,
            'buffer': false,
            'util': false,
            'assert': false,
            'http': false,
            'https': false,
            'url': false,
            'zlib': false,
            'child_process': false,
            'net': false,
            'tls': false
        }
    },
    module: {
        rules: [
            {
                test: /\.ts$/,
                exclude: /node_modules/,
                use: [
                    {
                        loader: 'ts-loader'
                    }
                ]
            }
        ]
    },
    plugins: [
        new webpack.ProvidePlugin({
            process: 'process/browser'
        }),
        new webpack.DefinePlugin({
            'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production')
        })
    ],
    externals: {
        'vscode': 'commonjs vscode'
    },
    performance: {
        hints: false
    },
    devtool: 'nosources-source-map',
    infrastructureLogging: {
        level: 'log'
    }
};

module.exports = [webExtensionConfig];
