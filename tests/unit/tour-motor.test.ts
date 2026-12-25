/** Os passos do tour andando: avançar, pular, voltar, o que não está na tela e onde a pessoa parou. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_SEEDS } from '../../src/lib/server/policy/roles';
import { Motor } from '../../src/lib/tour/motor.svelte';
import { lerProgresso } from '../../src/lib/tour/progresso';

const permissoesDe = (papel: string) => ROLE_SEEDS.find((r) => r.key === papel)!.permissions;

describe('motor do tour', () => {
	const aoConcluir = vi.fn();
	let guardado: Map<string, string>;

	function abrir(opcoes: Partial<Parameters<Motor['abrir']>[0]> = {}, papel = 'membro') {
		const motor = new Motor();
		motor.abrir({
			permissoes: permissoesDe(papel),
			pessoaId: 'p1',
			largura: 1280,
			aoConcluir,
			...opcoes
		});
		return motor;
	}

	const comVariasTelas = (motor: Motor) => motor.modulos.find((m) => m.telas.length > 1)!;

	/** Anda até o passo com este id. */
	function ateOPasso(motor: Motor, id: string) {
		for (let i = 0; i < motor.passos.length && motor.passo?.id !== id; i++) motor.avancar();
		expect(motor.passo?.id).toBe(id);
	}

	beforeEach(() => {
		aoConcluir.mockReset();
		guardado = new Map();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => guardado.get(k) ?? null,
			setItem: (k: string, v: string) => void guardado.set(k, v)
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it('o completo abre na capa, e começar leva à abertura do primeiro módulo', () => {
		const motor = abrir();
		expect(motor.vista).toBe('capa');
		motor.comecar();
		expect(motor.vista).toBe('passos');
		expect(motor.passo).toMatchObject({ tipo: 'modulo', titulo: motor.modulos[0]!.titulo });
	});

	it('o rápido abre direto na primeira parada', () => {
		const motor = abrir({ curto: true });
		expect(motor.vista).toBe('passos');
		expect(motor.passos).toHaveLength(5);
		expect(motor.passo?.id).toBe('curto.inicio');
	});

	it('avançar apresenta a tela e depois cada botão dela, na ordem', () => {
		const motor = abrir();
		const modulo = comVariasTelas(motor);
		const tela = modulo.telas[0]!;
		motor.irPara(modulo.id);
		motor.avancar();
		expect(motor.passo).toMatchObject({ tipo: 'tela', id: tela.id });
		for (const botao of tela.botoes) {
			motor.avancar();
			expect(motor.passo).toMatchObject({ tipo: 'botao', titulo: botao.nome });
		}
	});

	it('módulo de uma tela só vai da abertura direto aos botões, e a tela leva à abertura', () => {
		const motor = abrir();
		const modulo = motor.modulos.find((m) => m.telas.length === 1)!;
		motor.irPara(modulo.telas[0]!.id);
		expect(motor.passo?.id).toBe(modulo.id);
		motor.avancar();
		expect(motor.passo?.id).toBe(modulo.telas[0]!.botoes[0]!.id);
	});

	it('o que não está na tela sai da fila e vai junto para o fim dela', () => {
		const motor = abrir();
		const tela = comVariasTelas(motor).telas[0]!;
		motor.irPara(tela.id);
		const [primeiro, segundo] = tela.botoes;
		motor.definirAusentes(tela.id, [segundo!.id]);

		// A pessoa continua onde estava, e o botão que falta não é parada.
		expect(motor.passo?.id).toBe(tela.id);
		motor.avancar();
		expect(motor.passo?.id).toBe(primeiro!.id);
		motor.avancar();
		expect(motor.passo?.id).not.toBe(segundo!.id);
		ateOPasso(motor, `${tela.id}+`);
		expect(motor.passo?.ausentes?.map((b) => b.id)).toEqual([segundo!.id]);
	});

	it('se o botão que está sendo explicado some, vai para o seguinte da mesma tela', () => {
		const motor = abrir();
		motor.comecar();
		const tela = motor.modulos[0]!.telas[0]!;
		motor.irPara(tela.botoes[0]!.id);
		motor.definirAusentes(tela.id, [tela.botoes[0]!.id]);
		expect(motor.passo?.id).toBe(tela.botoes[1]!.id);

		// O último que some leva à lista dos que não estão na tela.
		const ultimo = tela.botoes.at(-1)!;
		motor.irPara(ultimo.id);
		motor.definirAusentes(tela.id, [ultimo.id]);
		expect(motor.passo?.id).toBe(`${tela.id}+`);
	});

	it('pular a tela leva à próxima, e pular o módulo leva ao próximo módulo', () => {
		const motor = abrir();
		motor.comecar();
		const [m1, m2] = motor.modulos;
		motor.pular();
		expect(motor.passo).toMatchObject({ tipo: 'modulo', modulo: { id: m2!.id } });

		const comDuas = motor.modulos.find((m) => m.telas.length > 1)!;
		motor.irPara(comDuas.telas[0]!.botoes[0]!.id);
		motor.pular();
		expect(motor.passo).toMatchObject({ tipo: 'tela', id: comDuas.telas[1]!.id });
		expect(m1!.id).not.toBe(m2!.id);
	});

	it('um módulo conta como visto no último passo dele; pulado, não', () => {
		const motor = abrir();
		motor.comecar();
		const [m1, m2] = motor.modulos;
		motor.pular();
		expect(motor.progresso.vistos).not.toContain(m1!.id);

		while (motor.passo?.modulo.id === m2!.id) motor.avancar();
		expect(motor.progresso.vistos).toContain(m2!.id);
		expect(motor.porVer.map((m) => m.id)).toContain(m1!.id);
		expect(motor.porVer.map((m) => m.id)).not.toContain(m2!.id);
	});

	it('guarda onde a pessoa parou, e da outra vez oferece continuar dali', () => {
		const motor = abrir();
		motor.comecar();
		const alvo = motor.modulos[2]!.telas[0]!.botoes[1]!;
		motor.irPara(alvo.id);
		expect(lerProgresso('p1').onde).toBe(alvo.id);

		const depois = abrir();
		expect(depois.vista).toBe('capa');
		expect(depois.parada?.id).toBe(alvo.id);
		depois.continuar();
		expect(depois.vista).toBe('passos');
		expect(depois.passo?.id).toBe(alvo.id);

		// Outra pessoa, no mesmo aparelho, começa do zero.
		expect(abrir({ pessoaId: 'p2' }).parada).toBeNull();
	});

	it('parou na lista do que não está na tela: volta para a tela dela', () => {
		const motor = abrir();
		motor.comecar();
		const tela = motor.modulos[0]!.telas[0]!;
		motor.definirAusentes(tela.id, [tela.botoes[0]!.id]);
		motor.irPara(`${tela.id}+`);
		// O Início tem uma tela só: quem volta recomeça pela abertura dele.
		expect(motor.modulos[0]!.telas).toHaveLength(1);
		expect(lerProgresso('p1').onde).toBe(motor.modulos[0]!.id);

		const outra = comVariasTelas(motor).telas[1]!;
		motor.irPara(outra.id);
		motor.definirAusentes(outra.id, [outra.botoes[0]!.id]);
		motor.irPara(`${outra.id}+`);
		expect(abrir().parada?.id).toBe(outra.id);
	});

	it('um passo guardado que o papel não tem mais não é oferecido', () => {
		const lider = abrir({}, 'lider');
		lider.comecar();
		lider.irPara('admin.contas');
		expect(abrir({}, 'membro').parada).toBeNull();
	});

	it('virar o aparelho mantém o passo, ou a tela quando ele só existe do outro lado', () => {
		const motor = abrir();
		motor.comecar();
		const botao = motor.modulos.find((m) => m.id === 'eventos')!.telas[0]!.botoes[1]!;
		motor.irPara(botao.id);
		motor.atualizarPlataforma(390);
		expect(motor.plataforma).toBe('mobile');
		expect(motor.passo?.id).toBe(botao.id);

		const curto = abrir({ curto: true });
		curto.avancar();
		curto.atualizarPlataforma(390);
		expect(curto.passos).toHaveLength(5);
		expect(curto.passo?.id).toBe('curto.menu');

		const noMenu = abrir();
		noMenu.comecar();
		noMenu.irPara('menu.recolher');
		noMenu.atualizarPlataforma(390);
		expect(noMenu.passo?.modulo.id).toBe('menu');
	});

	it('voltar anda para trás, e do primeiro passo volta à capa', () => {
		const motor = abrir();
		motor.comecar();
		motor.avancar();
		expect(motor.sentido).toBe(1);
		motor.voltar();
		expect(motor.sentido).toBe(-1);
		expect(motor.indice).toBe(0);
		motor.voltar();
		expect(motor.vista).toBe('capa');

		const curto = abrir({ curto: true });
		curto.voltar();
		expect(curto.vista).toBe('passos');
		expect(curto.indice).toBe(0);
	});

	it('o índice aberto no meio do tour volta para o passo; a capa do começo, não', () => {
		const motor = abrir();
		// A capa do começo: fechá-la é fechar o tour.
		expect(motor.indiceAberto).toBe(false);
		motor.comecar();
		motor.avancar();
		const passo = motor.passo!.id;
		motor.abrirCapa();
		expect(motor.vista).toBe('capa');
		expect(motor.indiceAberto).toBe(true);
		motor.fecharCapa();
		expect(motor.vista).toBe('passos');
		expect(motor.passo!.id).toBe(passo);
		// Abrir o tour de novo recomeça pela capa.
		motor.abrir({ permissoes: permissoesDe('membro'), pessoaId: 'p1', largura: 1280, aoConcluir });
		expect(motor.indiceAberto).toBe(false);
	});

	it('o tour que anda sozinho segue com o avançar, e para quando a pessoa volta ou escolhe', () => {
		const motor = abrir();
		motor.comecar();
		motor.alternarAuto();
		motor.avancar();
		expect(motor.auto).toBe(true);
		motor.voltar();
		expect(motor.auto).toBe(false);
		motor.alternarAuto();
		motor.irPara(motor.modulos[1]!.id);
		expect(motor.auto).toBe(false);
	});

	it('depois do último passo, conclui', () => {
		const motor = abrir();
		motor.comecar();
		motor.irPara('fim');
		expect(motor.passo?.tipo).toBe('fim');
		expect(aoConcluir).not.toHaveBeenCalled();
		motor.avancar();
		expect(aoConcluir).toHaveBeenCalledTimes(1);
		// Terminado, não há de onde continuar.
		expect(abrir().parada).toBeNull();
	});

	it('o rápido não mexe no que o completo guardou', () => {
		const completo = abrir();
		completo.comecar();
		completo.irPara('eventos');
		const antes = lerProgresso('p1');
		const curto = abrir({ curto: true });
		curto.avancar();
		curto.avancar();
		expect(lerProgresso('p1')).toEqual(antes);
	});

	it('acha um botão pelo que está escrito nele, sem ligar para acento', () => {
		const motor = abrir({}, 'lider');
		const achados = motor.procurar('duplicar');
		expect(achados[0]).toMatchObject({ nome: 'Duplicar', modulo: { id: 'eventos' } });
		expect(motor.procurar('FERIADOS')[0]?.nome).toMatch(/Feriados/);
		expect(motor.procurar('aniversario').length).toBeGreaterThan(0);
		expect(motor.procurar(' ')).toEqual([]);
		expect(motor.procurar('zzzz')).toEqual([]);
	});

	it('na busca, o módulo de uma tela só aparece uma vez', () => {
		const motor = abrir({}, 'lider');
		const iguais = motor.procurar('aniversariantes').filter((a) => a.nome === 'Aniversariantes');
		expect(iguais.map((a) => a.id)).toEqual(['aniversariantes']);
	});

	it('pelo assunto, o módulo vem antes dos botões que só o citam', () => {
		const motor = abrir({}, 'lider');
		const achados = motor.procurar('aniversario');
		const modulo = achados.findIndex((a) => a.id === 'aniversariantes');
		const cita = achados.findIndex((a) => a.tela && !/anivers[aá]rio/i.test(a.nome));
		expect(modulo).toBeGreaterThanOrEqual(0);
		expect(modulo).toBeLessThan(cita);
	});
});
