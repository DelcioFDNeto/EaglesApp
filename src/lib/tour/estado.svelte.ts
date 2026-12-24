import { goto } from '$app/navigation';
import { sessao } from '$lib/sessao.svelte';
import { toasts } from '$lib/toasts.svelte';
import type { Component } from 'svelte';
import type { PassoTour, PlataformaTour } from './roteiro';

/**
 * Estado global do Tour Guiado do Eagles App.
 *
 * Controla início, avanço, retorno, salto por capítulo, reprodução automática,
 * sincronização com a gaveta de menu no celular e persistência por usuário.
 */

const PREFIXO_CHAVE = 'eagles:tour-visto:';

function chaveConclusao(pessoaId: string | null | undefined): string {
	return `${PREFIXO_CHAVE}${pessoaId || 'atual'}`;
}

function lerConcluido(pessoaId: string | null | undefined): boolean {
	try {
		return (
			typeof localStorage !== 'undefined' && localStorage.getItem(chaveConclusao(pessoaId)) === '1'
		);
	} catch {
		return false;
	}
}

function gravarConcluido(pessoaId: string | null | undefined): void {
	try {
		if (typeof localStorage !== 'undefined') {
			localStorage.setItem(chaveConclusao(pessoaId), '1');
		}
	} catch {
		// Storage bloqueado: segue sem erro.
	}
}

let ativo = $state(false);
/** O tour de quem está chegando, com poucas paradas. Não conta como o completo. */
let curto = false;
let plataforma = $state<PlataformaTour>('desktop');
let passos = $state<PassoTour[]>([]);
let indice = $state(0);
let navegando = $state(false);
let reproducaoAuto = $state(false);
let menuMovelSolicitado = $state(false);
let concluidoVersao = $state(0);

/**
 * O roteiro e a tela do tour só servem a quem abre o tour: chegam por import()
 * na primeira abertura, fora do JS inicial de toda página (RNF-03).
 */
let roteiro: typeof import('./roteiro') | null = null;
let tela = $state.raw<Component | null>(null);

async function baixarTour(): Promise<typeof import('./roteiro') | null> {
	if (roteiro && tela) return roteiro;
	try {
		const [modRoteiro, modTela] = await Promise.all([
			import('./roteiro'),
			import('./TourGuiado.svelte')
		]);
		roteiro = modRoteiro;
		tela = modTela.default;
		return roteiro;
	} catch {
		toasts.erro('Não foi possível abrir o tour. Verifique a conexão e tente de novo.');
		return null;
	}
}

export const tour = {
	get ativo() {
		return ativo;
	},
	/** A tela do tour: `null` até a primeira abertura. */
	get tela() {
		return tela;
	},
	get plataforma() {
		return plataforma;
	},
	get passos() {
		return passos;
	},
	get indice() {
		return indice;
	},
	get passoAtual(): PassoTour | null {
		return ativo ? (passos[indice] ?? null) : null;
	},
	get total() {
		return passos.length;
	},
	get navegando() {
		return navegando;
	},
	set navegando(v: boolean) {
		navegando = v;
	},
	get reproducaoAuto() {
		return reproducaoAuto;
	},
	get menuMovelSolicitado() {
		return menuMovelSolicitado;
	},
	set menuMovelSolicitado(v: boolean) {
		menuMovelSolicitado = v;
	},

	/** Reativo à conclusão: lê o marcador da pessoa atual no `localStorage`. */
	jaConcluiu(pessoaId?: string | null): boolean {
		void concluidoVersao;
		return lerConcluido(pessoaId ?? sessao.dados?.pessoaId);
	},

	async iniciar(opcoes: { indiceInicial?: number; curto?: boolean } = {}) {
		if (typeof window === 'undefined') return;
		const r = await baixarTour();
		if (!r) return;
		const perms = sessao.dados?.permissoes ?? [];
		const plat = r.detectarPlataforma(window.innerWidth);
		curto = opcoes.curto ?? false;
		const lista = r.montarRoteiroTour(perms, plat, { curto });
		if (lista.length === 0) return;

		plataforma = plat;
		passos = lista;
		indice = Math.max(0, Math.min(lista.length - 1, opcoes.indiceInicial ?? 0));
		reproducaoAuto = false;
		menuMovelSolicitado = false;
		ativo = true;
	},

	/** Recalcula o roteiro se a pessoa redimensionar entre celular e desktop no meio do tour. */
	atualizarPlataforma(largura: number) {
		if (!ativo || !roteiro) return;
		const nova = roteiro.detectarPlataforma(largura);
		if (nova === plataforma) return;
		const idAtual = passos[indice]?.id;
		const rotaAtual = passos[indice]?.rota;
		const perms = sessao.dados?.permissoes ?? [];
		const novos = roteiro.montarRoteiroTour(perms, nova, { curto });
		plataforma = nova;
		passos = novos;
		if (nova === 'desktop') menuMovelSolicitado = false;
		const novoIndice =
			novos.findIndex((p) => p.id === idAtual) !== -1
				? novos.findIndex((p) => p.id === idAtual)
				: novos.findIndex((p) => p.rota === rotaAtual);
		indice = novoIndice >= 0 ? novoIndice : Math.min(indice, Math.max(0, novos.length - 1));
	},

	avancar() {
		if (!ativo) return;
		if (indice + 1 < passos.length) {
			indice += 1;
		} else {
			void this.encerrar({ concluido: true, voltarAoInicio: true });
		}
	},

	voltar() {
		if (!ativo || indice <= 0) return;
		reproducaoAuto = false;
		indice -= 1;
	},

	irPara(alvo: number) {
		if (!ativo) return;
		reproducaoAuto = false;
		indice = Math.max(0, Math.min(passos.length - 1, alvo));
	},

	alternarAuto() {
		if (!ativo) return;
		reproducaoAuto = !reproducaoAuto;
	},

	pararAuto() {
		reproducaoAuto = false;
	},

	async encerrar(opcoes: { concluido?: boolean; voltarAoInicio?: boolean } = {}) {
		if (!ativo) return;
		ativo = false;
		reproducaoAuto = false;
		navegando = false;
		menuMovelSolicitado = false;
		if (opcoes.concluido && curto) {
			toasts.sucesso('Tour concluído! O completo, com todos os módulos, fica no topo do Início.');
		} else if (opcoes.concluido) {
			gravarConcluido(sessao.dados?.pessoaId);
			concluidoVersao += 1;
			toasts.sucesso('Tour concluído! Você pode refazê-lo quando quiser.');
		}
		// Sem conferir o endereço: se a última parada ainda está abrindo, ele é o
		// de antes, e a pessoa acabaria nela em vez do Início.
		if (opcoes.voltarAoInicio) await goto('/inicio');
	}
};
