/**
 * Estado reativo global do Estúdio Visual do Hall da Fama e do Eagles Awards.
 *
 * Camadas de persistência:
 *   1. Padrão da equipe no servidor (`GET/PUT /api/hall/visual`) — sincroniza para todos.
 *   2. Ajuste pessoal instantâneo em `localStorage` — permite experimentar e customizar
 *      100% em tempo real no próprio dispositivo sem esperar o servidor.
 */
import {
	CONFIG_VISUAL_PADRAO,
	aplicarPresetVisual,
	detectarCapacidadeNavegador,
	estiloCssDoHall,
	normalizarConfigVisual,
	resolverPerfilGrafico,
	type ConfigVisualHall,
	type PresetVisualId
} from '$shared/hall/visual';
import { buscarVisualHall, salvarVisualHall } from './api';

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

class EstadoVisualHall {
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
