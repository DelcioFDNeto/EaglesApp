import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fichaSchema, normalizarFicha } from '../../src/lib/server/cadastro/ficha';
import { consultarCep, limparCacheCep } from '../../src/lib/server/cadastro/cep';
import { normalizarCep, formatarCep } from '../../src/lib/shared/cadastro';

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
