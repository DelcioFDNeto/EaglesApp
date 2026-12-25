import { describe, expect, it } from 'vitest';
import {
	contagemPendente,
	estaAtivo,
	itemDaRota,
	itensBarraInferior,
	itensNavegacao,
	telaCheia,
	usaMoldura
} from '../../src/lib/navegacao';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';

const permissoesDe = (papel: string) => ROLE_SEEDS.find((r) => r.key === papel)!.permissions;
const hrefs = (papel: string) => itensNavegacao(permissoesDe(papel)).map((i) => i.href);

describe('navegação', () => {
	it('visitante vê só o essencial: início, eventos, avisos e a própria conta', () => {
		expect(hrefs('visitante')).toEqual([
			'/inicio',
			'/eventos',
			'/comunicacao',
			'/perfil',
			'/conta/sessoes',
			'/conta/senha'
		]);
	});

	it('membro ganha Subgrupos, escalas e Draft, mas nada de cuidar de outros nem administrar', () => {
		const itens = itensNavegacao(permissoesDe('membro'));
		const h = itens.map((i) => i.href);
		expect(h).toEqual(
			expect.arrayContaining(['/grupos', '/responsabilidades', '/draft', '/financeiro'])
		);
		expect(itens.find((i) => i.href === '/grupos')).toMatchObject({
			rotulo: 'Subgrupos',
			rotuloCurto: 'Subgrupos'
		});
		expect(itens.find((i) => i.href === '/draft')).toMatchObject({
			rotulo: 'Draft',
			rotuloCurto: 'Draft'
		});
		expect(h).not.toContain('/pessoas');
		expect(h).not.toContain('/admin');
		expect(h).not.toContain('/lideranca');
	});

	it('conselheiro cuida de pessoas; só líder vê liderança e administração', () => {
		expect(hrefs('conselheiro')).toContain('/pessoas');
		expect(hrefs('conselheiro')).toContain('/frequencia');
		expect(hrefs('membro')).not.toContain('/frequencia');
		expect(hrefs('conselheiro')).not.toContain('/lideranca');
		expect(hrefs('lider')).toEqual(expect.arrayContaining(['/lideranca', '/admin', '/pessoas']));
	});

	it('só a liderança cuida dos emblemas; os da própria pessoa ficam no perfil', () => {
		expect(itensNavegacao(permissoesDe('conselheiro')).find((i) => i.href === '/emblemas')).toEqual(
			expect.objectContaining({ rotulo: 'Emblemas', secao: 'cuidar', tom: 'emblemas' })
		);
		expect(hrefs('lider')).toContain('/emblemas');
		expect(hrefs('membro')).not.toContain('/emblemas');
		expect(hrefs('visitante')).not.toContain('/emblemas');
	});

	it('a barra do celular leva no máximo 4 atalhos do dia a dia', () => {
		const lider = itensBarraInferior(itensNavegacao(permissoesDe('lider')));
		expect(lider.map((i) => i.href)).toEqual([
			'/inicio',
			'/eventos',
			'/grupos',
			'/responsabilidades'
		]);
		const visitante = itensBarraInferior(itensNavegacao(permissoesDe('visitante')));
		expect(visitante.map((i) => i.href)).toEqual(['/inicio', '/eventos', '/comunicacao']);
	});

	it('item ativo: início só na própria rota; os outros também nas subpáginas', () => {
		expect(estaAtivo('/inicio', '/inicio')).toBe(true);
		expect(estaAtivo('/eventos/123/editar', '/eventos')).toBe(true);
		expect(estaAtivo('/eventosx', '/eventos')).toBe(false);
		expect(estaAtivo('/eventos', '/inicio')).toBe(false);
	});

	it('entrada, convite e senha ficam sem menu; o resto usa a moldura', () => {
		for (const r of [
			'/',
			'/entrar',
			'/convite/abc',
			'/esqueci-senha',
			'/resetar-senha',
			'/cadastro/abc'
		]) {
			expect(usaMoldura(r)).toBe(false);
		}
		for (const r of [
			'/pessoas/cadastros',
			'/inicio',
			'/eventos/1',
			'/conta/sessoes',
			'/conta/senha',
			'/menu'
		]) {
			expect(usaMoldura(r)).toBe(true);
		}
	});

	it('todo item tem tom e descrição; administração aparece para quem só dá suporte a contas', () => {
		for (const item of itensNavegacao(permissoesDe('lider'))) {
			expect(item.tom, item.href).toBeTruthy();
			expect(item.descricao.length, item.href).toBeGreaterThan(5);
		}
		expect(itensNavegacao(['account.manage']).map((i) => i.href)).toContain('/admin');
	});

	it('não há hrefs duplicados na navegação (evita colisão de chave em listas)', () => {
		for (const papel of ['visitante', 'membro', 'conselheiro', 'lider']) {
			const hs = hrefs(papel);
			const duplicados = hs.filter((h, i) => hs.indexOf(h) !== i);
			expect(duplicados).toEqual([]);
		}
	});

	it('pendências viram contagem só nos módulos que as têm, e nunca negativa', () => {
		const p = { escalasPropostas: 3, despesasPendentes: 0, sugestoesIaPendentes: -2 };
		expect(contagemPendente('/responsabilidades', p)).toBe(3);
		expect(contagemPendente('/financeiro', p)).toBe(0);
		expect(contagemPendente('/assistente', p)).toBe(0);
		expect(contagemPendente('/eventos', p)).toBe(0);
		expect(contagemPendente('/financeiro', null)).toBe(0);
	});

	it('Responsabilidades soma as propostas e as funções que ficaram sem ninguém', () => {
		const contar = (p: Parameters<typeof contagemPendente>[1]) =>
			contagemPendente('/responsabilidades', p);
		expect(contar({ escalasPropostas: 3, escalasParaTrocar: { total: 2, eventoId: 'e1' } })).toBe(
			5
		);
		expect(contar({ escalasParaTrocar: { total: 1, eventoId: 'e1' } })).toBe(1);
		expect(contar({})).toBe(0);
	});

	it('Administração mostra quantas pessoas pediram senha nova', () => {
		expect(contagemPendente('/admin', { pedidosDeSenha: 2 })).toBe(2);
		expect(contagemPendente('/admin', {})).toBe(0);
	});

	it('acha o módulo de uma subpágina (para o tom e a direção da transição)', () => {
		const itens = itensNavegacao(permissoesDe('lider'));
		expect(itemDaRota(itens, '/eventos/123/editar')?.href).toBe('/eventos');
		expect(itemDaRota(itens, '/conta/senha')?.href).toBe('/conta/senha');
		expect(itemDaRota(itens, '/notificacoes')).toBeUndefined();
	});

	it('Hall da Fama no dia a dia, logo depois de Aniversariantes, para quem tem hall.view', () => {
		const hrefs = itensNavegacao(['person.view', 'hall.view'])
			.filter((i) => i.secao === 'dia_a_dia')
			.map((i) => i.href);
		expect(hrefs.indexOf('/hall-da-fama')).toBe(hrefs.indexOf('/aniversariantes') + 1);
		expect(itensNavegacao(['person.view']).some((i) => i.href === '/hall-da-fama')).toBe(false);
	});

	it('a cerimônia abre sem a moldura do app', () => {
		expect(usaMoldura('/hall-da-fama/cerimonia/2026')).toBe(false);
		expect(telaCheia('/hall-da-fama/cerimonia/2026')).toBe(true);
		expect(usaMoldura('/hall-da-fama')).toBe(true);
		expect(telaCheia('/hall-da-fama')).toBe(false);
	});
});
