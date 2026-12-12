import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

function buildId() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}

// The label shows major and minor only. The handoff holds the bump rule.
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
const versionLabel = `v${version.split('.').slice(0, 2).join('.')}`;

const jsx = { runtime: 'automatic', importSource: 'preact' } as const;

export default defineConfig({
  base: '/personal-projects/stitch-counter/',
  define: { __VERSION__: JSON.stringify(versionLabel), __BUILD_ID__: JSON.stringify(buildId()) },
  oxc: { jsx },
  optimizeDeps: {
    rolldownOptions: { transform: { jsx } },
  },
  plugins: [{
    name: 'counter-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const template = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
        const manifestPath = 'manifest.webmanifest';
        const manifest = readFileSync(new URL('./public/' + manifestPath, import.meta.url), 'utf8');
        const icons = (JSON.parse(manifest) as { icons: { src: string }[] }).icons;
        const publicFiles = [manifestPath, 'icons/counter-180.png', ...icons.map(({ src }) => src)];
        const files = [...Object.keys(bundle), ...publicFiles].sort();
        if (!files.includes('index.html')) this.error('Missing HTML in the offline shell');

        const version = createHash('sha256').update(template).update(JSON.stringify(files));
        for (const file of files) {
          const item = bundle[file];
          const source = item
            ? item.type === 'asset' ? item.source : item.code
            : readFileSync(new URL('./public/' + file, import.meta.url));
          version.update(createHash('sha256').update(source).digest());
        }
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template.replace('__SHELL_VERSION__', version.digest('hex'))
            .replace('__SHELL_FILES__', JSON.stringify(files)),
        });
      },
    },
  }],
});
