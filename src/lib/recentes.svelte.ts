/**
 * "Visitados recentemente": as últimas fichas e detalhes abertos (um evento,
 * uma pessoa, um subgrupo), para voltar a eles em um toque pela busca rápida
 * e pelo menu do celular.
 *
 * Só o que NÃO está no menu entra (o menu já leva às telas principais). Fica
 * no próprio aparelho e é apagado ao sair da conta, como o cache local:
 * em aparelho compartilhado, o próximo a entrar não vê nomes de ninguém.
 */

import { itemDaRota, type ItemNav, type NomeIcone, type TomModulo } from './navegacao';

export type Recente = {
	href: string;
	titulo: string;
	icone: NomeIcone;
	tom: TomModulo;
	modulo: string;
};

const CHAVE = 'eagles:recentes';
const MAXIMO = 5;
/** Telas que não valem como "recente": atalhos, listas e a própria conta. */
const IGNORADAS = ['/menu', '/notificacoes', '/conta'];
const HREF_SEGURO = /^\/(?!\/)[^\s]*$/;
const TONS_VALIDOS = new Set<string>([
	'inicio',
	'eventos',
	'grupos',
	'escalas',
	'tarefas',
	'comunicacao',
	'draft',
	'pessoas',
	'frequencia',
	'financeiro',
	'assistente',
	'lideranca',
	'neutro'
]);
const ICONES_VALIDOS = new Set<string>([
	'inicio',
	'eventos',
	'grupos',
	'escalas',
	'tarefas',
	'frequencia',
	'draft',
	'comunicacao',
	'sino',
	'pessoas',
	'financeiro',
	'assistente',
	'lideranca',
	'admin',
	'perfil',
	'sessoes',
	'chave',
	'mais',
	'sair'
]);
const TITULOS_PLACEHOLDER = new Set(['Eagles', 'Pessoa', 'Evento', 'Subgrupo', 'Cadastro']);

function ler(): Recente[] {
	if (typeof localStorage === 'undefined') return [];
	try {
		const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? '[]');
		return Array.isArray(bruto)
			? bruto
					.filter(
						(r) =>
							r &&
							typeof r.href === 'string' &&
							HREF_SEGURO.test(r.href) &&
							typeof r.titulo === 'string' &&
							typeof r.modulo === 'string' &&
							typeof r.icone === 'string' &&
							ICONES_VALIDOS.has(r.icone) &&
							typeof r.tom === 'string' &&
							TONS_VALIDOS.has(r.tom)
					)
					.slice(0, MAXIMO)
			: [];
	} catch {
		return [];
	}
}

class Recentes {
	itens = $state<Recente[]>(ler());

	/** Registra a tela atual, se for um detalhe com título próprio. */
	registrar(href: string, tituloDocumento: string, menu: readonly ItemNav[]): boolean {
		if (!HREF_SEGURO.test(href)) return false;
		if (menu.some((i) => i.href === href)) return false;
		if (IGNORADAS.some((r) => href === r || href.startsWith(`${r}/`))) return false;
		if (/\/(novo|editar)$/.test(href)) return false;

		const titulo = tituloDocumento.replace(/\s*·\s*Eagles\s*$/, '').trim();
		if (!titulo || TITULOS_PLACEHOLDER.has(titulo)) return false;

		const modulo = itemDaRota(menu, href);
		if (!modulo) return false;

		const novo: Recente = {
			href,
			titulo: titulo.slice(0, 80),
			icone: modulo.icone,
			tom: modulo.tom,
			modulo: modulo.rotulo
		};
		this.itens = [novo, ...this.itens.filter((r) => r.href !== href)].slice(0, MAXIMO);
		this.salvar();
		return true;
	}

	/** Tira uma tela que deixou de existir (ex.: pessoa removida). */
	esquecer(href: string) {
		this.itens = this.itens.filter((r) => r.href !== href);
		this.salvar();
	}

	limpar() {
		this.itens = [];
		if (typeof localStorage !== 'undefined') localStorage.removeItem(CHAVE);
	}

	private salvar() {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(CHAVE, JSON.stringify(this.itens));
		} catch {
			// Armazenamento cheio ou bloqueado: a lista vive só nesta aba.
		}
	}
}

export const recentes = new Recentes();
