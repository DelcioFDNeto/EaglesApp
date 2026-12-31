/**
 * Arena: o cenário da marca nas telas de entrada (cadastro pelo link, entrar,
 * convite). Enquanto alguma tela da Arena está aberta, o `<html>` ganha a
 * classe `arena-ativa` (fundo escuro também no "puxar" do iPhone) e a barra do
 * navegador (`theme-color`) acompanha o cenário.
 *
 * É contado: ao trocar de uma tela da Arena para outra, a que sai pode liberar
 * depois de a que entra ativar, e nada pode voltar à cor do app no meio disso.
 */

/** Cor base do cenário (o fundo do tema escuro). */
export const COR_ARENA = '#14080b';

const CLASSE = 'arena-ativa';
const SELETOR_META = 'meta[name="theme-color"]';

let ativas = 0;
let originais: { meta: { content: string }; content: string }[] = [];

export function ativarArena(doc: Document = document): () => void {
	if (ativas === 0) {
		const metas = Array.from(doc.querySelectorAll(SELETOR_META)) as unknown as {
			content: string;
		}[];
		originais = metas.map((meta) => ({ meta, content: meta.content }));
		for (const meta of metas) meta.content = COR_ARENA;
		doc.documentElement.classList.add(CLASSE);
	}
	ativas++;

	let liberada = false;
	return () => {
		if (liberada) return;
		liberada = true;
		ativas--;
		if (ativas > 0) return;
		for (const { meta, content } of originais) meta.content = content;
		originais = [];
		doc.documentElement.classList.remove(CLASSE);
		const temaExplicito = doc.documentElement.dataset?.tema;
		if (temaExplicito === 'escuro' || temaExplicito === 'claro') {
			const cor = temaExplicito === 'escuro' ? '#17090C' : '#FBF7F6';
			const metas = Array.from(doc.querySelectorAll(SELETOR_META)) as unknown as {
				content: string;
			}[];
			for (const meta of metas) meta.content = cor;
		}
	};
}
