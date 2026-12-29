import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { estiloDeNovo } from './deploy/estilo-de-novo';

export default defineConfig({
	plugins: [sveltekit(), estiloDeNovo()],
	define: {
		// Só o build da API (npm run build:api) liga o filtro "só /api" do hooks.server.ts.
		__EAGLES_SOMENTE_API__: JSON.stringify(process.env.BUILD_TARGET === 'api')
	},
	test: {
		include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
		environment: 'node',
		// A API roda em UTC: a suíte também, para pegar hora e data com 3 h de erro.
		env: { TZ: 'UTC' },
		// PGlite (Postgres em WASM) sobe do zero em cada suíte de integração;
		// limitar forks evita disputa excessiva de CPU com Argon2id em JS puro.
		testTimeout: 30_000,
		hookTimeout: 30_000,
		poolOptions: {
			forks: {
				maxForks: 4
			}
		}
	}
});
