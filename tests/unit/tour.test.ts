import { describe, expect, it } from 'vitest';
import { itensNavegacao } from '../../src/lib/navegacao';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import {
	calcularPosicaoCartao,
	detectarPlataforma,
	montarRoteiroTour
} from '../../src/lib/tour/roteiro';

const permissoesDe = (papel: string) => ROLE_SEEDS.find((r) => r.key === papel)!.permissions;

describe('tour guiado — roteiro, RBAC e plataforma', () => {
	it('detecta corretamente celular (< 960 px) e desktop (≥ 960 px)', () => {
		expect(detectarPlataforma(390)).toBe('mobile');
		expect(detectarPlataforma(959)).toBe('mobile');
		expect(detectarPlataforma(960)).toBe('desktop');
		expect(detectarPlataforma(1280)).toBe('desktop');
	});

	it('nunca expõe rotas fora das permissões reais de cada papel (mobile e desktop)', () => {
		for (const role of ROLE_SEEDS) {
			const permitidas = new Set([
				...itensNavegacao(role.permissions).map((i) => i.href),
				'/notificacoes'
			]);
			for (const plataforma of ['mobile', 'desktop'] as const) {
				const passos = montarRoteiroTour(role.permissions, plataforma);
				expect(passos.length, `${role.key}/${plataforma}`).toBeGreaterThan(3);

				const idsUnicos = new Set(passos.map((p) => p.id));
				expect(idsUnicos.size, `IDs duplicados em ${role.key}/${plataforma}`).toBe(passos.length);

				for (const passo of passos) {
					const pathname = passo.rota.split('?')[0]!;
					expect(
						permitidas.has(pathname),
						`Papel "${role.key}" (${plataforma}) recebeu rota não liberada: ${passo.rota}`
					).toBe(true);
				}
			}
		}
	});

	it('visitante vê apenas início, navegação, eventos, avisos (preferências), notificações e perfil', () => {
		const passos = montarRoteiroTour(permissoesDe('visitante'), 'desktop');
		const rotas = passos.map((p) => p.rota);

		expect(rotas).toContain('/inicio');
		expect(rotas).toContain('/eventos');
		expect(rotas).toContain('/comunicacao');
		expect(rotas).toContain('/notificacoes');
		expect(rotas).toContain('/perfil');

		expect(rotas).not.toContain('/grupos');
		expect(rotas).not.toContain('/responsabilidades');
		expect(rotas).not.toContain('/draft');
		expect(rotas).not.toContain('/hall-da-fama');
		expect(rotas).not.toContain('/pessoas');
		expect(rotas).not.toContain('/frequencia');
		expect(rotas).not.toContain('/financeiro');
		expect(rotas).not.toContain('/lideranca');
		expect(rotas).not.toContain('/admin');

		// Sem permissão de criar aviso, a segunda aba de comunicação é Preferências (não Modelos).
		const abaExtra = passos.find((p) => p.id === 'comunicacao-aba-extra');
		expect(abaExtra?.clicarAba).toEqual({ tipo: 'aba', valor: 'preferencias' });
	});

	it('membro percorre os módulos do dia a dia com abas, sem gestão nem administração', () => {
		const passos = montarRoteiroTour(permissoesDe('membro'), 'mobile');
		const ids = passos.map((p) => p.id);

		expect(ids).toEqual(
			expect.arrayContaining([
				'inicio-painel',
				'nav-mobile-barra',
				'nav-mobile-gaveta',
				'eventos-lista',
				'eventos-calendario',
				'grupos',
				'escalas-minhas',
				'escalas-encontro',
				'tarefas',
				'draft-times',
				'draft-elenco',
				'draft-montar',
				'aniversariantes',
				'hall-trofeus',
				'hall-awards',
				'hall-lideres',
				'financeiro',
				'notificacoes',
				'perfil-fim'
			])
		);

		expect(ids).not.toContain('pessoas');
		expect(ids).not.toContain('frequencia');
		expect(ids).not.toContain('emblemas');
		expect(ids).not.toContain('lideranca');
		expect(ids).not.toContain('admin-central');

		const fin = passos.find((p) => p.id === 'financeiro');
		expect(fin?.titulo).toBe('Suas contribuições');
	});

	it('conselheiro ganha Pessoas, Frequência e gestão; líder/master ganham Liderança e Administração', () => {
		const conselheiroIds = montarRoteiroTour(permissoesDe('conselheiro'), 'desktop').map(
			(p) => p.id
		);
		expect(conselheiroIds).toEqual(
			expect.arrayContaining(['pessoas', 'frequencia', 'emblemas', 'financeiro'])
		);
		expect(conselheiroIds).not.toContain('lideranca');
		expect(conselheiroIds).not.toContain('admin-central');

		const liderPassos = montarRoteiroTour(permissoesDe('lider'), 'desktop');
		const liderIds = liderPassos.map((p) => p.id);
		expect(liderIds).toEqual(
			expect.arrayContaining(['pessoas', 'frequencia', 'lideranca', 'admin-central', 'admin-rbac'])
		);

		const abaExtraLider = liderPassos.find((p) => p.id === 'comunicacao-aba-extra');
		expect(abaExtraLider?.clicarAba).toEqual({ tipo: 'aba', valor: 'modelos' });
	});

	it('adapta passos de navegação entre desktop (menu lateral + busca) e mobile (barra + gaveta)', () => {
		const perms = permissoesDe('membro');
		const desktop = montarRoteiroTour(perms, 'desktop');
		const mobile = montarRoteiroTour(perms, 'mobile');

		expect(desktop.some((p) => p.id === 'nav-desktop-menu')).toBe(true);
		expect(desktop.some((p) => p.id === 'nav-desktop-busca')).toBe(true);
		expect(desktop.some((p) => p.menuMovelAberto === true)).toBe(false);

		expect(mobile.some((p) => p.id === 'nav-mobile-barra')).toBe(true);
		const gaveta = mobile.find((p) => p.id === 'nav-mobile-gaveta');
		expect(gaveta?.menuMovelAberto).toBe(true);
		expect(gaveta?.ladoMovel).toBe('cima');
		expect(mobile.some((p) => p.id === 'nav-desktop-menu')).toBe(false);
	});
});

describe('tour curto, de quem está chegando', () => {
	it('são as mesmas cinco paradas para todos os papéis', () => {
		for (const role of ROLE_SEEDS) {
			for (const plataforma of ['mobile', 'desktop'] as const) {
				const ids = montarRoteiroTour(role.permissions, plataforma, { curto: true }).map(
					(p) => p.id
				);
				expect(ids, `${role.key}/${plataforma}`).toEqual([
					'inicio-painel',
					plataforma === 'desktop' ? 'nav-desktop-menu' : 'nav-mobile-gaveta',
					'eventos-lista',
					'notificacoes',
					'perfil-fim'
				]);
			}
		}
	});

	it('termina dizendo onde está o completo', () => {
		const ultimo = (plataforma: 'mobile' | 'desktop') =>
			montarRoteiroTour(permissoesDe('membro'), plataforma, { curto: true }).at(-1)?.dica;
		expect(ultimo('mobile')).toBe(
			'O tour completo, com todos os módulos, fica em Menu → Tour guiado.'
		);
		expect(ultimo('desktop')).toBe(
			'O tour completo, com todos os módulos, fica no rodapé do menu lateral.'
		);
	});
});

describe('tour guiado — posicionamento responsivo do cartão', () => {
	it('no celular, posiciona em cima quando alvo está embaixo (ou preferência cima) e respeita margens', () => {
		const posBarra = calcularPosicaoCartao({
			alvo: { left: 8, top: 770, width: 374, height: 66 },
			vw: 390,
			vh: 844,
			cartaoW: 366,
			cartaoH: 240,
			plataforma: 'mobile'
		});
		expect(posBarra.lado).toBe('cima');
		expect(posBarra.top).toBeLessThan(40);
		expect(posBarra.left).toBeGreaterThanOrEqual(12);
		expect(posBarra.left + 366).toBeLessThanOrEqual(390);

		const posTopo = calcularPosicaoCartao({
			alvo: { left: 16, top: 72, width: 358, height: 120 },
			vw: 390,
			vh: 844,
			cartaoW: 366,
			cartaoH: 240,
			plataforma: 'mobile'
		});
		expect(posTopo.lado).toBe('baixo');
		expect(posTopo.top).toBeGreaterThan(500);
		expect(posTopo.top + 240).toBeLessThanOrEqual(844);
	});

	it('no desktop, respeita preferência à direita do menu lateral e nunca sai da viewport', () => {
		const posSidebar = calcularPosicaoCartao({
			alvo: { left: 4, top: 120, width: 248, height: 500 },
			vw: 1280,
			vh: 800,
			cartaoW: 384,
			cartaoH: 250,
			plataforma: 'desktop',
			preferencia: 'direita'
		});
		expect(posSidebar.lado).toBe('direita');
		expect(posSidebar.left).toBeGreaterThanOrEqual(260);
		expect(posSidebar.left + 384).toBeLessThanOrEqual(1280 - 14);
		expect(posSidebar.top).toBeGreaterThanOrEqual(14);
		expect(posSidebar.top + 250).toBeLessThanOrEqual(800 - 14);
	});

	it('no desktop, faz fallback seguro quando alvo ocupa a tela inteira', () => {
		const posFallback = calcularPosicaoCartao({
			alvo: { left: 10, top: 10, width: 1260, height: 780 },
			vw: 1280,
			vh: 800,
			cartaoW: 384,
			cartaoH: 250,
			plataforma: 'desktop',
			preferencia: 'baixo'
		});
		expect(posFallback.lado).toBe('centro');
		expect(posFallback.left).toBeGreaterThanOrEqual(14);
		expect(posFallback.left + 384).toBeLessThanOrEqual(1280 - 14);
		expect(posFallback.top).toBeGreaterThanOrEqual(14);
		expect(posFallback.top + 250).toBeLessThanOrEqual(800 - 14);
	});
});
