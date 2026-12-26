/**
 * O roteiro do tour guiado (TG-01 a TG-07): cada papel vê os módulos e os
 * botões que as permissões dele abrem, com o nome que está escrito na tela.
 * Aqui o roteiro é conferido contra as permissões, o menu e o código das
 * telas; o E2E 12 percorre o app de verdade e confere cada botão.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { itensNavegacao } from '../../src/lib/navegacao';
import { PERMISSIONS } from '../../src/lib/server/policy/permissions';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import { NOME_DO_ASSISTENTE } from '../../src/lib/shared/assistente';
import {
	detectarPlataforma,
	montarModulos,
	montarPassos,
	montarPassosDoCurto,
	NIVEL_DA_PERMISSAO,
	papelDasPermissoes,
	permissoesDoRoteiro,
	tempoDeLeitura
} from '../../src/lib/tour/roteiro';
import type { BotaoTour, ModuloTour, PassoTour, PlataformaTour } from '../../src/lib/tour/roteiro';

const permissoesDe = (papel: string) => ROLE_SEEDS.find((r) => r.key === papel)!.permissions;
const PLATAFORMAS: PlataformaTour[] = ['mobile', 'desktop'];
const PAPEIS = ['visitante', 'membro', 'conselheiro', 'lider', 'master'] as const;

const modulosDe = (papel: string, plataforma: PlataformaTour = 'desktop') =>
	montarModulos(permissoesDe(papel), plataforma);
const botoesDe = (modulos: ModuloTour[]): BotaoTour[] =>
	modulos.flatMap((m) => m.telas.flatMap((t) => t.botoes));
const idsDosBotoes = (papel: string, plataforma: PlataformaTour = 'desktop') =>
	botoesDe(modulosDe(papel, plataforma)).map((b) => b.id);

describe('tour guiado: plataforma', () => {
	it('é celular abaixo de 960 px e computador daí em diante', () => {
		expect(detectarPlataforma(390)).toBe('mobile');
		expect(detectarPlataforma(959)).toBe('mobile');
		expect(detectarPlataforma(960)).toBe('desktop');
		expect(detectarPlataforma(1280)).toBe('desktop');
	});
});

describe('tour guiado: cada papel vê o que as permissões dele abrem', () => {
	it('passa por todas as telas do menu da pessoa, e por nenhuma outra', () => {
		for (const papel of PAPEIS) {
			const doMenu = itensNavegacao(permissoesDe(papel)).map((i) => i.href);
			for (const plataforma of PLATAFORMAS) {
				const modulos = modulosDe(papel, plataforma);
				const rotas = new Set(
					modulos.flatMap((m) => [m.href, ...m.telas.map((t) => t.rota)]).map(String)
				);
				for (const href of doMenu) {
					expect(rotas.has(href), `${papel}/${plataforma}: faltou ${href}`).toBe(true);
				}

				const permitidas = [...doMenu, '/notificacoes', '/menu'];
				for (const modulo of modulos) {
					for (const tela of modulo.telas) {
						if (typeof tela.rota !== 'string') continue;
						const rota = tela.rota;
						expect(
							permitidas.some((p) => rota === p || rota.startsWith(`${p}/`)),
							`${papel}/${plataforma}: ${tela.id} abre ${rota}, fora do menu`
						).toBe(true);
					}
				}
			}
		}
	});

	it('o visitante fica com a agenda, os avisos e a conta dele', () => {
		expect(modulosDe('visitante').map((m) => m.id)).toEqual([
			'inicio',
			'menu',
			'eventos',
			'avisos',
			'notificacoes',
			'conta'
		]);
		const ids = idsDosBotoes('visitante');
		expect(ids).toEqual(expect.arrayContaining(['inicio.resposta', 'encontro.participar']));
		for (const proibido of [
			'inicio.novo-encontro',
			'inicio.posso',
			'eventos.novo',
			'encontro.editar',
			'avisos.novo'
		]) {
			expect(ids).not.toContain(proibido);
		}
	});

	it('o membro ganha o dia a dia da equipe, sem gestão', () => {
		const modulos = modulosDe('membro').map((m) => m.id);
		expect(modulos).toEqual(
			expect.arrayContaining([
				'grupos',
				'escalas',
				'tarefas',
				'draft',
				'aniversariantes',
				'hall',
				'financeiro',
				'assistente'
			])
		);
		for (const proibido of ['pessoas', 'frequencia', 'emblemas', 'lideranca', 'admin']) {
			expect(modulos).not.toContain(proibido);
		}
		const ids = idsDosBotoes('membro');
		expect(ids).toEqual(
			expect.arrayContaining(['escalas.posso', 'financeiro.reembolso', 'contribuicoes.mes'])
		);
		for (const proibido of [
			'eventos.novo',
			'escalas.sugestao',
			'encontro.chamada',
			'grupo.mover',
			'premiacoes.criar'
		]) {
			expect(ids).not.toContain(proibido);
		}
	});

	it('o conselheiro cuida de pessoas, encontros e escalas; o que é só dos líderes fica fora', () => {
		const modulos = modulosDe('conselheiro').map((m) => m.id);
		expect(modulos).toEqual(expect.arrayContaining(['pessoas', 'frequencia', 'emblemas']));
		expect(modulos).not.toContain('lideranca');
		expect(modulos).not.toContain('admin');

		const ids = idsDosBotoes('conselheiro');
		expect(ids).toEqual(
			expect.arrayContaining([
				'eventos.novo',
				'encontro.veio',
				'escalas.sugestao',
				'grupo.mover',
				'ficha.caminhada',
				'ficha.autorizacoes',
				'premiacoes.criar',
				'edicao.publicar',
				'audios.trilha',
				'emblema.entregar'
			])
		);
		for (const proibido of [
			'grupos.criar',
			'grupo.arquivar',
			'ficha.cargo',
			'ajustes.saldo',
			'campos.mexer'
		]) {
			expect(ids).not.toContain(proibido);
		}

		// Move quem está chegando, mas tornar alguém membro é dos líderes.
		const caminhada = (papel: string) =>
			botoesDe(modulosDe(papel)).find((b) => b.id === 'ficha.caminhada')!;
		expect(caminhada('conselheiro').faz).toMatch(/Tornar alguém membro é com os líderes/);
		expect(caminhada('lider').faz).toMatch(/libera o acesso de membro/);
	});

	it('os líderes ganham a liderança e a administração', () => {
		expect(modulosDe('lider').map((m) => m.id)).toEqual(
			expect.arrayContaining(['lideranca', 'admin'])
		);
		expect(idsDosBotoes('lider')).toEqual(
			expect.arrayContaining([
				'grupos.criar',
				'grupo.arquivar',
				'ficha.cargo',
				'ficha.remover',
				'ajustes.saldo',
				'contas.link-senha',
				'campos.mexer'
			])
		);
	});

	it('um papel feito sob medida vê exatamente o que ele abre', () => {
		const membroQueMarca = [...permissoesDe('membro'), 'event.manage'];
		const ids = botoesDe(montarModulos(membroQueMarca, 'desktop')).map((b) => b.id);
		expect(ids).toContain('eventos.novo');
		expect(ids).toContain('encontro.editar');
		expect(ids).not.toContain('escalas.sugestao');
		expect(montarModulos(membroQueMarca, 'desktop').map((m) => m.id)).not.toContain('pessoas');
	});

	it('o nome do papel sai das permissões', () => {
		expect(papelDasPermissoes(permissoesDe('visitante'))).toBe('visitante');
		expect(papelDasPermissoes(permissoesDe('membro'))).toBe('membro');
		expect(papelDasPermissoes(permissoesDe('conselheiro'))).toBe('conselheiro');
		expect(papelDasPermissoes(permissoesDe('lider'))).toBe('lider');
		expect(papelDasPermissoes(permissoesDe('master'))).toBe('lider');
	});

	it('diz de quem é o botão quando nem todo mundo o tem', () => {
		const lider = botoesDe(modulosDe('lider'));
		const de = (id: string) => lider.find((b) => b.id === id)?.soPara;
		expect(de('eventos.novo')).toBe('conselheiro');
		expect(de('grupos.criar')).toBe('lider');
		expect(de('inicio.hall')).toBeUndefined();
	});

	it('mostra o que é da liderança só a quem não faz aquilo', () => {
		const modulo = (papel: string, id: string) => modulosDe(papel).find((m) => m.id === id)!;
		expect(modulo('membro', 'eventos').comOutros).toMatch(/conselheiros e líderes/);
		expect(modulo('conselheiro', 'eventos').comOutros).toBeUndefined();
		expect(modulo('conselheiro', 'grupos').comOutros).toMatch(/líderes/);
		expect(modulo('lider', 'grupos').comOutros).toBeUndefined();
	});

	it('usa só permissões que existem, no nível em que cada papel as recebe', () => {
		const existentes = new Set(Object.keys(PERMISSIONS));
		for (const chave of permissoesDoRoteiro()) {
			expect(existentes.has(chave), `permissão desconhecida: ${chave}`).toBe(true);
		}
		const ordem = ['visitante', 'membro', 'conselheiro', 'lider'] as const;
		for (const [chave, nivel] of Object.entries(NIVEL_DA_PERMISSAO)) {
			const primeiro = ordem.find((p) => (permissoesDe(p) as readonly string[]).includes(chave));
			expect(nivel, chave).toBe(primeiro);
		}
		for (const chave of permissoesDoRoteiro()) {
			const doVisitante = (permissoesDe('visitante') as readonly string[]).includes(chave);
			if (!doVisitante) expect(NIVEL_DA_PERMISSAO[chave], chave).toBeDefined();
		}
	});
});

describe('tour guiado: o que está escrito', () => {
	const todos = PAPEIS.flatMap((papel) =>
		PLATAFORMAS.flatMap((plataforma) =>
			modulosDe(papel, plataforma).map((modulo) => ({ papel, plataforma, modulo }))
		)
	);

	it('todo módulo diz para que serve e o que dá para fazer', () => {
		for (const { papel, modulo } of todos) {
			expect(modulo.serve.length, `${papel}/${modulo.id}`).toBeGreaterThan(20);
			expect(modulo.serve.length, `${papel}/${modulo.id}`).toBeLessThanOrEqual(190);
			expect(modulo.pode.length, `${papel}/${modulo.id}`).toBeGreaterThan(0);
			expect(modulo.pode.length, `${papel}/${modulo.id}`).toBeLessThanOrEqual(6);
			expect(modulo.telas.length, `${papel}/${modulo.id}`).toBeGreaterThan(0);
			expect(modulo.icone, `${papel}/${modulo.id}`).toBeTruthy();
		}
	});

	it('cada botão diz o que faz em até 170 letras, e cada frase termina', () => {
		for (const { papel, modulo } of todos) {
			for (const tela of modulo.telas) {
				expect(tela.resumo.length, `${papel}/${tela.id}`).toBeLessThanOrEqual(190);
				expect(tela.resumo, `${papel}/${tela.id}`).toMatch(/[.?!]$/);
				for (const b of tela.botoes) {
					expect(b.nome.length, `${papel}/${b.id}`).toBeGreaterThan(1);
					expect(b.faz.length, `${papel}/${b.id}: ${b.faz}`).toBeLessThanOrEqual(170);
					expect(b.faz.length, `${papel}/${b.id}`).toBeGreaterThan(20);
					expect(b.faz, `${papel}/${b.id}`).toMatch(/[.?!]$/);
				}
			}
		}
	});

	it('o que nem sempre está na tela diz quando aparece', () => {
		for (const { papel, modulo } of todos) {
			for (const tela of modulo.telas) {
				for (const quando of [tela.quando, ...tela.botoes.map((b) => b.quando)]) {
					if (quando === undefined) continue;
					expect(quando, `${papel}/${tela.id}`).toMatch(/^(Aparece|Abre) .+\.$/);
					expect(quando.length, `${papel}/${tela.id}: ${quando}`).toBeLessThanOrEqual(120);
				}
			}
		}
	});

	it('não usa travessão de enfeite nem repete um identificador', () => {
		for (const papel of PAPEIS) {
			for (const plataforma of PLATAFORMAS) {
				const passos = montarPassos(modulosDe(papel, plataforma));
				const ids = passos.map((p) => p.id);
				expect(new Set(ids).size, `${papel}/${plataforma}`).toBe(ids.length);
				expect(JSON.stringify(modulosDe(papel, plataforma))).not.toMatch(/—|–/);
			}
		}
	});

	it('o nome de cada botão está escrito em alguma tela do app (TG-02)', () => {
		const raiz = join(process.cwd(), 'src');
		const arquivos = (pasta: string): string[] =>
			readdirSync(pasta).flatMap((nome) => {
				const caminho = join(pasta, nome);
				if (statSync(caminho).isDirectory()) return arquivos(caminho);
				return /\.(svelte|ts)$/.test(nome) ? [caminho] : [];
			});
		const codigo = arquivos(raiz)
			.filter((f) => !f.includes(`${sep}tour${sep}`))
			.map((f) => readFileSync(f, 'utf8'))
			.join('\n')
			// O nome do assistente mora em um lugar só; nas telas ele aparece assim.
			.replaceAll('${NOME_DO_ASSISTENTE}', NOME_DO_ASSISTENTE)
			.replace(/\s+/g, ' ');

		const vistos = new Set<string>();
		for (const { modulo } of todos) {
			for (const tela of modulo.telas) {
				for (const b of tela.botoes) {
					if (b.parte) continue;
					for (const rotulo of b.rotulos) vistos.add(rotulo);
				}
			}
		}
		expect(vistos.size).toBeGreaterThan(100);
		const sumidos = [...vistos].filter((r) => !codigo.includes(r));
		expect(sumidos).toEqual([]);
	});
});

describe('tour guiado: os passos', () => {
	it('cada módulo abre dizendo para que serve e conta os próprios passos', () => {
		const modulos = modulosDe('conselheiro');
		const passos = montarPassos(modulos);
		for (const [i, modulo] of modulos.entries()) {
			const doModulo = passos.filter((p) => p.indiceModulo === i && p.tipo !== 'fim');
			expect(doModulo[0]).toMatchObject({ tipo: 'modulo', id: modulo.id, posicao: 1 });
			expect(doModulo.map((p) => p.posicao)).toEqual(doModulo.map((_, n) => n + 1));
			expect(doModulo.every((p) => p.totalDoModulo === doModulo.length)).toBe(true);
			expect(doModulo.filter((p) => p.tipo === 'botao').length).toBe(botoesDe([modulo]).length);
		}
	});

	it('a tela só se apresenta quando o módulo tem mais de uma', () => {
		const passos = montarPassos(modulosDe('membro'));
		const tarefas = passos.filter((p) => p.modulo.id === 'tarefas');
		expect(tarefas.some((p) => p.tipo === 'tela')).toBe(false);
		const draft = passos.filter((p) => p.modulo.id === 'draft' && p.tipo === 'tela');
		expect(draft.map((p) => p.tela.aba?.valor)).toEqual(['times', 'elenco', 'montar']);
	});

	it('o que não está na tela agora vai junto para o fim dela, num passo só', () => {
		const modulos = modulosDe('membro');
		const todos = montarPassos(modulos);
		const doPainel = (passos: PassoTour[]) =>
			passos.filter((p) => p.tela.id === 'financeiro.painel' && p.tipo !== 'modulo');
		expect(doPainel(todos).map((p) => p.id)).toEqual([
			'financeiro.painel',
			'financeiro.contribuicao',
			'financeiro.mes',
			'financeiro.reembolso'
		]);

		const semDois = montarPassos(
			modulos,
			new Map([['financeiro.painel', new Set(['financeiro.contribuicao', 'financeiro.reembolso'])]])
		);
		expect(doPainel(semDois).map((p) => p.id)).toEqual([
			'financeiro.painel',
			'financeiro.mes',
			'financeiro.painel+'
		]);
		const mais = doPainel(semDois).at(-1)!;
		expect(mais).toMatchObject({ tipo: 'mais', titulo: 'Também aparece aqui' });
		expect(mais.ausentes?.map((b) => b.id)).toEqual([
			'financeiro.contribuicao',
			'financeiro.reembolso'
		]);
		// O resto do tour fica como estava, e o módulo reconta os passos.
		expect(semDois.length).toBe(todos.length - 1);
		const doModulo = semDois.filter((p) => p.modulo.id === 'financeiro');
		expect(doModulo.map((p) => p.posicao)).toEqual(doModulo.map((_, n) => n + 1));
		expect(doModulo.every((p) => p.totalDoModulo === doModulo.length)).toBe(true);
	});

	it('termina num fechamento, que é onde se conclui', () => {
		const passos = montarPassos(modulosDe('visitante'));
		expect(passos.at(-1)?.tipo).toBe('fim');
		expect(passos.filter((p) => p.tipo === 'fim')).toHaveLength(1);
	});

	it('o menu do celular se abre na gaveta; o do computador fica sempre à vista', () => {
		const menu = (p: PlataformaTour) => modulosDe('membro', p).find((m) => m.id === 'menu')!;
		expect(menu('mobile').telas.some((t) => t.gaveta)).toBe(true);
		expect(menu('desktop').telas.some((t) => t.gaveta)).toBe(false);
		expect(botoesDe([menu('desktop')]).map((b) => b.id)).toContain('menu.busca');
		expect(botoesDe([menu('mobile')]).map((b) => b.id)).not.toContain('menu.busca');
	});

	it('no automático, texto maior fica mais tempo na tela', () => {
		expect(tempoDeLeitura('curto')).toBeGreaterThanOrEqual(3000);
		expect(tempoDeLeitura('a'.repeat(170))).toBeGreaterThan(tempoDeLeitura('a'.repeat(60)));
		expect(tempoDeLeitura('a'.repeat(2000))).toBeLessThanOrEqual(14000);
	});
});

describe('tour rápido, de quem está chegando', () => {
	it('são as mesmas cinco paradas para todos os papéis', () => {
		for (const papel of PAPEIS) {
			for (const plataforma of PLATAFORMAS) {
				const passos = montarPassosDoCurto(permissoesDe(papel), plataforma);
				expect(
					passos.map((p) => p.id),
					`${papel}/${plataforma}`
				).toEqual(['curto.inicio', 'curto.menu', 'curto.eventos', 'curto.avisos', 'curto.conta']);
				expect(passos.map((p) => p.posicao)).toEqual([1, 2, 3, 4, 5]);
				expect(passos.every((p) => p.totalDoModulo === 5)).toBe(true);
			}
		}
	});

	it('termina dizendo onde está o completo', () => {
		const ultimo = (plataforma: PlataformaTour) =>
			montarPassosDoCurto(permissoesDe('membro'), plataforma).at(-1)?.nota;
		expect(ultimo('mobile')).toBe(
			'O tour completo, com todos os módulos, fica em Menu → Tour guiado.'
		);
		expect(ultimo('desktop')).toBe(
			'O tour completo, com todos os módulos, fica no rodapé do menu lateral.'
		);
	});

	it('para o visitante, a última parada fala da conta, e não de um perfil que não abre', () => {
		const visitante = montarPassosDoCurto(permissoesDe('visitante'), 'mobile').at(-1)!;
		const membro = montarPassosDoCurto(permissoesDe('membro'), 'mobile').at(-1)!;
		expect(visitante.titulo).toBe('Sua conta');
		expect(membro.titulo).toBe('Seu perfil e cartão Eagles');
		expect(visitante.texto).not.toMatch(/carta de jogador/);
	});
});
