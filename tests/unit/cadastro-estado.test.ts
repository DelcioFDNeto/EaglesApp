import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	FICHA_VAZIA,
	etapaDoCampo,
	etapasPara,
	paraEnvio,
	salvarRascunho,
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
		expect(etapasPara(ficha(), HOJE)).toHaveLength(10);
		expect(etapasPara(ficha({ nascimento: '2009-06-01' }), HOJE)).toEqual([
			'inicio',
			'voce',
			'contato',
			'revisar'
		]);
		// Sem data ainda: mostra o caminho completo.
		expect(etapasPara(ficha({ nascimento: '' }), HOJE)).toHaveLength(10);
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
		expect(etapaDoCampo('entradaAno')).toBe('chegada');
		expect(etapaDoCampo('entradaOutsideId')).toBe('chegada');
		expect(etapaDoCampo('desconhecido')).toBeNull();
	});

	it('etapa chegada valida edição do Outside ou ano quando o modo foi escolhido', () => {
		expect(validarEtapa('chegada', ficha({ entradaModo: null }), HOJE)).toEqual({});
		expect(
			validarEtapa('chegada', ficha({ entradaModo: 'outside', entradaOutsideId: null }), HOJE)
				.entradaOutsideId
		).toBeDefined();
		expect(
			validarEtapa('chegada', ficha({ entradaModo: 'ano', entradaAno: '' }), HOJE).entradaAno
		).toBeDefined();
		expect(
			validarEtapa('chegada', ficha({ entradaModo: 'ano', entradaAno: '2021' }), HOJE)
		).toEqual({});
		expect(
			validarEtapa('chegada', ficha({ entradaModo: 'sem_outside', entradaAno: '' }), HOJE)
		).toEqual({});

		const corpoOutside = paraEnvio(
			ficha({
				entradaModo: 'outside',
				entradaOutsideId: '00000000-0000-4000-8000-000000000099'
			}),
			HOJE
		) as any;
		expect(corpoOutside).toMatchObject({
			entradaOutsideId: '00000000-0000-4000-8000-000000000099',
			entradaAno: null,
			aindaSemOutside: false
		});

		const corpoSemOutside = paraEnvio(
			ficha({ entradaModo: 'sem_outside', entradaAno: '2026' }),
			HOJE
		) as any;
		expect(corpoSemOutside).toMatchObject({
			entradaOutsideId: null,
			entradaAno: 2026,
			aindaSemOutside: true
		});
	});

	const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

	it('maior: a foto vem logo antes do Draft', () => {
		expect(etapasPara(ficha(), HOJE)).toEqual([
			'inicio',
			'voce',
			'contato',
			'regiao',
			'chegada',
			'agenda',
			'talentos',
			'foto',
			'draft',
			'revisar'
		]);
	});

	it('menor: sem etapa de foto', () => {
		expect(etapasPara(ficha({ nascimento: '2009-06-01' }), HOJE)).not.toContain('foto');
	});

	it('etapa da foto não avança sem foto', () => {
		expect(validarEtapa('foto', ficha({ foto: null }), HOJE)).toEqual({
			foto: 'Envie uma foto sua para continuar.'
		});
		expect(validarEtapa('foto', ficha({ foto: FOTO }), HOJE)).toEqual({});
	});

	it('erro do servidor no campo foto volta para a etapa da foto', () => {
		expect(etapaDoCampo('foto')).toBe('foto');
	});

	it('paraEnvio leva a foto de maior e não a de menor', () => {
		expect((paraEnvio(ficha({ foto: FOTO }), HOJE) as any).foto).toBe(FOTO);
		const menor = paraEnvio(
			ficha({
				nascimento: '2009-06-01',
				responsavelNome: 'Marta',
				responsavelTelefone: '91977770000',
				foto: FOTO
			}),
			HOJE
		);
		expect(menor).not.toHaveProperty('foto');
	});

	describe('rascunho no aparelho', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
		});

		it('rascunho grande demais não quebra', () => {
			const guardado = new Map<string, string>();
			vi.stubGlobal('localStorage', {
				getItem: (k: string) => guardado.get(k) ?? null,
				removeItem: (k: string) => guardado.delete(k),
				setItem: (k: string, v: string) => {
					// Como um aparelho sem espaço: a foto não cabe.
					if (v.includes('data:image')) throw new Error('QuotaExceededError');
					guardado.set(k, v);
				}
			});
			expect(() => salvarRascunho('tk', 'draft', ficha({ foto: FOTO }))).not.toThrow();
			const salvo = JSON.parse(guardado.get('eagles:cadastro:tk')!);
			expect(salvo.etapa).toBe('draft');
			expect(salvo.ficha.nome).toBe('Ana Nogueira');
			expect(salvo.ficha.foto).toBeNull();
		});

		it('sem armazenamento nenhum, segue sem erro', () => {
			vi.stubGlobal('localStorage', {
				getItem: () => null,
				removeItem: () => undefined,
				setItem: () => {
					throw new Error('SecurityError');
				}
			});
			expect(() => salvarRascunho('tk', 'draft', ficha({ foto: FOTO }))).not.toThrow();
		});
	});
});
