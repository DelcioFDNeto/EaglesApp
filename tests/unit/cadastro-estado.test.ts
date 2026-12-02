import { describe, expect, it } from 'vitest';
import {
	FICHA_VAZIA,
	etapaDoCampo,
	etapasPara,
	paraEnvio,
	validarEtapa,
	type Ficha
} from '../../src/lib/cadastro/estado';

const HOJE = new Date(2026, 10, 30);
const ficha = (extra: Partial<Ficha> = {}): Ficha => ({
	...FICHA_VAZIA,
	nome: 'Ana Nogueira',
	nascimento: '2000-05-10',
	telefone: '(91) 98888-1234',
	cep: '66050-000',
	aceite: true,
	...extra
});

describe('cadastro em etapas (tela)', () => {
	it('maior de idade passa por todas as etapas; 16–17 só pelo mínimo', () => {
		expect(etapasPara(ficha(), HOJE)).toHaveLength(9);
		expect(etapasPara(ficha({ nascimento: '2009-06-01' }), HOJE)).toEqual([
			'inicio',
			'voce',
			'contato',
			'revisar'
		]);
		// Sem data ainda: mostra o caminho completo.
		expect(etapasPara(ficha({ nascimento: '' }), HOJE)).toHaveLength(9);
	});

	it('valida cada etapa com as mesmas mensagens do servidor', () => {
		expect(validarEtapa('voce', ficha({ nome: 'Ana' }), HOJE).nome).toBeDefined();
		expect(validarEtapa('voce', ficha({ nascimento: '2012-01-01' }), HOJE).nascimento).toContain(
			'16 anos'
		);
		expect(validarEtapa('contato', ficha({ telefone: '123' }), HOJE).telefone).toBeDefined();
		expect(validarEtapa('contato', ficha({ email: 'x@' }), HOJE).email).toBeDefined();
		expect(validarEtapa('regiao', ficha({ cep: '1234' }), HOJE).cep).toBeDefined();
		expect(validarEtapa('draft', ficha({ alturaCm: '90' }), HOJE).alturaCm).toBeDefined();
		expect(validarEtapa('draft', ficha({ pesoKg: '61,5' }), HOJE)).toEqual({});
		expect(validarEtapa('revisar', ficha({ aceite: false }), HOJE).aceite).toBeDefined();
	});

	it('menor precisa do responsável, não do próprio celular nem do aceite', () => {
		const menor = ficha({ nascimento: '2009-06-01', telefone: '' });
		expect(validarEtapa('contato', menor, HOJE)).toMatchObject({
			responsavelNome: expect.any(String),
			responsavelTelefone: expect.any(String)
		});
		expect(
			validarEtapa(
				'contato',
				{ ...menor, responsavelNome: 'Marta', responsavelTelefone: '91977770000' },
				HOJE
			)
		).toEqual({});
		expect(validarEtapa('revisar', { ...menor, aceite: false }, HOJE)).toEqual({});
	});

	it('o corpo do menor leva só o mínimo, mesmo que outros campos estejam preenchidos', () => {
		const corpo = paraEnvio(
			ficha({
				nascimento: '2009-06-01',
				responsavelNome: 'Marta',
				responsavelTelefone: '91977770000',
				talentos: ['musica']
			}),
			HOJE
		);
		expect(Object.keys(corpo).sort()).toEqual(['apelido', 'nascimento', 'nome', 'responsavel']);
	});

	it('o corpo do adulto converte números e só manda a autoavaliação se houver', () => {
		const sem = paraEnvio(ficha({ alturaCm: '170', pesoKg: '72,5' }), HOJE) as any;
		expect(sem.draft).toMatchObject({ alturaCm: 170, pesoKg: 72.5 });
		expect(sem.draft.autoavaliacao).toBeUndefined();
		const com = paraEnvio(
			ficha({ auto: { fisico: 7, biblico: null, mental: null, coordenacaoMotora: null } }),
			HOJE
		) as any;
		expect(com.draft.autoavaliacao.fisico).toBe(7);
		// Carona só vale para quem tem condução.
		expect(
			(paraEnvio(ficha({ temConducao: false, podeDarCarona: true }), HOJE) as any).podeDarCarona
		).toBeNull();
	});

	it('erro do servidor leva de volta à etapa certa', () => {
		expect(etapaDoCampo('cep')).toBe('regiao');
		expect(etapaDoCampo('responsavel')).toBe('contato');
		expect(etapaDoCampo('desconhecido')).toBeNull();
	});
});
