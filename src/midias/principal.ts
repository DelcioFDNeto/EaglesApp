import { configDoAmbiente, criarServidorMidias } from './servidor';

/** Ponto de entrada do container de mídias (e de `npm run midias:dev`). */
const cfg = configDoAmbiente();
const porta = Number(process.env.PORT ?? 4000);
const servidor = criarServidorMidias(cfg);

servidor.listen(porta, '0.0.0.0', () => {
	console.log(`[midias] ouvindo na porta ${porta}, pasta ${cfg.raiz}`);
});

for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
	process.on(sinal, () => servidor.close(() => process.exit(0)));
}
