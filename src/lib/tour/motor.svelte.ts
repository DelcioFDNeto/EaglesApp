import { guardarProgresso, lerProgresso, marcarVisto, type ProgressoTour } from './progresso';
import { detectarPlataforma, montarModulos, montarPassos, montarPassosDoCurto } from './roteiro';
import type { Ausentes, ModuloTour, PassoTour, PlataformaTour, TelaTour } from './roteiro';

/**
 * O tour andando: em que passo a pessoa está e para onde ela vai.
 *
 * Aqui não se toca na tela. Quem abre as telas e acha os botões é `palco.ts`,
 * que conta para cá o que não está na tela agora. Chega por import() quando
 * alguém abre o tour (ver `estado.svelte.ts`).
 */

/** Veio do teclado: a troca é na hora, sem animação. */
type Mexer = { semMovimento?: boolean };

export type Achado = {
	id: string;
	nome: string;
	texto: string;
	modulo: ModuloTour;
	tela: TelaTour | null;
};

const LIMITE_DA_BUSCA = 12;

const simples = (texto: string) =>
	texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** O nome que começa igual ganha; no assunto, o módulo vem antes dos botões que só o citam. */
function notaDe({ nome, texto, tela }: Achado, busca: string): number {
	if (simples(nome).startsWith(busca)) return 4;
	if (simples(nome).includes(busca)) return 3;
	if (!simples(texto).includes(busca)) return 0;
	return tela ? 1 : 2;
}

export class Motor {
	/** O de quem está chegando, com poucas paradas. Não conta como o completo. */
	curto = $state(false);
	plataforma = $state<PlataformaTour>('desktop');
	/** A capa também é o índice: dali se vai a qualquer módulo. */
	vista = $state<'capa' | 'passos'>('passos');
	modulos = $state.raw<ModuloTour[]>([]);
	passos = $state.raw<PassoTour[]>([]);
	indice = $state(0);
	/** De que lado o próximo texto entra: 1 quando a pessoa avança, -1 quando volta. */
	sentido = $state<1 | -1>(1);
	semMovimento = $state(false);
	/** O tour passa os passos sozinho. */
	auto = $state(false);
	progresso = $state.raw<ProgressoTour>({ vistos: [], onde: null });

	/** A capa foi aberta no meio do tour: fechá-la volta ao passo. */
	indiceAberto = $state(false);
	/** A pessoa pediu a explicação da tela em que está: `TourGuiado` olha qual é. */
	aqui = false;

	#permissoes: readonly string[] = [];
	#pessoaId: string | null = null;
	#ausentes: Ausentes = new Map();
	#aoConcluir: () => void = () => {};

	get passo(): PassoTour | null {
		return this.passos[this.indice] ?? null;
	}

	/** De onde dá para continuar; `null` para quem ainda não saiu do começo. */
	get parada(): PassoTour | null {
		const i = this.passos.findIndex((p) => p.id === this.progresso.onde);
		return i > 0 ? this.passos[i]! : null;
	}

	get porVer(): ModuloTour[] {
		return this.modulos.filter((m) => !this.progresso.vistos.includes(m.id));
	}

	abrir(opcoes: {
		permissoes: readonly string[];
		pessoaId: string | null | undefined;
		largura: number;
		curto?: boolean;
		/** Abre explicando a tela em que a pessoa está, sem passar pela capa. */
		aqui?: boolean;
		/** Depois do último passo. */
		aoConcluir: () => void;
	}): void {
		this.#permissoes = opcoes.permissoes;
		this.#pessoaId = opcoes.pessoaId ?? null;
		this.#aoConcluir = opcoes.aoConcluir;
		this.#ausentes = new Map();
		this.curto = opcoes.curto ?? false;
		this.aqui = opcoes.aqui ?? false;
		this.progresso = lerProgresso(this.#pessoaId);
		this.auto = false;
		this.sentido = 1;
		this.semMovimento = false;
		this.indice = 0;
		this.#escrever(detectarPlataforma(opcoes.largura));
		this.indiceAberto = false;
		this.vista = this.curto ? 'passos' : 'capa';
	}

	#escrever(plataforma: PlataformaTour) {
		this.plataforma = plataforma;
		this.modulos = montarModulos(this.#permissoes, plataforma);
		this.passos = this.curto
			? montarPassosDoCurto(this.#permissoes, plataforma)
			: montarPassos(this.modulos, this.#ausentes);
	}

	#ir(indice: number, { semMovimento = false }: Mexer = {}) {
		const alvo = Math.max(0, Math.min(this.passos.length - 1, indice));
		this.semMovimento = semMovimento;
		this.sentido = alvo < this.indice ? -1 : 1;
		this.indice = alvo;
		this.vista = 'passos';
		this.#guardar();
	}

	#guardar() {
		const p = this.passo;
		if (this.curto || !p) return;
		// A lista do que não está na tela só existe depois de olhar a tela: recomeça por ela.
		const dela = p.modulo.telas.length > 1 ? p.tela.id : p.modulo.id;
		const onde = p.tipo === 'fim' ? null : p.tipo === 'mais' ? dela : p.id;
		let progresso: ProgressoTour = { ...this.progresso, onde };
		if (p.posicao === p.totalDoModulo && p.tipo !== 'fim') {
			progresso = marcarVisto(progresso, p.modulo.id);
		}
		this.progresso = progresso;
		guardarProgresso(this.#pessoaId, progresso);
	}

	comecar(mexer?: Mexer): void {
		this.auto = false;
		this.#ir(0, mexer);
	}

	continuar(mexer?: Mexer): void {
		this.irPara(this.parada?.id ?? this.passos[0]!.id, mexer);
	}

	avancar(mexer?: Mexer): void {
		if (this.indice + 1 >= this.passos.length) this.#aoConcluir();
		else this.#ir(this.indice + 1, mexer);
	}

	voltar(mexer?: Mexer): void {
		this.auto = false;
		if (this.indice > 0) this.#ir(this.indice - 1, mexer);
		else if (!this.curto) this.abrirCapa();
	}

	/** Da abertura, pula o módulo; de dentro dele, pula a tela. */
	pular(mexer?: Mexer): void {
		const p = this.passo;
		if (!p) return;
		const outro = (x: PassoTour) =>
			x.modulo !== p.modulo || x.tipo === 'fim' || (p.tipo !== 'modulo' && x.tela !== p.tela);
		const i = this.passos.findIndex((x, i) => i > this.indice && outro(x));
		if (i >= 0) this.#ir(i, mexer);
	}

	/** Vai a um módulo, a uma tela ou a um botão, pelo id do roteiro. */
	irPara(id: string, mexer?: Mexer): void {
		this.auto = false;
		const i = this.#indiceDe(id);
		if (i >= 0) this.#ir(i, mexer);
	}

	/** O passo com este id. A tela única de um módulo não tem passo só dela: é a abertura. */
	#indiceDe(id: string | undefined): number {
		const i = this.passos.findIndex((p) => p.id === id);
		return i >= 0 ? i : this.passos.findIndex((p) => p.tela.id === id);
	}

	abrirCapa(): void {
		this.auto = false;
		this.indiceAberto = true;
		this.vista = 'capa';
	}

	fecharCapa(): void {
		this.vista = 'passos';
	}

	alternarAuto(): void {
		this.auto = !this.auto;
	}

	/**
	 * Quais botões desta tela não estão nela agora: eles saem da fila e vão
	 * juntos para o fim, com "Aparece quando…" (TG-03).
	 */
	definirAusentes(tela: string, botoes: Iterable<string>): void {
		const agora = this.passo;
		// Lendo a lista deles, ela não muda embaixo dos olhos.
		if (this.curto || (agora?.tipo === 'mais' && agora.tela.id === tela)) return;
		const novos = new Set(botoes);
		const antes = this.#ausentes.get(tela) ?? new Set<string>();
		if (antes.size === novos.size && [...novos].every((b) => antes.has(b))) return;

		this.#ausentes = new Map(this.#ausentes).set(tela, novos);
		const daqui = this.passos.slice(this.indice).filter((p) => p.tela.id === agora?.tela.id);
		this.passos = montarPassos(this.modulos, this.#ausentes);
		this.#reencontrar([...daqui.map((p) => p.id), `${agora?.tela.id}+`, agora?.tela.id]);
	}

	/** Recalcula o roteiro se a pessoa virar o aparelho no meio do tour. */
	atualizarPlataforma(largura: number): void {
		const nova = detectarPlataforma(largura);
		if (nova === this.plataforma) return;
		const agora = this.passo;
		// O que está à vista no celular não é o mesmo que no computador.
		this.#ausentes = new Map();
		this.#escrever(nova);
		this.#reencontrar([agora?.id, agora?.tela.id, agora?.modulo.id]);
	}

	/** Fica no primeiro destes passos que ainda existir. */
	#reencontrar(ids: (string | undefined)[]) {
		for (const id of ids) {
			const i = this.#indiceDe(id);
			if (i < 0) continue;
			this.indice = i;
			this.#guardar();
			return;
		}
		this.indice = Math.min(this.indice, this.passos.length - 1);
	}

	/** Acha um botão, uma tela ou um módulo pelo nome; o que só está no texto vem depois. */
	procurar(texto: string): Achado[] {
		const busca = simples(texto);
		if (!busca) return [];
		const achados: (Achado & { nota: number })[] = [];
		const olhar = (a: Achado) => {
			const nota = notaDe(a, busca);
			if (nota > 0) achados.push({ ...a, nota });
		};
		for (const modulo of this.modulos) {
			olhar({ id: modulo.id, nome: modulo.titulo, texto: modulo.serve, modulo, tela: null });
			for (const tela of modulo.telas) {
				// Com uma tela só, ela é o próprio módulo.
				if (modulo.telas.length > 1) {
					olhar({ id: tela.id, nome: tela.nome, texto: tela.resumo, modulo, tela });
				}
				for (const b of tela.botoes) {
					olhar({ id: b.id, nome: b.nome, texto: b.faz, modulo, tela });
				}
			}
		}
		// `sort` mantém a ordem do menu entre os que têm a mesma nota.
		return achados.sort((a, b) => b.nota - a.nota).slice(0, LIMITE_DA_BUSCA);
	}
}

export const motor = new Motor();
