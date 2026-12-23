import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PGLITE_DB = path.resolve(__dirname, 'pglite-db.mjs').replace(/\\/g, '/');

export default defineConfig({
	plugins: [
		{
			name: 'e2e-pglite-override',
			enforce: 'pre',
			async resolveId(source, importer, options) {
				if (importer?.replace(/\\/g, '/') === PGLITE_DB) return null;
				if (
					source === '$server/db' ||
					source === '$lib/server/db' ||
					source.endsWith('/server/db') ||
					source.endsWith('/server/db/index.ts')
				) {
					return PGLITE_DB;
				}
				const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
				if (resolved?.id?.replace(/\\/g, '/').endsWith('/src/lib/server/db/index.ts')) {
					return PGLITE_DB;
				}
				return null;
			},
			/**
			 * O Node encerra a conexão parada depois de poucos segundos. Se isso acontece com o servidor
			 * ocupado, montando uma tela, o próximo pedido do teste (`page.request`) falha com ECONNRESET.
			 */
			configureServer({ httpServer }) {
				if (httpServer) httpServer.keepAliveTimeout = 10 * 60_000;
			}
		},
		sveltekit()
	]
});
