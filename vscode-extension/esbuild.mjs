import esbuild from 'esbuild';

const sharedOptions = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'out/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
};

const isWatch = process.argv.includes('--watch');

if (isWatch) {
  esbuild.context({
    ...sharedOptions,
    sourcemap: true,
  }).then(ctx => {
    ctx.watch();
    console.log('Watching for changes...');
  }).catch(() => process.exit(1));
} else {
  esbuild.build({
    ...sharedOptions,
    sourcemap: false,
    minify: true,
  }).catch(() => process.exit(1));
}