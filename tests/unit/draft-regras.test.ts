import { describe, expect, it } from 'vitest';
import {
	MAX_RODADAS,
	NOMES_DAS_TRIBOS,
	convitePara,
	descreverDivisao,
	filtrarElenco,
	linkDoDraft,
	maiorDesnivel,
	moverPessoa,
	naipesDe,
	ordenarElenco,
	rodadasDaRevelacao,
	timeDaPessoa,
	timesDaSessao,
	timesSugeridos,
	trocarPessoas,
	type PerfilDoElenco
} from '../../src/lib/shared/draft';
import {
	ATRIBUTOS_VAZIOS,
	atributosCompletos,
	calcularMediasTime,
	mediaAtributos,
	type AtributosPessoa,
	type TimeDraftCalculado
} from '../../src/lib/shared/atributos';

const notas = (
	fisico: number | null,
	biblico: number | null,
	mental: number | null,
	coordenacaoMotora: number | null
) => ({ fisico, biblico, mental, coordenacaoMotora });

function time(nome: string, membros: Array<[string, number]>): TimeDraftCalculado {
	const lista = membros.map(([id, nota]) => ({
		personId: id,
		nome: id,
		...notas(nota, nota, nota, nota),
		media: nota,
		alturaCm: null,
		pontosFortes: null,
		semAvaliacao: false
	}));
	return { nome, membros: lista, totalMembros: lista.length, medias: calcularMediasTime(lista) };
}

const ids = (t: TimeDraftCalculado) => t.membros.map((m) => m.personId);

describe('naipes: no que a pessoa é boa', () => {
	it('é o eixo mais forte', () => {
		expect(naipesDe(notas(9, 5, 6, 4))).toEqual(['fisico']);
		expect(naipesDe(notas(3, 8, 6, 4))).toEqual(['biblico']);
	});

	it('empate no alto dá os dois, na ordem dos eixos', () => {
		expect(naipesDe(notas(4, 5, 9, 9))).toEqual(['mental', 'coordenacaoMotora']);
	});

	it('parelho nos quatro é Coringa, com até 1 ponto de diferença', () => {
		expect(naipesDe(notas(7, 7, 7, 7))).toEqual(['coringa']);
		expect(naipesDe(notas(7, 8, 7, 8))).toEqual(['coringa']);
		expect(naipesDe(notas(7, 9, 7, 8))).toEqual(['biblico']);
	});

	it('sem as quatro notas não há naipe', () => {
		expect(naipesDe(notas(9, null, 6, 4))).toEqual([]);
		expect(naipesDe(notas(null, null, null, null))).toEqual([]);
	});
});

describe('dividir a turma', () => {
	it('conta quantos ficam em cada time', () => {
		expect(descreverDivisao(24, 4)).toBe('4 times de 6');
		expect(descreverDivisao(23, 4)).toBe('3 times de 6 e 1 de 5');
		expect(descreverDivisao(22, 4)).toBe('2 times de 6 e 2 de 5');
		expect(descreverDivisao(2, 2)).toBe('2 times de 1');
	});

	it('avisa quando falta gente', () => {
		expect(descreverDivisao(3, 4)).toBe('Falta 1 pessoa para 4 times');
		expect(descreverDivisao(0, 2)).toBe('Faltam 2 pessoas para 2 times');
	});

	it('tem nome de tribo para todos os times possíveis, sem repetir', () => {
		expect(NOMES_DAS_TRIBOS).toHaveLength(8);
		expect(new Set(NOMES_DAS_TRIBOS).size).toBe(8);
		expect(NOMES_DAS_TRIBOS[0]).toBe('Judá');
	});
});

describe('ajustar os times na mão', () => {
	const times = [
		time('A', [
			['ana', 8],
			['bia', 6]
		]),
		time('B', [
			['caio', 4],
			['davi', 2]
		])
	];

	it('move uma pessoa e refaz as médias dos dois times', () => {
		const novos = moverPessoa(times, 'ana', 1);
		expect(ids(novos[0]!)).toEqual(['bia']);
		expect(ids(novos[1]!)).toEqual(['ana', 'caio', 'davi']);
		expect(novos[0]!.medias.geral).toBe(6);
		expect(novos[1]!.medias.geral).toBe(4.7);
		expect(novos[1]!.totalMembros).toBe(3);
		// O original não muda: a tela compara o antes e o depois para animar.
		expect(ids(times[0]!)).toEqual(['ana', 'bia']);
	});

	it('mover para o próprio time, ou alguém que não está, não faz nada', () => {
		expect(moverPessoa(times, 'ana', 0)).toBe(times);
		expect(moverPessoa(times, 'zeca', 1)).toBe(times);
		expect(moverPessoa(times, 'ana', 9)).toBe(times);
	});

	it('troca duas pessoas de lugar', () => {
		const novos = trocarPessoas(times, 'ana', 'davi');
		expect(ids(novos[0]!)).toEqual(['bia', 'davi']);
		expect(ids(novos[1]!)).toEqual(['ana', 'caio']);
		expect(novos[0]!.medias.geral).toBe(4);
	});

	it('trocar gente do mesmo time não faz nada', () => {
		expect(trocarPessoas(times, 'ana', 'bia')).toBe(times);
		expect(trocarPessoas(times, 'ana', 'zeca')).toBe(times);
	});

	it('diz onde está o maior desnível, e entre quem', () => {
		const a = time('A', [['ana', 8]]);
		const b = time('B', [['bia', 6]]);
		b.medias = { ...b.medias, biblico: 3 };
		expect(maiorDesnivel([a, b])).toEqual({
			eixo: 'biblico',
			diferenca: 5,
			maior: 'A',
			menor: 'B'
		});
	});

	it('sem notas, não há desnível para dizer', () => {
		const vazio = time('A', []);
		expect(maiorDesnivel([vazio, time('B', [])])).toBeNull();
		expect(maiorDesnivel([time('A', [['ana', 5]]), time('B', [['bia', 5]])])).toBeNull();
	});
});

describe('a revelação', () => {
	const grande = (n: number, letra: string) =>
		Array.from({ length: n }, (_, i) => ({ personId: `${letra}${i}`, nome: `${letra}${i}` }));

	it('mostra todo mundo uma vez, cada um no seu time', () => {
		const times = [grande(6, 'a'), grande(5, 'b'), grande(6, 'c')];
		const rodadas = rodadasDaRevelacao(times, 'sessao-1');
		times.forEach((membros, t) => {
			const vistos = rodadas.flatMap((r) => r[t]!.map((m) => m.personId));
			expect(vistos.sort()).toEqual(membros.map((m) => m.personId).sort());
		});
	});

	it('termina com uma carta em cada mesa, mesmo com times de tamanhos diferentes', () => {
		const rodadas = rodadasDaRevelacao([grande(6, 'a'), grande(4, 'b')], 'x');
		expect(rodadas.at(-1)!.map((mesa) => mesa.length)).toEqual([1, 1]);
		// Quem tem menos gente começa depois, para os dois acabarem juntos.
		expect(rodadas[0]![1]).toHaveLength(0);
	});

	it('a ordem é a mesma para todos que abrem o mesmo Draft, e muda de um Draft para outro', () => {
		const times = [grande(8, 'a'), grande(8, 'b')];
		expect(rodadasDaRevelacao(times, 'um')).toEqual(rodadasDaRevelacao(times, 'um'));
		expect(rodadasDaRevelacao(times, 'um')).not.toEqual(rodadasDaRevelacao(times, 'dois'));
	});

	it('a carta de quem assiste fica para o fim', () => {
		const times = [grande(7, 'a'), grande(7, 'b')];
		for (const eu of ['a0', 'a3', 'b6']) {
			const ultima = rodadasDaRevelacao(times, 'x', eu).at(-1)!;
			expect(ultima.flat().map((m) => m.personId)).toContain(eu);
		}
	});

	it('time grande não vira uma espera: junta cartas por rodada', () => {
		const rodadas = rodadasDaRevelacao([grande(40, 'a'), grande(40, 'b')], 'x', 'a5');
		expect(rodadas).toHaveLength(MAX_RODADAS);
		expect(rodadas.at(-1)!.map((mesa) => mesa.length)).toEqual([1, 1]);
		expect(rodadas.flatMap((r) => r[0]!)).toHaveLength(40);
	});

	it('time vazio não quebra', () => {
		expect(rodadasDaRevelacao([[], grande(1, 'b')], 'x')).toEqual([
			[[], [{ personId: 'b0', nome: 'b0' }]]
		]);
		expect(rodadasDaRevelacao([[], []], 'x')).toEqual([]);
	});

	it('acha o time de alguém', () => {
		const times = [
			{ nome: 'Judá', membros: grande(2, 'a') },
			{ nome: 'Levi', membros: grande(2, 'b') }
		];
		expect(timeDaPessoa(times, 'b1')).toBe(1);
		expect(timeDaPessoa(times, 'zz')).toBe(-1);
		expect(timeDaPessoa(times, null)).toBe(-1);
	});
});

describe('convidar para a revelação', () => {
	it('leva o link e não diz os times', () => {
		const link = linkDoDraft('https://app.exemplo', 'abc');
		expect(link).toBe('https://app.exemplo/draft?draft=abc');
		const texto = convitePara('Gincana de Maio', link);
		expect(texto).toContain('*Gincana de Maio*');
		expect(texto).toContain(link);
	});
});

describe('elenco', () => {
	const atributos = (n: ReturnType<typeof notas>, extra: Partial<AtributosPessoa> = {}) => ({
		...ATRIBUTOS_VAZIOS,
		...n,
		media: mediaAtributos(n),
		completo: atributosCompletos(n),
		...extra
	});
	const perfil = (p: Partial<PerfilDoElenco> & { nome: string }): PerfilDoElenco => ({
		id: p.nome,
		apelido: null,
		ehMembro: true,
		grupo: null,
		atributos: ATRIBUTOS_VAZIOS,
		...p
	});
	const ana = perfil({
		nome: 'Ána Fulana',
		grupo: { id: 'g1', nome: 'Um' },
		atributos: atributos(notas(9, 5, 5, 5), { pontosFortes: 'Memória bíblica' })
	});
	const beto = perfil({ nome: 'Beto', apelido: 'Tigrão', atributos: atributos(notas(5, 9, 5, 9)) });
	const caio = perfil({ nome: 'Caio', atributos: atributos(notas(7, 7, 7, 7)) });
	const visita = perfil({ nome: 'Dora', ehMembro: false });
	const todos = [visita, caio, beto, ana];
	const base = { busca: '', grupo: 'todos', soMembros: false, naipe: 'todos' } as const;
	const nomes = (lista: PerfilDoElenco[]) => lista.map((p) => p.nome);

	it('acha pelo nome, pelo apelido e pelo ponto forte, sem acento', () => {
		expect(nomes(filtrarElenco(todos, { ...base, busca: ' ana ' }))).toEqual(['Ána Fulana']);
		expect(nomes(filtrarElenco(todos, { ...base, busca: 'tigrao' }))).toEqual(['Beto']);
		expect(nomes(filtrarElenco(todos, { ...base, busca: 'memoria' }))).toEqual(['Ána Fulana']);
	});

	it('filtra por subgrupo, por membro e por naipe (com empate, vale nos dois)', () => {
		expect(nomes(filtrarElenco(todos, { ...base, grupo: 'g1' }))).toEqual(['Ána Fulana']);
		expect(nomes(filtrarElenco(todos, { ...base, grupo: 'sem' }))).toEqual([
			'Dora',
			'Caio',
			'Beto'
		]);
		expect(nomes(filtrarElenco(todos, { ...base, soMembros: true }))).not.toContain('Dora');
		expect(nomes(filtrarElenco(todos, { ...base, naipe: 'coordenacaoMotora' }))).toEqual(['Beto']);
		expect(nomes(filtrarElenco(todos, { ...base, naipe: 'coringa' }))).toEqual(['Caio']);
		expect(nomes(filtrarElenco(todos, { ...base, naipe: 'sem' }))).toEqual(['Dora']);
	});

	it('ordena pelo nome, pela média ou por um eixo, com quem não tem nota no fim', () => {
		expect(nomes(ordenarElenco(todos, 'nome'))).toEqual(['Ána Fulana', 'Beto', 'Caio', 'Dora']);
		expect(nomes(ordenarElenco(todos, 'biblico'))[0]).toBe('Beto');
		expect(nomes(ordenarElenco(todos, 'media')).at(-1)).toBe('Dora');
		// A lista recebida não muda.
		expect(nomes(todos)[0]).toBe('Dora');
	});
});

describe('Draft salvo: as notas são as de hoje', () => {
	it('monta os times com o nome e as notas do elenco, e aguenta quem já saiu', () => {
		const perfis = [
			{
				id: 'ana',
				nome: 'Ana Nova',
				atributos: {
					...ATRIBUTOS_VAZIOS,
					...notas(8, 8, 8, 8),
					media: 8,
					completo: true,
					alturaCm: 170
				}
			}
		];
		const [t] = timesDaSessao(
			[
				{
					nome: 'Judá',
					membros: [
						{ personId: 'ana', nome: 'Ana Antiga' },
						{ personId: 'saiu', nome: 'Quem Saiu' }
					]
				}
			],
			new Map(perfis.map((p) => [p.id, p]))
		);
		expect(t!.membros.map((m) => m.nome)).toEqual(['Ana Nova', 'Quem Saiu']);
		expect(t!.membros[1]!.semAvaliacao).toBe(true);
		expect(t!.medias.geral).toBe(8);
		expect(t!.totalMembros).toBe(2);
	});
});

describe('quantos times sugerir', () => {
	it('mira em times de seis, sem sair do que o Draft aceita', () => {
		expect([0, 2, 5, 8, 12, 17, 23, 36, 48, 80].map(timesSugeridos)).toEqual([
			2, 2, 2, 2, 2, 3, 4, 6, 8, 8
		]);
	});
});
