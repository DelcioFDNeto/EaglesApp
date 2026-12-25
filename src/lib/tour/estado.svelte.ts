import { goto } from '$app/navigation';
import { emblemas } from '$lib/emblemas/estado.svelte';
import { sessao } from '$lib/sessao.svelte';
import { toasts } from '$lib/toasts.svelte';
import type { Component } from 'svelte';
import type { Motor } from './motor.svelte';
import { chaveDoTour } from './visto';

/**
 * A porta do tour guiado: abrir, fechar e se a pessoa já fez o completo.
 *
 * A moldura de toda página importa este arquivo, então ele fica pequeno: o
 * roteiro, o motor e a tela chegam por import() na primeira abertura, fora do
 * JS inicial (RNF-03).
 */

let ativo = $state(false);
let menuMovelSolicitado = $state(false);
let concluidoVersao = $state(0);
let tela = $state.raw<Component | null>(null);
let motor: Motor | null = null;

async function baixarTour(): Promise<Motor | null> {
	try {
		const [modMotor, modTela] = await Promise.all([
			import('./motor.svelte'),
			import('./TourGuiado.svelte')
		]);
		tela = modTela.default;
		return (motor = modMotor.motor);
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
	/** No celular, o passo que o tour explica está na gaveta do Menu. */
	get menuMovelSolicitado() {
		return menuMovelSolicitado;
	},
	set menuMovelSolicitado(v: boolean) {
		menuMovelSolicitado = v;
	},

	/** Reativo à conclusão: lê o marcador da pessoa atual no `localStorage`. */
	jaConcluiu(pessoaId?: string | null): boolean {
		void concluidoVersao;
		try {
			return localStorage.getItem(chaveDoTour(pessoaId ?? sessao.dados?.pessoaId)) === '1';
		} catch {
			return false;
		}
	},

	/** `curto` é o de quem está chegando; `aqui` já abre explicando a tela em que a pessoa está. */
	async iniciar({ curto = false, aqui = false }: { curto?: boolean; aqui?: boolean } = {}) {
		const m = await baixarTour();
		if (!m) return;
		m.abrir({
			permissoes: sessao.dados?.permissoes ?? [],
			pessoaId: sessao.dados?.pessoaId,
			largura: window.innerWidth,
			curto,
			aqui,
			aoConcluir: () => void this.encerrar({ concluido: true, voltarAoInicio: true })
		});
		if (m.passos.length === 0) return;
		menuMovelSolicitado = false;
		ativo = true;
	},

	async encerrar(opcoes: { concluido?: boolean; voltarAoInicio?: boolean } = {}) {
		if (!ativo) return;
		ativo = false;
		menuMovelSolicitado = false;
		if (opcoes.concluido) {
			if (motor?.curto) {
				toasts.sucesso('Tour concluído! O completo, com todos os módulos, fica no topo do Início.');
			} else {
				try {
					localStorage.setItem(chaveDoTour(sessao.dados?.pessoaId), '1');
				} catch {
					// Armazenamento bloqueado: o tour vale, só não fica marcado.
				}
				concluidoVersao += 1;
				toasts.sucesso('Tour concluído! Você pode refazê-lo quando quiser.');
			}
			emblemas.fez('tour');
		}
		// Sem conferir o endereço: se a última parada ainda está abrindo, ele é o
		// de antes, e a pessoa acabaria nela em vez do Início.
		if (opcoes.voltarAoInicio) await goto('/inicio');
	}
};
