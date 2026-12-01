import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
	test: {
		include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
		environment: 'node',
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
