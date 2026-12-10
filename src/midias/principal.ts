import { configDoAmbiente, criarServidorMidias, type ConfigServico } from './servidor';

/** Ponto de entrada do container de mídias (e de `npm run midias:dev`). */
function iniciar(cfg: ConfigServico): void {
	const porta = Number(process.env.PORT ?? 4000);
	const servidor = criarServidorMidias(cfg);
	servidor.listen(porta, '0.0.0.0', () => {
		console.log(`[midias] ouvindo na porta ${porta}, pasta ${cfg.raiz}`);
	});
	for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
		process.on(sinal, () => servidor.close(() => process.exit(0)));
	}
}

let cfg: ConfigServico | null = null;
try {
	cfg = configDoAmbiente();
} catch (e) {
	// Sem a chave a API também não usa o serviço: ficar parado (sem escutar)
	// é melhor que o container reiniciar em laço até alguém configurar.
	console.error(`[midias] ${(e as Error).message} O serviço fica parado até isso ser corrigido.`);
	const espera = setInterval(() => {}, 2 ** 31 - 1);
	for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
		process.on(sinal, () => {
			clearInterval(espera);
			process.exit(0);
		});
	}
}
if (cfg) iniciar(cfg);
