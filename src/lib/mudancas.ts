/**
 * Os dados podem ter mudado sem a tela que está aberta: a pessoa ficou um tempo fora do app, a
 * internet voltou, ou o Asa gravou algo no painel por cima dela. A tela se atualiza sozinha.
 */
import { sessao } from '$lib/sessao.svelte';
import { procurarVersaoNova } from '$lib/versao-nova';

/** `gravou`: algo mudou agora, por cima da tela, e o que ela mostra ficou velho. */
type Recarregar = (gravou: boolean) => void;
const telas = new Set<Recarregar>();

/** Diz como a tela se atualiza. Devolve como parar de ouvir, para o `onMount`. */
export function aoMudar(recarregar: Recarregar): () => void {
	telas.add(recarregar);
	return () => void telas.delete(recarregar);
}

/** O que estiver aberto, e o menu junto. */
function atualizar(quais: Iterable<Recarregar>, gravou: boolean): void {
	void sessao.atualizar();
	for (const recarregar of quais) recarregar(gravou);
}

/** O Asa gravou algo. */
export const avisarMudanca = () => atualizar(telas, true);

/** Menos que isso é só olhar outro app. */
const FORA_MS = 30_000;
/** Ao acordar, o aparelho ainda está religando a rede. */
const RELIGAR_MS = 500;

/** A pessoa está no meio de algo que uma atualização atrapalharia: fica para a próxima volta. */
const ocupada = () =>
	document.querySelector('dialog[open], [role="dialog"]') !== null ||
	document.activeElement?.matches('input, textarea, select, [contenteditable]') === true;

/** Para o `onMount` do app. Devolve como parar. */
export function ouvirVolta(): () => void {
	let saiuEm: number | undefined;
	let internetVoltou = false;
	let espera: ReturnType<typeof setTimeout> | undefined;

	function aoVoltar() {
		// A tela que abrir enquanto isso já vem nova.
		const abertas = [...telas];
		clearTimeout(espera);
		espera = setTimeout(() => {
			if (!navigator.onLine || ocupada()) return;
			procurarVersaoNova();
			const ainda = abertas.filter((tela) => telas.has(tela));
			atualizar(ainda, false);
		}, RELIGAR_MS);
	}

	function aoTrocarDeApp() {
		if (document.visibilityState !== 'visible') {
			saiuEm = Date.now();
			return;
		}
		const demorou = saiuEm !== undefined && Date.now() - saiuEm >= FORA_MS;
		if (demorou || internetVoltou) aoVoltar();
		saiuEm = undefined;
		internetVoltou = false;
	}

	function aoVoltarInternet() {
		if (document.visibilityState === 'visible') aoVoltar();
		else internetVoltou = true;
	}

	document.addEventListener('visibilitychange', aoTrocarDeApp);
	window.addEventListener('online', aoVoltarInternet);
	return () => {
		clearTimeout(espera);
		document.removeEventListener('visibilitychange', aoTrocarDeApp);
		window.removeEventListener('online', aoVoltarInternet);
	};
}
