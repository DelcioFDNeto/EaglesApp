import { describe, expect, it } from 'vitest';
import { oQueEntrou, type No } from '../../src/lib/ui/entrada-de-lado';

/** Um pedaço de tela de mentira: só o que a conta usa. */
class Peca implements No {
	parentElement: Peca | null = null;
	children: Peca[] = [];
	hidden = false;
	constructor(
		readonly nome: string,
		...filhos: Peca[]
	) {
		filhos.forEach((f) => this.pôr(f));
	}
	pôr(filho: Peca) {
		filho.parentElement = this;
		this.children.push(filho);
	}
	trocar(antes: Peca, depois: Peca) {
		depois.parentElement = this;
		this.children = this.children.map((f) => (f === antes ? depois : f));
	}
}
const nomes = (pecas: Peca[]) => pecas.map((p) => p.nome);

describe('o que entrou depois da troca de aba', () => {
	it('é o conteúdo novo ao lado das abas, e não o que já estava lá', () => {
		const abas = new Peca('abas');
		const avisos = new Peca('avisos');
		const tela = new Peca('tela', new Peca('titulo'), abas, new Peca('recado'), avisos);
		const ver = oQueEntrou(abas);
		tela.trocar(avisos, new Peca('whatsapp'));
		expect(nomes(ver())).toEqual(['whatsapp']);
	});

	it('com as abas dentro de uma barra, procura em volta da barra', () => {
		const segmentos = new Peca('segmentos');
		const lista = new Peca('lista');
		const tela = new Peca('tela', new Peca('barra', segmentos, new Peca('filtros')), lista);
		const ver = oQueEntrou(segmentos);
		tela.trocar(lista, new Peca('mes'));
		expect(nomes(ver())).toEqual(['mes']);
	});

	it('o mais perto ganha: o resto da página não se mexe', () => {
		const segmentos = new Peca('segmentos');
		const estante = new Peca('estante');
		const secao = new Peca('secao', new Peca('barra', segmentos), estante);
		const tela = new Peca('tela', secao, new Peca('rodape'));
		const ver = oQueEntrou(segmentos);
		secao.trocar(estante, new Peca('grade'));
		tela.pôr(new Peca('aviso do canto'));
		expect(nomes(ver())).toEqual(['grade']);
	});

	it('vale também para o painel que já estava na tela, escondido', () => {
		const abas = new Peca('abas');
		const times = new Peca('times');
		const elenco = new Peca('elenco');
		elenco.hidden = true;
		new Peca('tela', abas, times, elenco);
		const ver = oQueEntrou(abas);
		times.hidden = true;
		elenco.hidden = false;
		expect(nomes(ver())).toEqual(['elenco']);
	});

	it('o que entrou já escondido não conta', () => {
		const abas = new Peca('abas');
		const tela = new Peca('tela', abas, new Peca('lista'));
		const ver = oQueEntrou(abas);
		const reserva = new Peca('reserva');
		reserva.hidden = true;
		tela.pôr(reserva);
		expect(ver()).toEqual([]);
	});

	it('sem nada novo, não há o que animar', () => {
		const abas = new Peca('abas');
		new Peca('tela', abas, new Peca('lista'));
		expect(oQueEntrou(abas)()).toEqual([]);
	});

	it('não sobe até a página inteira', () => {
		const abas = new Peca('abas');
		const perto = new Peca('a', new Peca('b', new Peca('c', new Peca('d', abas))));
		const pagina = new Peca('pagina', perto);
		const ver = oQueEntrou(abas);
		pagina.pôr(new Peca('gaveta'));
		expect(ver()).toEqual([]);
	});
});
