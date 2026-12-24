import { afterEach, describe, expect, it, vi } from 'vitest';
import { fichaSchema } from '../../src/lib/server/cadastro/ficha';
import {
	FICHA_VAZIA,
	PARTES,
	chamarPor,
	errosQueRestam,
	campoNaTela,
	etapaDoCampo,
	etapaVazia,
	etapasPara,
	lerEnviada,
	lerRascunho,
	marcarEnviada,
	paraEnvio,
	perguntaQuemConvidou,
	podePular,
	primeiraPendente,
	salvarRascunho,
	tituloDa,
	trilhaDe,
	validarEtapa,
	type Etapa,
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
		expect(etapasPara(ficha(), HOJE)).toHaveLength(11);
		expect(etapasPara(ficha({ nascimento: '2009-06-01' }), HOJE)).toEqual([
			'inicio',
			'voce',
			'contato',
			'revisar'
		]);
		// Sem data ainda: mostra o caminho completo.
		expect(etapasPara(ficha({ nascimento: '' }), HOJE)).toHaveLength(11);
	});

	it('valida cada etapa com as mesmas mensagens do servidor', () => {
		expect(validarEtapa('voce', ficha({ nome: 'Ana' }), HOJE).nome).toBeDefined();
		expect(validarEtapa('voce', ficha({ nascimento: '2012-01-01' }), HOJE).nascimento).toContain(
			'16 anos'
		);
		expect(validarEtapa('contato', ficha({ telefone: '123' }), HOJE).telefone).toBeDefined();
		expect(validarEtapa('contato', ficha({ email: 'x@' }), HOJE).email).toBeDefined();
		expect(validarEtapa('regiao', ficha({ cep: '1234' }), HOJE).cep).toBeDefined();
		expect(validarEtapa('medidas', ficha({ alturaCm: '0,90' }), HOJE).alturaCm).toBeDefined();
		expect(validarEtapa('medidas', ficha({ pesoKg: '61,5' }), HOJE)).toEqual({});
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

	it('todo campo que o servidor confere tem uma etapa, e a mensagem aparece nela', () => {
		// As chaves de `fichaSchema`: um campo novo sem etapa deixaria o erro sem lugar.
		for (const campo of Object.keys(fichaSchema.shape).filter((c) => c !== 'site')) {
			expect(etapaDoCampo(campo), campo).not.toBeNull();
		}
		expect(etapaDoCampo('draft')).toBe('medidas');
		expect(etapaDoCampo('talentos')).toBe('talentos');
		expect(etapaDoCampo('dias')).toBe('agenda');

		// Com campo na tela, embaixo dele; sem, num aviso no alto da etapa ("envio").
		expect(campoNaTela('responsavel')).toBe('responsavelNome');
		expect(campoNaTela('cep')).toBe('cep');
		expect(campoNaTela('entradaOutsideId')).toBe('entradaOutsideId');
		expect(campoNaTela('draft')).toBe('envio');
		expect(campoNaTela('talentos')).toBe('envio');
	});

	it('altura em metros ou em centímetros vai em centímetros; a mensagem mostra como escrever', () => {
		expect(validarEtapa('medidas', ficha({ alturaCm: '1,75' }), HOJE)).toEqual({});
		expect((paraEnvio(ficha({ alturaCm: '1,75' }), HOJE) as any).draft.alturaCm).toBe(175);
		expect(validarEtapa('medidas', ficha({ alturaCm: '7,5' }), HOJE).alturaCm).toContain('1,75');
		expect(validarEtapa('medidas', ficha({ pesoKg: '7' }), HOJE).pesoKg).toContain('72,5');
	});

	it('data: diz o que falta, sem acusar de vazia a data pela metade', () => {
		const erro = (nascimento: string) =>
			validarEtapa('voce', ficha({ nascimento }), HOJE).nascimento;
		expect(erro('')).toBe('Informe sua data de nascimento.');
		expect(erro('10/05')).toBe('Escreva dia, mês e ano com 4 números, como 10/05/2002.');
		expect(erro('10/05/02')).toBe('Escreva dia, mês e ano com 4 números, como 10/05/2002.');
		expect(erro('2000-02-31')).toBe('Esse dia não existe. Confira o dia e o mês.');
		expect(erro('2030-01-01')).toBe('Essa data ainda não chegou. Confira o ano.');
		expect(erro('1800-01-01')).toBe('Confira o ano.');
	});

	describe('quando entrou nos Eagles', () => {
		const chegada = (extra: Partial<Ficha>) => validarEtapa('chegada', ficha(extra), HOJE);
		const corpo = (extra: Partial<Ficha>) => {
			const { entradaAno, entradaOutsideId, aindaSemOutside } = paraEnvio(
				ficha(extra),
				HOJE
			) as any;
			return { entradaAno, entradaOutsideId, aindaSemOutside };
		};
		const EDICAO = '00000000-0000-4000-8000-000000000099';

		it('sem resposta, não pede nada e não manda nada', () => {
			expect(chegada({ entradaQuando: null })).toEqual({});
			expect(corpo({ entradaQuando: null })).toEqual({
				entradaAno: null,
				entradaOutsideId: null,
				aindaSemOutside: null
			});
		});

		it('"Estou chegando agora" guarda o ano atual, sem perguntar', () => {
			expect(chegada({ entradaQuando: 'agora' })).toEqual({});
			expect(corpo({ entradaQuando: 'agora' })).toEqual({
				entradaAno: 2026,
				entradaOutsideId: null,
				aindaSemOutside: false
			});
			expect(corpo({ entradaQuando: 'agora', semOutside: true }).aindaSemOutside).toBe(true);
		});

		it('"Por uma edição do Outside" pede a edição e guarda só ela', () => {
			expect(chegada({ entradaQuando: 'outside' }).entradaOutsideId).toBeDefined();
			expect(
				corpo({
					entradaQuando: 'outside',
					entradaOutsideId: EDICAO,
					entradaAno: '2021',
					semOutside: true
				})
			).toEqual({ entradaAno: null, entradaOutsideId: EDICAO, aindaSemOutside: false });
		});

		it('"Em outro momento" pede o ano', () => {
			expect(chegada({ entradaQuando: 'antes' }).entradaAno).toBeDefined();
			expect(chegada({ entradaQuando: 'antes', entradaAno: '1999' }).entradaAno).toBeDefined();
			expect(chegada({ entradaQuando: 'antes', entradaAno: '2021' })).toEqual({});
			expect(corpo({ entradaQuando: 'antes', entradaAno: '2021', semOutside: true })).toEqual({
				entradaAno: 2021,
				entradaOutsideId: null,
				aindaSemOutside: true
			});
		});
	});

	it('"Quem te convidou?" aparece com a resposta, menos para quem veio pelas redes', () => {
		const convidadoPor = 'Beltrano';
		for (const comoConheceu of ['amigo', 'igreja', 'evento', 'outro']) {
			expect(perguntaQuemConvidou(ficha({ comoConheceu })), comoConheceu).toBe(true);
			expect(paraEnvio(ficha({ comoConheceu, convidadoPor }), HOJE)).toMatchObject({
				convidadoPor
			});
		}
		expect(perguntaQuemConvidou(ficha({ comoConheceu: null }))).toBe(false);
		// Trocou para "redes" depois de escrever: o nome some da tela e não vai.
		expect(perguntaQuemConvidou(ficha({ comoConheceu: 'redes', convidadoPor }))).toBe(false);
		expect(paraEnvio(ficha({ comoConheceu: 'redes', convidadoPor }), HOJE)).toMatchObject({
			convidadoPor: null
		});
		// Rascunho antigo, com o nome escrito sem a outra resposta: continua à vista.
		expect(perguntaQuemConvidou(ficha({ comoConheceu: null, convidadoPor }))).toBe(true);
	});

	const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

	it('maior: a foto vem logo antes dos dados do Draft', () => {
		expect(etapasPara(ficha(), HOJE)).toEqual([
			'inicio',
			'voce',
			'contato',
			'regiao',
			'chegada',
			'agenda',
			'talentos',
			'foto',
			'medidas',
			'avaliacao',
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
			expect(() => salvarRascunho('tk', 'medidas', ficha({ foto: FOTO }))).not.toThrow();
			const salvo = JSON.parse(guardado.get('eagles:cadastro:tk')!);
			expect(salvo.etapa).toBe('medidas');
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
			expect(() => salvarRascunho('tk', 'medidas', ficha({ foto: FOTO }))).not.toThrow();
		});

		it('rascunho da versão anterior abre na etapa certa, sem perder a resposta', () => {
			const antigo = (etapa: string, extra: Record<string, unknown>) => {
				const { entradaQuando: _q, semOutside: _s, ...velha } = ficha();
				vi.stubGlobal('localStorage', {
					getItem: () =>
						JSON.stringify({ etapa, ficha: { ...velha, ...extra }, salvoEm: Date.now() }),
					removeItem: () => undefined
				});
				return lerRascunho('tk')!;
			};
			expect(antigo('draft', { entradaModo: null }).etapa).toBe('medidas');
			expect(antigo('agenda', { entradaModo: 'ano', entradaAno: '2021' }).ficha).toMatchObject({
				entradaQuando: 'antes',
				entradaAno: '2021',
				semOutside: false
			});
			expect(
				antigo('agenda', { entradaModo: 'sem_outside', entradaAno: '2024' }).ficha
			).toMatchObject({ entradaQuando: 'antes', entradaAno: '2024', semOutside: true });
			expect(
				antigo('agenda', { entradaModo: 'outside', entradaOutsideId: 'x' }).ficha
			).toMatchObject({ entradaQuando: 'outside', entradaOutsideId: 'x', semOutside: false });
			expect(antigo('agenda', { entradaModo: null }).ficha.entradaQuando).toBeNull();
		});
	});

	describe('ficha já enviada', () => {
		afterEach(() => {
			vi.unstubAllGlobals();
		});

		const DIA = 24 * 60 * 60 * 1000;

		it('o aparelho guarda só a data, por 30 dias, e por link', () => {
			const guardado = new Map<string, string>();
			vi.stubGlobal('localStorage', {
				getItem: (k: string) => guardado.get(k) ?? null,
				removeItem: (k: string) => guardado.delete(k),
				setItem: (k: string, v: string) => guardado.set(k, v)
			});
			expect(lerEnviada('tk', HOJE)).toBeNull();
			marcarEnviada('tk', HOJE);
			expect([...guardado.values()]).toEqual([String(HOJE.getTime())]);
			expect(lerEnviada('tk', new Date(HOJE.getTime() + 29 * DIA))).toEqual(HOJE);
			expect(lerEnviada('outro', HOJE)).toBeNull();
			expect(lerEnviada('tk', new Date(HOJE.getTime() + 31 * DIA))).toBeNull();
			expect(guardado.size).toBe(0);
		});

		it('sem armazenamento, segue sem erro', () => {
			vi.stubGlobal('localStorage', {
				getItem: () => {
					throw new Error('SecurityError');
				},
				setItem: () => {
					throw new Error('SecurityError');
				}
			});
			expect(() => marcarEnviada('tk')).not.toThrow();
			expect(lerEnviada('tk')).toBeNull();
		});
	});
});

describe('três partes, nenhuma etapa a menos', () => {
	const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

	it('toda etapa do adulto está numa parte, na ordem', () => {
		expect(PARTES.map((p) => p.rotulo)).toEqual(['Você', 'Na equipe', 'Sua carta']);
		expect(['inicio', ...PARTES.flatMap((p) => p.etapas), 'revisar']).toEqual(
			etapasPara(ficha(), HOJE)
		);
	});

	it('a trilha diz a parte, a etapa e o quanto já foi', () => {
		expect(trilhaDe('contato', ficha(), HOJE)).toEqual({
			partes: [
				{ rotulo: 'Você', fracao: 1 / 3 },
				{ rotulo: 'Na equipe', fracao: 0 },
				{ rotulo: 'Sua carta', fracao: 0 }
			],
			feitas: 1,
			total: 9,
			prontas: 0,
			texto: 'Você · 2 de 3'
		});
		expect(trilhaDe('chegada', ficha(), HOJE)).toMatchObject({
			partes: [{ fracao: 1 }, { fracao: 0 }, { fracao: 0 }],
			prontas: 1,
			texto: 'Na equipe · 1 de 3'
		});
		expect(trilhaDe('revisar', ficha(), HOJE)).toMatchObject({
			partes: [{ fracao: 1 }, { fracao: 1 }, { fracao: 1 }],
			feitas: 9,
			prontas: 3,
			texto: 'Conferir e enviar'
		});
	});

	it('16 e 17 anos: uma parte só, com duas etapas', () => {
		const menor = ficha({ nascimento: '2009-06-01' });
		expect(trilhaDe('contato', menor, HOJE)).toEqual({
			partes: [{ rotulo: 'Você', fracao: 1 / 2 }],
			feitas: 1,
			total: 2,
			prontas: 0,
			texto: 'Você · 2 de 2'
		});
		expect(trilhaDe('revisar', menor, HOJE).partes).toEqual([{ rotulo: 'Você', fracao: 1 }]);
	});

	it('só dá para pular o que é opcional, e só enquanto está vazio', () => {
		const vazia = structuredClone(FICHA_VAZIA);
		const pulaveis = etapasPara(vazia, HOJE).filter((e) => podePular(e, vazia));
		expect(pulaveis).toEqual(['chegada', 'agenda', 'talentos', 'medidas', 'avaliacao']);

		const comResposta: Array<[Etapa, Partial<Ficha>]> = [
			['chegada', { comoConheceu: 'igreja' }],
			['chegada', { convidadoPor: 'Beltrano' }],
			['chegada', { entradaQuando: 'agora' }],
			['agenda', { dias: ['qua'] }],
			['agenda', { turnos: ['noite'] }],
			['agenda', { temConducao: false }],
			['talentos', { talentos: ['musica'] }],
			['medidas', { alturaCm: '1,7' }],
			['medidas', { pesoKg: '70' }],
			['medidas', { lateralidade: 'destro' }],
			['medidas', { tamanhoCamiseta: 'M' }],
			['avaliacao', { pontosFortes: 'Corrida' }],
			['avaliacao', { auto: { fisico: 0, biblico: null, mental: null, coordenacaoMotora: null } }]
		];
		for (const [etapa, extra] of comResposta) {
			expect(etapaVazia(etapa, ficha(extra)), JSON.stringify(extra)).toBe(false);
			expect(podePular(etapa, ficha(extra))).toBe(false);
		}
	});

	it('a primeira etapa que ainda falta: leva direto ao que impede o envio', () => {
		expect(primeiraPendente(ficha({ foto: FOTO }), HOJE)).toBeNull();
		expect(primeiraPendente(ficha(), HOJE)).toBe('foto');
		expect(primeiraPendente(ficha({ cep: '', foto: FOTO }), HOJE)).toBe('regiao');
		// Quem corrige a data e passa de menor para maior ainda deve celular, CEP e foto.
		expect(primeiraPendente(ficha({ telefone: '', cep: '' }), HOJE)).toBe('contato');
		// A autorização não é uma etapa: fica na própria conferência.
		expect(primeiraPendente(ficha({ foto: FOTO, aceite: false }), HOJE)).toBeNull();
	});
});

describe('o erro some quando o campo fica certo', () => {
	const antes = ficha({ nome: 'Fulano', telefone: '(91) 9' });

	it('tira só o que foi corrigido', () => {
		const erros = validarEtapa('voce', { ...antes, nascimento: '' }, HOJE);
		expect(Object.keys(erros)).toEqual(['nome', 'nascimento']);
		const depois = { ...antes, nome: 'Fulano de Tal', nascimento: '' };
		expect(errosQueRestam(erros, { ...antes, nascimento: '' }, depois, 'voce', HOJE)).toEqual({
			nascimento: erros.nascimento
		});
	});

	it('enquanto continua errado, a mensagem diz o que falta agora, e não aparece outra', () => {
		const erros = { nascimento: 'Informe sua data de nascimento.' };
		const vazia = { ...antes, nascimento: '' };
		const com = (nascimento: string) =>
			errosQueRestam(erros, vazia, { ...antes, nascimento }, 'voce', HOJE);
		// O nome também está incompleto, mas ninguém apontou ainda.
		expect(com('10/0')).toEqual({
			nascimento: 'Escreva dia, mês e ano com 4 números, como 10/05/2002.'
		});
		expect(com('1999-02-31')).toEqual({
			nascimento: 'Esse dia não existe. Confira o dia e o mês.'
		});
		// Mexeu em outro campo: nada muda, nem o objeto.
		expect(errosQueRestam(erros, vazia, { ...vazia, apelido: 'Fu' }, 'voce', HOJE)).toBe(erros);
	});

	it('erro que veio de fora (servidor, CEP que não existe) fica até a pessoa mexer no campo', () => {
		const comCep = ficha({ cep: '99999-999' });
		const erros = { cep: 'Não encontramos esse CEP. Confira os números.' };
		expect(errosQueRestam(erros, comCep, { ...comCep, nome: 'Outro Nome' }, 'regiao', HOJE)).toBe(
			erros
		);
		expect(errosQueRestam(erros, comCep, { ...comCep, cep: '99999-99' }, 'regiao', HOJE)).toEqual({
			cep: 'Informe um CEP com 8 números.'
		});
		expect(errosQueRestam(erros, comCep, { ...comCep, cep: '66035-140' }, 'regiao', HOJE)).toEqual(
			{}
		);
	});

	it('entrada na equipe: trocar a resposta tira o pedido da edição ou do ano', () => {
		const outside = ficha({ entradaQuando: 'outside' });
		const erros = validarEtapa('chegada', outside, HOJE);
		expect(
			errosQueRestam(erros, outside, { ...outside, entradaQuando: 'agora' }, 'chegada', HOJE)
		).toEqual({});
	});
});

describe('como a ficha fala com a pessoa', () => {
	it('chama pelo apelido ou pelo primeiro nome, com maiúscula', () => {
		expect(chamarPor(ficha({ nome: 'Fulano de Tal' }))).toBe('Fulano');
		expect(chamarPor(ficha({ nome: 'Fulano de Tal', apelido: ' Fu ' }))).toBe('Fu');
		expect(chamarPor(ficha({ nome: 'fulano de tal' }))).toBe('Fulano');
		expect(chamarPor(ficha({ nome: 'FULANO DE TAL' }))).toBe('Fulano');
		expect(chamarPor(ficha({ nome: 'João Pedro', apelido: 'JP' }))).toBe('JP');
		// Apelido comprido demais para um título: volta ao primeiro nome.
		expect(
			chamarPor(ficha({ nome: 'Fulano de Tal', apelido: 'O Fulano da banda de quarta' }))
		).toBe('Fulano');
		expect(chamarPor(ficha({ nome: '' }))).toBe('');
	});

	it('títulos: pergunta pelo nome, e o do responsável para 16 e 17 anos', () => {
		expect(tituloDa('contato', ficha({ nome: 'Fulano de Tal' }), HOJE)).toBe(
			'Fulano, qual é o seu celular?'
		);
		expect(tituloDa('contato', ficha({ nome: '' }), HOJE)).toBe('Qual é o seu celular?');
		expect(tituloDa('contato', ficha({ nascimento: '2009-06-01' }), HOJE)).toBe(
			'Quem é o seu responsável?'
		);
		for (const e of etapasPara(ficha(), HOJE)) {
			expect(tituloDa(e, ficha(), HOJE).length, e).toBeGreaterThan(5);
			expect(tituloDa(e, ficha(), HOJE), e).not.toMatch(/[—–]/);
		}
	});
});
