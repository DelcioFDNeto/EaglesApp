import { emblemas } from '$lib/emblemas/estado.svelte';
import { ehIphone, estaInstalado } from './navegador';

/** O convite que o Android e o computador dão ao app para instalar. Serve uma vez só. */
type Convite = Event & {
	prompt: () => Promise<unknown>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let convite = $state.raw<Convite | null>(null);
let porPassos = $state(false);

export const instalacao = {
	/** O navegador instala com um toque. */
	get comUmToque(): boolean {
		return convite !== null;
	},

	/** iPhone: não há botão, a pessoa segue os passos. */
	get porPassos(): boolean {
		return porPassos;
	},

	/** Chamado na abertura do app: o navegador convida uma vez, em qualquer tela. */
	ouvir(): void {
		porPassos = ehIphone() && !estaInstalado();
		window.addEventListener('beforeinstallprompt', (e) => {
			// Sem isto, o navegador mostra o aviso dele fora de hora.
			e.preventDefault();
			convite = e as Convite;
		});
		window.addEventListener('appinstalled', () => {
			convite = null;
			emblemas.fez('instalou');
		});
	},

	/** Abre a pergunta do navegador e devolve se a pessoa aceitou. */
	async instalar(): Promise<boolean> {
		const atual = convite;
		if (!atual) return false;
		convite = null;
		await atual.prompt();
		const aceitou = (await atual.userChoice).outcome === 'accepted';
		// O navegador ainda baixa e instala; o "appinstalled" chega depois, quando chega.
		if (aceitou) emblemas.fez('instalou');
		return aceitou;
	}
};
