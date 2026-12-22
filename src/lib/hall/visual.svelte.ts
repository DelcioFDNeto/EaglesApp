/**
 * Estado reativo do Estúdio Visual do Hall da Fama e do Eagles Awards.
 *
 * Dois escopos isolados:
 *   1. Global (`visualHall`): visual da vitrine de Troféus e padrão para anos sem tema próprio.
 *      Persiste no servidor (`GET/PUT /api/hall/visual`) e em ajuste pessoal local (`localStorage`).
 *   2. Por edição anual (`criarVisualEdicao`): tema próprio de cada Eagles Awards (`award_edition.visual_config`),
 *      ex.: Star Wars em 2026. Quando salvo na edição, prevalece sempre ao visitar aquele ano —
 *      mesmo que alguém troque o tema global no Estúdio 3D.
 */
import {
	CONFIG_VISUAL_PADRAO,
	aplicarPresetVisual,
	detectarCapacidadeNavegador,
	estiloCssDoHall,
	normalizarConfigVisual,
	resolverPerfilGrafico,
	resolverVisualEdicao,
	type ConfigVisualHall,
	type PerfilGraficoResolvido,
	type PresetVisualId
} from '$shared/hall/visual';
import { buscarVisualHall, limparVisualEdicao, salvarVisualHall } from './api';

export type EscopoVisualAno = 'awards' | 'trofeus';

export interface ControladorVisualHall {
	readonly config: ConfigVisualHall;
	readonly estiloCss: string;
	readonly perfilGrafico: PerfilGraficoResolvido;
	readonly temAjusteLocal: boolean;
	readonly salvandoEquipe: boolean;
	/** Ano da edição/vitrine quando o controlador atua num ano específico; null no visual global. */
	readonly anoEdicao: number | null;
	/** Tipo do escopo anual (`awards` ou `trofeus`); null no visual global. */
	readonly escopoEdicao: EscopoVisualAno | null;
	/** Verdadeiro quando o ano possui tema próprio fixo salvo no servidor. */
	readonly temaProprioSalvo: boolean;
	atualizar(mutador: (atual: ConfigVisualHall) => void, marcarPersonalizado?: boolean): void;
	aplicarPreset(id: Exclude<PresetVisualId, 'personalizado'>, preservarTempos?: boolean): void;
	restaurarPadraoEquipe(): void;
	restaurarFabrica(): void;
	importarJson(texto: string): { ok: true } | { ok: false; erro: string };
	exportarJson(): string;
	salvarParaEquipe(): Promise<ConfigVisualHall>;
	removerTemaEdicao?(): Promise<void>;
}

const CHAVE_LOCAL = 'eagles_hall_visual_v1';

function lerLocal(): ConfigVisualHall | null {
	if (typeof window === 'undefined') return null;
	try {
		const bruto = window.localStorage.getItem(CHAVE_LOCAL);
		if (!bruto) return null;
		return normalizarConfigVisual(JSON.parse(bruto));
	} catch {
		return null;
	}
}

function gravarLocal(cfg: ConfigVisualHall | null) {
	if (typeof window === 'undefined') return;
	try {
		if (cfg === null) window.localStorage.removeItem(CHAVE_LOCAL);
		else window.localStorage.setItem(CHAVE_LOCAL, JSON.stringify(cfg));
	} catch {
		// Modo privado ou quota cheia: mantém apenas em memória.
	}
}

class EstadoVisualHall implements ControladorVisualHall {
	readonly anoEdicao = null;
	readonly escopoEdicao = null;
	readonly temaProprioSalvo = false;

	/** Configuração ativa na interface (atualiza 3D, shaders e CSS na hora). */
	config = $state<ConfigVisualHall>(lerLocal() ?? structuredClone(CONFIG_VISUAL_PADRAO));
	/** Última configuração salva pela equipe no servidor. */
	padraoEquipe = $state<ConfigVisualHall>(structuredClone(CONFIG_VISUAL_PADRAO));
	/** Verdadeiro quando há ajuste local ainda diferente do padrão da equipe. */
	temAjusteLocal = $state(lerLocal() !== null);
	carregadoServidor = $state(false);
	salvandoEquipe = $state(false);

	readonly estiloCss = $derived(estiloCssDoHall(this.config));
	readonly perfilGrafico = $derived(
		resolverPerfilGrafico(this.config.efeitos3d.qualidade, detectarCapacidadeNavegador())
	);

	async sincronizarServidor(): Promise<void> {
		if (this.carregadoServidor) return;
		try {
			const { visual } = await buscarVisualHall();
			const norm = normalizarConfigVisual(visual);
			this.padraoEquipe = norm;
			if (!this.temAjusteLocal) {
				this.config = structuredClone(norm);
			}
			this.carregadoServidor = true;
		} catch {
			// Offline ou sem sessão: segue com local/padrão sem falhar a tela.
		}
	}

	atualizar(mutador: (atual: ConfigVisualHall) => void, marcarPersonalizado = true) {
		const proximo = structuredClone($state.snapshot(this.config));
		mutador(proximo);
		if (marcarPersonalizado) proximo.preset = 'personalizado';
		this.config = normalizarConfigVisual(proximo);
		this.temAjusteLocal = true;
		gravarLocal(this.config);
	}

	aplicarPreset(id: Exclude<PresetVisualId, 'personalizado'>, preservarTempos = true) {
		this.config = aplicarPresetVisual(id, $state.snapshot(this.config), preservarTempos);
		this.temAjusteLocal = true;
		gravarLocal(this.config);
	}

	restaurarPadraoEquipe() {
		this.config = structuredClone($state.snapshot(this.padraoEquipe));
		this.temAjusteLocal = false;
		gravarLocal(null);
	}

	restaurarFabrica() {
		this.config = structuredClone(CONFIG_VISUAL_PADRAO);
		this.temAjusteLocal = true;
		gravarLocal(this.config);
	}

	importarJson(texto: string): { ok: true } | { ok: false; erro: string } {
		try {
			const bruto: unknown = JSON.parse(texto);
			if (!bruto || typeof bruto !== 'object') {
				return { ok: false, erro: 'O JSON precisa ser um objeto de configuração visual.' };
			}
			this.config = normalizarConfigVisual(bruto);
			this.temAjusteLocal = true;
			gravarLocal(this.config);
			return { ok: true };
		} catch {
			return { ok: false, erro: 'JSON inválido. Verifique o conteúdo colado.' };
		}
	}

	exportarJson(): string {
		return JSON.stringify($state.snapshot(this.config), null, 2);
	}

	async salvarParaEquipe(): Promise<ConfigVisualHall> {
		this.salvandoEquipe = true;
		try {
			const salva = await salvarVisualHall($state.snapshot(this.config));
			const norm = normalizarConfigVisual(salva);
			this.padraoEquipe = norm;
			this.config = structuredClone(norm);
			this.temAjusteLocal = false;
			gravarLocal(null);
			this.carregadoServidor = true;
			return norm;
		} finally {
			this.salvandoEquipe = false;
		}
	}
}

export const visualHall = new EstadoVisualHall();

/**
 * Controlador visual isolado para uma edição anual do Eagles Awards.
 *
 * - Se a edição tem tema salvo no servidor (`visualServidor !== null`), ele SEMPRE prevalece
 *   sobre `visualHall.config` — alterar o Estúdio 3D global não afeta este ano.
 * - Ajustes feitos nesta edição ficam isolados em memória (`rascunhoLocal`) sem alterar o Hall global,
 *   e `salvarParaEquipe()` grava exclusivamente em `PUT /api/hall/visual?ano=YYYY`.
 */
export class EstadoVisualEdicao implements ControladorVisualHall {
	anoEdicao = $state<number | null>(null);
	readonly escopoEdicao: EscopoVisualAno;
	visualServidor = $state<ConfigVisualHall | null>(null);
	rascunhoLocal = $state<ConfigVisualHall | null>(null);
	salvandoEquipe = $state(false);

	readonly #aoAtualizarSalvo?: (ano: number, visual: ConfigVisualHall | null) => void;

	constructor(
		escopo: EscopoVisualAno = 'awards',
		aoAtualizarSalvo?: (ano: number, visual: ConfigVisualHall | null) => void
	) {
		this.escopoEdicao = escopo;
		this.#aoAtualizarSalvo = aoAtualizarSalvo;
	}

	readonly temaProprioSalvo = $derived(this.visualServidor !== null);
	readonly temAjusteLocal = $derived(this.rascunhoLocal !== null);
	readonly config = $derived(
		this.rascunhoLocal ?? resolverVisualEdicao(this.visualServidor, visualHall.config)
	);
	readonly estiloCss = $derived(estiloCssDoHall(this.config));
	readonly perfilGrafico = $derived(
		resolverPerfilGrafico(this.config.efeitos3d.qualidade, detectarCapacidadeNavegador())
	);

	sincronizarEdicao(ano: number | null, visualSalvo: ConfigVisualHall | null) {
		this.anoEdicao = ano;
		this.visualServidor = visualSalvo ? normalizarConfigVisual(visualSalvo) : null;
		this.rascunhoLocal = null;
	}

	atualizar(mutador: (atual: ConfigVisualHall) => void, marcarPersonalizado = true) {
		const proximo = structuredClone($state.snapshot(this.config));
		mutador(proximo);
		if (marcarPersonalizado) proximo.preset = 'personalizado';
		this.rascunhoLocal = normalizarConfigVisual(proximo);
	}

	aplicarPreset(id: Exclude<PresetVisualId, 'personalizado'>, preservarTempos = true) {
		this.rascunhoLocal = aplicarPresetVisual(id, $state.snapshot(this.config), preservarTempos);
	}

	restaurarPadraoEquipe() {
		this.rascunhoLocal = null;
	}

	restaurarFabrica() {
		this.rascunhoLocal = structuredClone(CONFIG_VISUAL_PADRAO);
	}

	importarJson(texto: string): { ok: true } | { ok: false; erro: string } {
		try {
			const bruto: unknown = JSON.parse(texto);
			if (!bruto || typeof bruto !== 'object') {
				return { ok: false, erro: 'O JSON precisa ser um objeto de configuração visual.' };
			}
			this.rascunhoLocal = normalizarConfigVisual(bruto);
			return { ok: true };
		} catch {
			return { ok: false, erro: 'JSON inválido. Verifique o conteúdo colado.' };
		}
	}

	exportarJson(): string {
		return JSON.stringify($state.snapshot(this.config), null, 2);
	}

	async salvarParaEquipe(): Promise<ConfigVisualHall> {
		if (this.anoEdicao === null) {
			return visualHall.salvarParaEquipe();
		}
		const anoAlvo = this.anoEdicao;
		this.salvandoEquipe = true;
		try {
			const salva = await salvarVisualHall(
				$state.snapshot(this.config),
				anoAlvo,
				this.escopoEdicao
			);
			const norm = normalizarConfigVisual(salva);
			if (this.anoEdicao === anoAlvo) {
				this.visualServidor = norm;
				this.rascunhoLocal = null;
			}
			this.#aoAtualizarSalvo?.(anoAlvo, norm);
			return norm;
		} finally {
			this.salvandoEquipe = false;
		}
	}

	async removerTemaEdicao(): Promise<void> {
		if (this.anoEdicao === null) return;
		const anoAlvo = this.anoEdicao;
		this.salvandoEquipe = true;
		try {
			await limparVisualEdicao(anoAlvo, this.escopoEdicao);
			if (this.anoEdicao === anoAlvo) {
				this.visualServidor = null;
				this.rascunhoLocal = null;
			}
			this.#aoAtualizarSalvo?.(anoAlvo, null);
		} finally {
			this.salvandoEquipe = false;
		}
	}
}

export function criarVisualEdicao(
	aoAtualizarSalvo?: (ano: number, visual: ConfigVisualHall | null) => void,
	escopo: EscopoVisualAno = 'awards'
): EstadoVisualEdicao {
	return new EstadoVisualEdicao(escopo, aoAtualizarSalvo);
}
