import { describe, expect, it } from 'vitest';
import {
	OPCOES_PADRAO,
	deInputLocal,
	duracaoEmMinutos,
	gerarChave,
	linkFicouParaTras,
	paraApi,
	paraInputLocal,
	resumoDasOpcoes,
	validar,
	type DadosFormulario
} from '../../src/lib/eventos/formulario';

const base = (extra: Partial<DadosFormulario> = {}): DadosFormulario => ({
	title: 'PG de quinta',
	eventTypeId: 'tipo-1',
	groupId: 'pg-a',
	inicio: '2026-12-03T19:30',
	fim: '2026-12-03T21:30',
	location: '',
	responsiblePersonId: '',
	description: '',
	rsvpEnabled: true,
	rsvpOptions: [...OPCOES_PADRAO],
	audienceScope: 'groups',
	audienceGroupIds: ['pg-a'],
	audiencePersonIds: [],
	...extra
});

describe('formulário de evento', () => {
	it('datetime-local ida e volta preserva o instante', () => {
		const iso = deInputLocal('2026-12-03T19:30');
		expect(iso).not.toBeNull();
		expect(paraInputLocal(iso)).toBe('2026-12-03T19:30');
		expect(deInputLocal('')).toBeNull();
		expect(deInputLocal('lixo')).toBeNull();
		expect(paraInputLocal(null)).toBe('');
	});

	it('gera chave sem acento e sem colidir com as existentes', () => {
		expect(gerarChave('Vou de carona!', [])).toBe('vou_de_carona');
		expect(gerarChave('Não vou', ['nao_vou'])).toBe('nao_vou_2');
		expect(gerarChave('Não vou', ['nao_vou', 'nao_vou_2'])).toBe('nao_vou_3');
		expect(gerarChave('🎉', [])).toBe('opcao');
		expect(gerarChave('x'.repeat(80), []).length).toBeLessThanOrEqual(50);
	});

	it('aceita um evento completo', () => {
		expect(validar(base(), { podeSemGrupo: false })).toEqual({});
	});

	it('exige nome, tipo, início e — para conselheiro — o PG', () => {
		const erros = validar(base({ title: '  ', eventTypeId: '', inicio: '', groupId: '' }), {
			podeSemGrupo: false
		});
		expect(Object.keys(erros).sort()).toEqual(['eventTypeId', 'groupId', 'inicio', 'title']);
		expect(validar(base({ groupId: '' }), { podeSemGrupo: true }).groupId).toBeUndefined();
	});

	it('término antes do início usa a mesma mensagem do servidor', () => {
		expect(validar(base({ fim: '2026-12-03T18:00' }), { podeSemGrupo: true }).fim).toBe(
			'O término do evento deve ser posterior ao início.'
		);
	});

	it('opções de resposta: ao menos uma, sem texto vazio e sem repetir', () => {
		const ctx = { podeSemGrupo: true };
		expect(validar(base({ rsvpOptions: [] }), ctx).rsvpOptions).toBeDefined();
		expect(
			validar(base({ rsvpOptions: [{ key: 'a', label: ' ' }] }), ctx).rsvpOptions
		).toBeDefined();
		expect(
			validar(
				base({
					rsvpOptions: [
						{ key: 'a', label: 'Vou' },
						{ key: 'b', label: 'vou' }
					]
				}),
				ctx
			).rsvpOptions
		).toBeDefined();
		// Sem pedir confirmação, as opções não importam.
		expect(validar(base({ rsvpEnabled: false, rsvpOptions: [] }), ctx)).toEqual({});
	});

	it('ao criar omite o que está vazio; ao editar manda null para apagar', () => {
		const criar = paraApi(base(), 'criar');
		expect(criar.location).toBeUndefined();
		expect(criar.responsiblePersonId).toBeUndefined();

		const editar = paraApi(base({ groupId: '', fim: '' }), 'editar');
		expect(editar.location).toBeNull();
		expect(editar.groupId).toBeNull();
		expect(editar.endsAt).toBeNull();
		expect(editar.startsAt).toBe(deInputLocal('2026-12-03T19:30'));
	});

	it('público-alvo exige ao menos um alvo e envia só o escopo escolhido', () => {
		const ctx = { podeSemGrupo: true };
		expect(validar(base({ audienceGroupIds: [] }), ctx).audience).toBe(
			'Escolha pelo menos um subgrupo para o público do evento.'
		);
		expect(validar(base({ audienceScope: 'people' }), ctx).audience).toBe(
			'Escolha pelo menos uma pessoa para o público do evento.'
		);
		expect(validar(base({ audienceScope: 'all' }), ctx).audience).toBeUndefined();

		const paraPessoas = paraApi(
			base({ audienceScope: 'people', audiencePersonIds: ['p-1'], audienceGroupIds: ['pg-a'] }),
			'criar'
		);
		expect(paraPessoas.audience).toEqual({ scope: 'people', groupIds: [], personIds: ['p-1'] });
	});
});

describe('término que acompanha o começo', () => {
	it('mede a duração em minutos, também quando vira o dia', () => {
		expect(duracaoEmMinutos('2026-12-03T19:30', '2026-12-03T21:30')).toBe(120);
		expect(duracaoEmMinutos('2026-12-03T22:00', '2026-12-04T01:30')).toBe(210);
	});

	it('sem um dos dois, ou com o término antes, não há duração', () => {
		expect(duracaoEmMinutos('', '2026-12-03T21:30')).toBeNull();
		expect(duracaoEmMinutos('2026-12-03T19:30', '')).toBeNull();
		expect(duracaoEmMinutos('2026-12-03T19:30', '2026-12-03T19:30')).toBeNull();
		expect(duracaoEmMinutos('2026-12-03T19:30', '2026-12-03T18:00')).toBeNull();
	});
});

describe('link do mapa do local anterior', () => {
	const antes = { location: 'Rua Exemplo, 100', locationUrl: 'https://maps.app.goo.gl/exemplo' };

	it('o texto mudou, ou foi apagado, e o link continua o mesmo', () => {
		expect(linkFicouParaTras(antes, { ...antes, location: 'Rua Nova, 20' })).toBe(true);
		expect(linkFicouParaTras(antes, { ...antes, location: ' ' })).toBe(true);
	});

	it('mesmo endereço, link trocado ou link tirado: nada a avisar', () => {
		expect(linkFicouParaTras(antes, antes)).toBe(false);
		expect(linkFicouParaTras(antes, { ...antes, location: ' rua  exemplo, 100 ' })).toBe(false);
		expect(
			linkFicouParaTras(antes, {
				location: 'Rua Nova, 20',
				locationUrl: 'https://maps.app.goo.gl/outro'
			})
		).toBe(false);
		expect(linkFicouParaTras(antes, { location: 'Rua Nova, 20', locationUrl: '' })).toBe(false);
	});

	it('escrever o endereço de um link que já estava lá não é mudar de lugar', () => {
		const soLink = { location: '', locationUrl: antes.locationUrl };
		expect(linkFicouParaTras(soLink, { ...soLink, location: 'Rua Exemplo, 100' })).toBe(false);
	});
});

describe('o que está valendo em “Mais opções”', () => {
	const contexto = {
		tipos: [
			{ id: 'tipo-1', name: 'PG (Pequeno Grupo)' },
			{ id: 'tipo-2', name: 'Culto' }
		],
		grupos: [
			{ id: 'pg-a', name: 'Subgrupo A' },
			{ id: 'pg-b', name: 'Subgrupo B' }
		],
		pessoas: [
			{ id: 'p-1', nome: 'Fulano de Tal' },
			{ id: 'p-2', nome: 'Beltrana' }
		],
		aVista: { tipo: false, subgrupo: false }
	};
	/** Um evento novo, como a tela abre. */
	const novo = (extra: Partial<DadosFormulario> = {}) =>
		base({
			groupId: '',
			inicio: '',
			fim: '',
			audienceScope: 'all',
			audienceGroupIds: [],
			...extra
		});

	it('evento novo: os padrões do app', () => {
		expect(resumoDasOpcoes(novo(), { ...contexto, repetir: 'nao' })).toBe(
			'PG (Pequeno Grupo), para toda a equipe, com confirmação de presença, não se repete'
		);
	});

	it('tudo preenchido, na ordem dos campos', () => {
		const dados = novo({
			groupId: 'pg-a',
			inicio: '2026-12-03T19:30',
			fim: '2026-12-03T21:30',
			locationUrl: 'https://maps.app.goo.gl/exemplo',
			responsiblePersonId: 'p-1',
			description: 'Tragam a Bíblia.',
			audienceScope: 'groups',
			audienceGroupIds: ['pg-a'],
			rsvpEnabled: false
		});
		expect(
			resumoDasOpcoes(dados, { ...contexto, repetir: 'semanal', repetirAte: '2027-06-30' })
		).toBe(
			'PG (Pequeno Grupo), Subgrupo A, termina às 21:30, com link do mapa, ' +
				'responsável Fulano de Tal, com descrição, só para Subgrupo A, ' +
				'sem confirmação de presença, toda semana até 30/06/2027'
		);
	});

	it('ao editar não fala em repetição', () => {
		expect(resumoDasOpcoes(novo({ eventTypeId: 'tipo-2' }), contexto)).toBe(
			'Culto, para toda a equipe, com confirmação de presença'
		);
	});

	it('não repete o que está à vista e começa com maiúscula', () => {
		expect(
			resumoDasOpcoes(novo({ groupId: 'pg-a' }), {
				...contexto,
				aVista: { tipo: true, subgrupo: true }
			})
		).toBe('Para toda a equipe, com confirmação de presença');
	});

	it('término em outro dia leva a data', () => {
		const dados = novo({ inicio: '2026-12-31T22:00', fim: '2027-01-01T01:00' });
		expect(resumoDasOpcoes(dados, contexto)).toContain('termina em 01/01 às 01:00');
	});

	it('público: um nome só, quantos, ou o que falta escolher', () => {
		const publico = (extra: Partial<DadosFormulario>) => resumoDasOpcoes(novo(extra), contexto);
		expect(publico({ audienceScope: 'groups', audienceGroupIds: ['pg-a', 'pg-b'] })).toContain(
			', só para 2 subgrupos,'
		);
		expect(publico({ audienceScope: 'people', audiencePersonIds: ['p-2'] })).toContain(
			', só para Beltrana,'
		);
		expect(publico({ audienceScope: 'people', audiencePersonIds: ['p-1', 'p-2'] })).toContain(
			', só para 2 pessoas,'
		);
		expect(publico({ audienceScope: 'groups' })).toContain(', público a escolher,');
	});

	it('as outras repetições', () => {
		const repete = (repetir: 'quinzenal' | 'mensal') =>
			resumoDasOpcoes(novo(), { ...contexto, repetir, repetirAte: '' });
		expect(repete('quinzenal')).toMatch(/, a cada 15 dias$/);
		expect(repete('mensal')).toMatch(/, todo mês$/);
	});
});
