import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fichaSchema, normalizarFicha } from '../../src/lib/server/cadastro/ficha';
import { consultarCep, limparCacheCep } from '../../src/lib/server/cadastro/cep';
import {
	ANO_ENTRADA_MINIMO,
	anosDeEntrada,
	edicoesParaEscolher,
	entradaGuardada,
	formatarCep,
	formatarEntradaEquipe,
	montarPayloadEntrada,
	normalizarCep,
	rotuloEdicaoOutside,
	tempoNaEquipe
} from '../../src/lib/shared/cadastro';

const HOJE = new Date(2026, 10, 30);
const nascidoHa = (anos: number) => `${2026 - anos}-06-15`;

const adulto = {
	nome: 'Ana Beatriz Nogueira',
	nascimento: nascidoHa(24),
	email: 'ANA@Exemplo.com',
	telefone: '(91) 98888-1234',
	cep: '66.050-000',
	comoConheceu: 'amigo',
	convidadoPor: 'Bruno',
	dias: ['qui', 'qui', 'sab'],
	turnos: ['noite'],
	temConducao: false,
	podeDarCarona: true,
	talentos: ['musica', 'cozinha'],
	draft: {
		alturaCm: 168,
		pesoKg: 61.25,
		lateralidade: 'destro',
		tamanhoCamiseta: 'M',
		pontosFortes: 'Memória boa',
		autoavaliacao: { fisico: 6, biblico: 8, mental: 7, coordenacaoMotora: null }
	},
	foto: 'data:image/jpeg;base64,/9j/4AAQ',
	aceite: true
};

const normalizar = (entrada: unknown) => normalizarFicha(fichaSchema.parse(entrada), HOJE);

describe('ficha do cadastro pelo link', () => {
	it('maior de idade: normaliza contato, CEP e listas, e guarda o Draft', () => {
		const f = normalizar(adulto);
		if ('erro' in f) throw new Error(f.erro);
		expect(f).toMatchObject({ menor: false, email: 'ana@exemplo.com', telefone: '91988881234' });
		expect(f.respostas.cep).toBe('66050000');
		expect(f.respostas.dias).toEqual(['qui', 'sab']);
		// Sem condução, a carona não faz sentido: vira "não".
		expect(f.respostas.podeDarCarona).toBe(false);
		expect(f.respostas.draft?.autoavaliacao).toEqual({
			fisico: 6,
			biblico: 8,
			mental: 7,
			coordenacaoMotora: null
		});
		expect(f.aceite).toBe(true);
	});

	it('maior de idade precisa de celular, CEP, foto e aceite', () => {
		expect(normalizar({ ...adulto, telefone: '' })).toMatchObject({ campo: 'telefone' });
		expect(normalizar({ ...adulto, cep: '123' })).toMatchObject({ campo: 'cep' });
		expect(normalizar({ ...adulto, foto: undefined })).toEqual({
			erro: 'Envie uma foto sua para continuar.',
			campo: 'foto'
		});
		expect(normalizar({ ...adulto, aceite: false })).toMatchObject({ campo: 'aceite' });
	});

	it('16 e 17 anos: só nome, nascimento e responsável — o resto é descartado antes de guardar', () => {
		const f = normalizar({
			...adulto,
			nascimento: nascidoHa(17),
			responsavel: { nome: 'Marta Nogueira', telefone: '(91) 97777-0000' }
		});
		if ('erro' in f) throw new Error(f.erro);
		expect(f.menor).toBe(true);
		expect(f.email).toBeNull();
		expect(f.telefone).toBeNull();
		expect(f.aceite).toBe(false);
		// A foto de quem tem 16 ou 17 anos não é guardada (RN-31).
		expect(f.foto).toBeNull();
		expect(f.respostas).toMatchObject({
			cep: null,
			talentos: [],
			draft: null,
			comoConheceu: null,
			responsavel: { nome: 'Marta Nogueira', telefone: '91977770000' }
		});
	});

	it('menor sem responsável não passa; menos de 16 anos não entra', () => {
		expect(normalizar({ ...adulto, nascimento: nascidoHa(17) })).toMatchObject({
			campo: 'responsavel'
		});
		const crianca = normalizar({ ...adulto, nascimento: nascidoHa(15) });
		expect(crianca).toMatchObject({ campo: 'nascimento' });
		expect('erro' in crianca && crianca.erro).toContain('16 anos');
	});

	it('recusa opções fora da lista e notas fora de 0 a 10', () => {
		expect(fichaSchema.safeParse({ ...adulto, talentos: ['hackear'] }).success).toBe(false);
		expect(
			fichaSchema.safeParse({
				...adulto,
				draft: { autoavaliacao: { fisico: 11 } }
			}).success
		).toBe(false);
	});

	it('CEP: só 8 dígitos valem', () => {
		expect(normalizarCep('01310-100')).toBe('01310100');
		expect(normalizarCep('0131010')).toBeNull();
		expect(formatarCep('01310100')).toBe('01310-100');
	});

	it('entrada na equipe: aceita ano, edição do Outside ou ainda sem Outside; menor descarta', () => {
		const comAno = normalizar({ ...adulto, entradaAno: 2019 });
		if ('erro' in comAno) throw new Error(comAno.erro);
		expect(comAno.respostas).toMatchObject({
			entradaAno: 2019,
			entradaOutsideId: null,
			aindaSemOutside: false
		});

		const semOutside = normalizar({ ...adulto, aindaSemOutside: true, entradaAno: 2026 });
		if ('erro' in semOutside) throw new Error(semOutside.erro);
		expect(semOutside.respostas).toMatchObject({
			entradaAno: 2026,
			entradaOutsideId: null,
			aindaSemOutside: true
		});

		const anoInvalido = normalizar({ ...adulto, entradaAno: 2014 });
		expect(anoInvalido).toMatchObject({ campo: 'entradaAno' });

		const anoFuturo = normalizar({ ...adulto, entradaAno: 2027 });
		expect(anoFuturo).toMatchObject({ campo: 'entradaAno' });

		const menor = normalizar({
			...adulto,
			nascimento: nascidoHa(17),
			entradaAno: 2024,
			aindaSemOutside: true,
			responsavel: { nome: 'Marta Nogueira', telefone: '(91) 97777-0000' }
		});
		if ('erro' in menor) throw new Error(menor.erro);
		expect(menor.respostas).toMatchObject({
			entradaAno: null,
			entradaOutsideId: null,
			entradaOutsideNome: null,
			aindaSemOutside: null
		});
	});
});

describe('regras compartilhadas de entrada na equipe e Outside', () => {
	it('gera anos de entrada do ano atual até 2015', () => {
		const anos = anosDeEntrada(HOJE);
		expect(anos[0]).toBe(2026);
		expect(anos[anos.length - 1]).toBe(ANO_ENTRADA_MINIMO);
		expect(anos).toHaveLength(12);
	});

	it('formata rótulo da edição do Outside sem repetir prefixo ou ano', () => {
		expect(rotuloEdicaoOutside({ ano: 2026, nome: 'Star Wars' })).toBe('Outside 2026 · Star Wars');
		expect(rotuloEdicaoOutside({ ano: 2025, nome: 'Outside 2025' })).toBe('Outside 2025');
		expect(rotuloEdicaoOutside({ ano: 2024, nome: 'Outside Legado' })).toBe(
			'Outside Legado (2024)'
		);
	});

	it('formata tempo na equipe e entrada completa', () => {
		expect(tempoNaEquipe(2026, HOJE)).toBe('este ano');
		expect(tempoNaEquipe(2025, HOJE)).toBe('há 1 ano');
		expect(tempoNaEquipe(2020, HOJE)).toBe('há 6 anos');

		expect(
			formatarEntradaEquipe(
				{ ano: 2022, outsideId: 'x', outsideNome: 'Raízes', aindaSemOutside: false },
				{ comTempo: true, hoje: HOJE }
			)
		).toBe('Outside 2022 · Raízes (há 4 anos)');

		expect(
			formatarEntradaEquipe(
				{ ano: 2026, outsideId: null, outsideNome: null, aindaSemOutside: true },
				{ primeiraPessoa: true, hoje: HOJE }
			)
		).toBe('Desde 2026 · ainda não fui a um Outside');

		expect(
			formatarEntradaEquipe(
				{ ano: null, outsideId: null, outsideNome: null, aindaSemOutside: true },
				{ primeiraPessoa: false, hoje: HOJE }
			)
		).toBe('Ainda não foi a um Outside');
	});

	it('o seletor oferece as edições ativas e a da pessoa, mesmo arquivada', () => {
		const nova = { id: 'nova', ano: 2026, nome: 'Star Wars' };
		const antiga = { id: 'antiga', ano: 2021, nome: 'Raízes' };
		const dela = { id: 'dela', ano: 2024, nome: 'Legado', arquivada: true };
		const outraArquivada = { id: 'outra', ano: 2023, nome: 'Travessia', arquivada: true };
		const entrada = { ano: 2024, outsideId: 'dela', outsideNome: 'Legado', aindaSemOutside: false };

		// Quem gerencia recebe todas: das arquivadas, só a da pessoa entra.
		expect(edicoesParaEscolher([nova, dela, outraArquivada, antiga], entrada)).toEqual([
			nova,
			dela,
			antiga
		]);
		// Quem não gerencia só recebe as ativas: a da pessoa vem dos dados dela, na ordem dos anos.
		expect(edicoesParaEscolher([nova, antiga], entrada)).toEqual([
			nova,
			{ id: 'dela', ano: 2024, nome: 'Legado' },
			antiga
		]);
		// Sem edição ligada à pessoa, só as ativas.
		const soAno = { ano: 2024, outsideId: null, outsideNome: null, aindaSemOutside: false };
		expect(edicoesParaEscolher([nova, dela], soAno)).toEqual([nova]);
		expect(edicoesParaEscolher([nova, dela], null)).toEqual([nova]);
	});

	it('montarPayloadEntrada valida combinações do seletor', () => {
		expect(montarPayloadEntrada({ modo: 'outside', outsideId: '', ano: '' }, HOJE).ok).toBe(false);
		expect(montarPayloadEntrada({ modo: 'ano', outsideId: '', ano: '' }, HOJE).ok).toBe(false);
		expect(montarPayloadEntrada({ modo: 'ano', outsideId: '', ano: '2018' }, HOJE)).toEqual({
			ok: true,
			payload: { entradaAno: 2018, entradaOutsideId: null, aindaSemOutside: false }
		});
		expect(montarPayloadEntrada({ modo: 'sem_outside', outsideId: '', ano: '' }, HOJE)).toEqual({
			ok: true,
			payload: { entradaAno: null, entradaOutsideId: null, aindaSemOutside: true }
		});
	});

	it('entradaGuardada mostra a entrada como a API devolve, sem esperar por ela', () => {
		const edicoes = [{ id: 'e1', ano: 2022, nome: 'Star Wars' }];
		const doOutside = { entradaAno: null, entradaOutsideId: 'e1', aindaSemOutside: false };
		// Quem entrou por um Outside entrou no ano dele.
		expect(entradaGuardada(doOutside, edicoes)).toEqual({
			entradaAno: 2022,
			entradaOutsideId: 'e1',
			entradaOutsideNome: 'Star Wars',
			aindaSemOutside: false
		});
		const doAno = { entradaAno: 2018, entradaOutsideId: null, aindaSemOutside: false };
		expect(entradaGuardada(doAno, edicoes)).toEqual({ ...doAno, entradaOutsideNome: null });
		// Fora da lista, só a edição arquivada que a pessoa já tinha: a entrada não mudou.
		expect(entradaGuardada({ ...doOutside, entradaOutsideId: 'arquivada' }, edicoes)).toEqual({});
	});
});

describe('consulta de CEP (ViaCEP)', () => {
	beforeEach(() => limparCacheCep());

	const resposta = (corpo: unknown, status = 200) =>
		vi.fn().mockResolvedValue(new Response(JSON.stringify(corpo), { status }));

	it('devolve bairro, cidade e UF, e guarda em cache', async () => {
		const buscar = resposta({ bairro: 'Umarizal', localidade: 'Belém', uf: 'pa' });
		expect(await consultarCep('66050000', buscar)).toEqual({
			bairro: 'Umarizal',
			cidade: 'Belém',
			uf: 'PA'
		});
		await consultarCep('66050000', buscar);
		expect(buscar).toHaveBeenCalledTimes(1);
	});

	it('CEP inexistente é null; serviço fora do ar é undefined (não impede o cadastro)', async () => {
		expect(await consultarCep('99999999', resposta({ erro: true }))).toBeNull();
		expect(await consultarCep('11111111', vi.fn().mockRejectedValue(new Error('rede')))).toBe(
			undefined
		);
		expect(await consultarCep('22222222', resposta({}, 503))).toBe(undefined);
	});
});
