import { describe, expect, it } from 'vitest';
import { conferencia } from '../../src/lib/cadastro/conferencia';
import { FICHA_VAZIA, etapasPara, type Ficha } from '../../src/lib/cadastro/estado';

const HOJE = new Date(2026, 10, 30);
const EDICAO = { id: 'ed-1', ano: 2025, nome: 'Legado' };

const COMPLETA: Ficha = {
	...FICHA_VAZIA,
	nome: 'Fulano de Tal',
	apelido: 'Fu',
	nascimento: '2002-05-10',
	telefone: '91988887766',
	email: 'fulano@exemplo.com',
	cep: '66035140',
	regiao: { bairro: 'Nazaré', cidade: 'Belém', uf: 'PA' },
	comoConheceu: 'amigo',
	convidadoPor: 'Beltrano',
	entradaQuando: 'outside',
	entradaOutsideId: 'ed-1',
	dias: ['dom', 'qua'],
	turnos: ['noite', 'manha'],
	temConducao: true,
	podeDarCarona: false,
	talentos: ['musica', 'som'],
	alturaCm: '1,75',
	pesoKg: '72,5',
	lateralidade: 'canhoto',
	tamanhoCamiseta: 'M',
	pontosFortes: 'Corrida e estratégia',
	auto: { fisico: 7, biblico: 0, mental: null, coordenacaoMotora: 10 },
	foto: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
	aceite: true
};

/** { etapa: { rótulo: valor } } */
const comoObjeto = (ficha: Ficha) =>
	Object.fromEntries(
		conferencia(ficha, [EDICAO], HOJE).map((s) => [
			s.etapa,
			Object.fromEntries(s.itens.map((i) => [i.rotulo, i.valor]))
		])
	);

describe('conferência da ficha', () => {
	it('mostra tudo o que a pessoa respondeu, cada coisa na etapa em que se corrige', () => {
		expect(comoObjeto(COMPLETA)).toEqual({
			voce: {
				Nome: 'Fulano de Tal',
				'Como gosta de ser chamado': 'Fu',
				Nascimento: '10/05/2002 (24 anos)'
			},
			contato: { Celular: '(91) 98888-7766', 'E-mail': 'fulano@exemplo.com' },
			regiao: { CEP: '66035-140', Lugar: 'Nazaré, Belém/PA' },
			chegada: {
				'Como conheceu': 'Um amigo ou alguém da família me convidou',
				'Quem convidou': 'Beltrano',
				Entrada: 'Outside 2025 · Legado'
			},
			agenda: {
				Dias: 'Qua, Dom',
				Horários: 'Manhã, Noite',
				Condução: 'Tenho, mas não posso dar carona'
			},
			talentos: { 'Gosta de': 'Música e louvor, Som e tecnologia' },
			foto: {},
			medidas: { Altura: '1,75 m', Peso: '72,5 kg', 'Lado dominante': 'Canhoto', Camiseta: 'M' },
			avaliacao: {
				Físico: '7',
				Bíblico: '0',
				'Coordenação Motora': '10',
				'Pontos fortes': 'Corrida e estratégia'
			}
		});
	});

	it('uma seção por etapa, na ordem da ficha', () => {
		expect(conferencia(COMPLETA, [EDICAO], HOJE).map((s) => s.etapa)).toEqual(
			etapasPara(COMPLETA, HOJE).slice(1, -1)
		);
	});

	it('o que ficou em branco aparece como em branco, não some', () => {
		const minima: Ficha = {
			...FICHA_VAZIA,
			nome: 'Fulano de Tal',
			nascimento: '2002-05-10',
			telefone: '(91) 98888-7766',
			cep: '66035-140',
			foto: COMPLETA.foto
		};
		const secoes = conferencia(minima, [], HOJE);
		expect(secoes.filter((s) => s.emBranco).map((s) => s.etapa)).toEqual([
			'chegada',
			'agenda',
			'talentos',
			'medidas',
			'avaliacao'
		]);
		expect(secoes.find((s) => s.etapa === 'regiao')!.itens).toEqual([
			{ rotulo: 'CEP', valor: '66035-140' }
		]);
	});

	it('condução e entrada em palavras', () => {
		const linha = (extra: Partial<Ficha>, etapa: string, rotulo: string) =>
			(comoObjeto({ ...COMPLETA, ...extra }) as any)[etapa][rotulo];
		expect(linha({ temConducao: false, podeDarCarona: null }, 'agenda', 'Condução')).toBe(
			'Não tenho'
		);
		expect(linha({ podeDarCarona: true }, 'agenda', 'Condução')).toBe('Tenho e posso dar carona');
		expect(linha({ podeDarCarona: null }, 'agenda', 'Condução')).toBe('Tenho');
		expect(linha({ entradaQuando: 'agora' }, 'chegada', 'Entrada')).toBe('Desde 2026');
		expect(
			linha({ entradaQuando: 'antes', entradaAno: '2021', semOutside: true }, 'chegada', 'Entrada')
		).toBe('Desde 2021 · ainda não fui a um Outside');
		expect(linha({ entradaOutsideId: 'sumiu' }, 'chegada', 'Entrada')).toBeUndefined();
		// Veio pelas redes: o nome digitado antes não vai, então não aparece.
		expect(linha({ comoConheceu: 'redes' }, 'chegada', 'Quem convidou')).toBeUndefined();
	});

	it('16 e 17 anos: só a pessoa e o responsável', () => {
		const menor: Ficha = {
			...COMPLETA,
			nascimento: '2009-06-01',
			responsavelNome: 'Beltrana de Tal',
			responsavelTelefone: '91977776666'
		};
		expect(comoObjeto(menor)).toEqual({
			voce: {
				Nome: 'Fulano de Tal',
				'Como gosta de ser chamado': 'Fu',
				Nascimento: '01/06/2009 (17 anos)'
			},
			contato: { Responsável: 'Beltrana de Tal', Telefone: '(91) 97777-6666' }
		});
	});
});
