/** Conta à API o que a pessoa fez e mostra os emblemas novos. Só se usa por `estado.svelte.ts`. */
import { estaInstalado } from '$lib/alertas/navegador';
import { api } from '$lib/api';
import { doAparelho, guardarNoServidor } from '$lib/conquistas/guardadas';
import { CONQUISTAS, pessoaDoToken, reivindicar } from '$lib/conquistas/regras';
import { telaCheia } from '$lib/navegacao';
import { sessao } from '$lib/sessao.svelte';
import type { ChaveConquista, MarcaDoAparelho } from '$shared/conquistas';
import type { EmblemaGanho } from '$shared/emblemas';
import CartaoDoAviso from './CartaoDoAviso.svelte';
import { emblemas } from './estado.svelte';

/** A abertura animada cobre a tela; depois dela, a pessoa ainda acha onde está. */
const ESPERA_AO_ABRIR_MS = 2_000;
/** Quem deixa o app aberto confere ao voltar a ele, no máximo a cada tanto. */
const INTERVALO_MS = 30 * 60_000;

let conferidoEm = 0;
let ouvindo = false;
/** Os que já apareceram aqui, de cada pessoa: a API pode repetir enquanto não sabe. */
const mostrados = new Set<string>();

const quemUsa = () => pessoaDoToken(localStorage.getItem('eagles_token'));

/** O visitante não tem perfil no app, e o Master não é da equipe. */
async function coleciona(): Promise<boolean> {
	if (!sessao.dados) await sessao.carregar();
	const { permissoes = [], papeis = [] } = sessao.dados ?? {};
	return permissoes.includes('person.view') && !papeis.includes('master');
}

/** Os que a pessoa ganhou e o app ainda não mostrou; nulo se a API é a de antes dos emblemas. */
async function conferir(pessoaId: string): Promise<EmblemaGanho[] | null> {
	conferidoEm = Date.now();
	try {
		const res = await api.post('/api/emblemas/conferir', {
			marcas: doAparelho(localStorage, pessoaId)
		});
		if (res.status === 404) return null;
		return res.ok ? (await res.json()).novos : [];
	} catch {
		// Sem conexão: saem na próxima vez.
		return [];
	}
}

/** Mostra os novos e só então conta à API: se a resposta dela se perde no caminho, eles voltam. */
function mostrar(pessoaId: string, novos: EmblemaGanho[]): void {
	// Quem saiu da conta enquanto a resposta vinha vê os seus na próxima vez que entrar.
	if (novos.length === 0 || quemUsa() !== pessoaId) return;
	const chave = (e: EmblemaGanho) => `${pessoaId} ${e.id}`;
	emblemas.chegaram(
		novos.filter((e) => !mostrados.has(chave(e))),
		CartaoDoAviso
	);
	for (const e of novos) mostrados.add(chave(e));
	const vistos = novos.map((e) => e.id);
	void api.patch('/api/emblemas/conferir', { vistos }, { keepalive: true }).catch(() => {});
}

export async function depoisDeFazer(marca?: MarcaDoAparelho): Promise<void> {
	const pessoaId = quemUsa();
	if (!pessoaId) return;
	const agora = new Date();
	const primeiraVez = marca !== undefined && reivindicar(localStorage, pessoaId, marca, agora);
	// Das marcas, só a resposta a um encontro volta a contar.
	if (marca && marca !== 'presenca' && !primeiraVez) return;
	const novos = (await coleciona()) ? await conferir(pessoaId) : null;
	if (novos) return mostrar(pessoaId, novos);

	if (!primeiraVez || !(marca in CONQUISTAS) || quemUsa() !== pessoaId) return;
	const conquista = marca as ChaveConquista;
	guardarNoServidor([{ chave: conquista, em: agora.toISOString() }]);
	emblemas.mostrar({ conquista }, CartaoDoAviso);
}

export async function aoAbrir(): Promise<void> {
	if (!ouvindo) {
		ouvindo = true;
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState !== 'visible' || Date.now() - conferidoEm < INTERVALO_MS) return;
			void deTempoEmTempo();
		});
	}
	await deTempoEmTempo();
}

async function deTempoEmTempo(): Promise<void> {
	await new Promise((pronto) => setTimeout(pronto, ESPERA_AO_ABRIR_MS));
	const pessoaId = quemUsa();
	// Na cerimônia, o aviso de uma pessoa sairia no telão.
	if (!pessoaId || telaCheia(location.pathname) || !(await coleciona())) return;
	if (estaInstalado()) reivindicar(localStorage, pessoaId, 'instalou');
	mostrar(pessoaId, (await conferir(pessoaId)) ?? []);
}
