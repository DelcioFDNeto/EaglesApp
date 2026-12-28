import type { OnNavigate } from '@sveltejs/kit';

/**
 * A versão nova do app baixa em segundo plano e assume sem avisar. A tela aberta continua com a
 * dela, que segue guardada no aparelho (`src/service-worker.ts`), e a nova entra na próxima troca de
 * tela.
 */

/** Cada versão do app tem o seu service worker. */
const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
let daPagina = sw?.controller;
// Na primeira visita, a página abre antes de ele existir: o primeiro que assume é o dela.
sw?.addEventListener('controllerchange', () => (daPagina ??= sw.controller));

/**
 * Esta troca de tela deve abrir o endereço do zero, já na versão nova. Só no toque num link: quando o
 * app leva a pessoa a outra tela sozinho, ela acabou de salvar algo, e o aviso sumiria junto.
 */
export function entraVersaoNova({
	type,
	from,
	to
}: Pick<OnNavigate, 'type' | 'from' | 'to'>): boolean {
	return (
		type === 'link' &&
		from?.url.pathname !== to?.url.pathname &&
		Boolean(daPagina) &&
		daPagina !== sw?.controller
	);
}

const HORA = 3_600_000;
let procurouEm = Date.now();

/** O navegador só procura versão nova ao abrir o app, e tem quem o deixe aberto por dias. */
export function procurarVersaoNova(): void {
	if (Date.now() - procurouEm < HORA) return;
	procurouEm = Date.now();
	void sw
		?.getRegistration()
		.then((registro) => registro?.update())
		.catch(() => {});
}
