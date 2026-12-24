import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * O fluxo que o n8n importa para vigiar o app (DEPLOY.md, "Vigia"). Aqui roda o código do bloco que
 * decide quando avisar; o fluxo inteiro foi provado no n8n 1.60.1 e no 3.7.5.
 */
const fluxo = JSON.parse(readFileSync('deploy/n8n/vigia.json', 'utf8')) as {
	nodes: Array<{ name: string; type: string; parameters: Record<string, unknown> }>;
	connections: Record<string, { main: Array<Array<{ node: string }>> }>;
};
const bloco = (nome: string) => fluxo.nodes.find((n) => n.name === nome)!;

type Aviso = { assunto: string; texto: string };
/** Um vigia novo, com a memória dele: cada chamada é uma conferida, 5 minutos depois da outra. */
function vigia() {
	const memoria = {};
	const rodar = new Function(
		'$getWorkflowStaticData',
		'$input',
		bloco('Ver o que mudou').parameters.jsCode as string
	) as (memoria: () => object, entrada: object) => Array<{ json: Aviso }>;
	return (json: object): Aviso[] =>
		rodar(() => memoria, { first: () => ({ json }) }).map((x) => x.json);
}
const assuntos = (avisos: Aviso[]) => avisos.map((a) => a.assunto);

const bem = { statusCode: 200, body: { status: 'ok', banco: true, latenciaMs: 2, ia: true } };
const semModelo = { statusCode: 200, body: { ...bem.body, ia: false } };
const semBanco = { statusCode: 503, body: { status: 'degradado', banco: false } };
const semResposta = { error: { message: 'connect ECONNREFUSED' } };

describe('o vigia do n8n', () => {
	it('não diz nada enquanto está tudo de pé', () => {
		const conferir = vigia();
		expect([...conferir(bem), ...conferir(bem), ...conferir(bem)]).toEqual([]);
	});

	it('uma falha só não vale: um deploy no meio não gera aviso', () => {
		const conferir = vigia();
		expect(conferir(semResposta)).toEqual([]);
		expect(conferir(bem)).toEqual([]);
		expect(conferir(semResposta)).toEqual([]);
	});

	it('avisa uma vez que caiu, com o motivo, e uma vez que voltou', () => {
		const conferir = vigia();
		conferir(semResposta);
		const [caiu, ...resto] = conferir(semResposta);
		expect(resto).toEqual([]);
		expect(caiu!.assunto).toBe('Eagles App fora do ar');
		expect(caiu!.texto).toContain('Nada respondeu no endereço da API (connect ECONNREFUSED).');
		expect(caiu!.texto).toMatch(/Primeira falha: \d\d\/\d\d, \d\d:\d\d, horário de Brasília\./);
		expect([...conferir(semResposta), ...conferir(semBanco)]).toEqual([]);
		expect(assuntos(conferir(bem))).toEqual(['Eagles App voltou']);
		expect(conferir(bem)).toEqual([]);
	});

	it.each([
		[semBanco, 'A API está no ar, mas o banco de dados não respondeu.'],
		[{ statusCode: 502, body: '<html></html>' }, 'O endereço da API respondeu com o código 502.'],
		[{ statusCode: 200, body: '<html></html>' }, 'O endereço da API respondeu com o código 200.'],
		[{ error: 'timeout of 20000ms exceeded' }, '(timeout of 20000ms exceeded)'],
		[{}, 'Nada respondeu no endereço da API.']
	])('motivo %#', (resposta, texto) => {
		const conferir = vigia();
		conferir(resposta);
		expect(conferir(resposta)[0]!.texto).toContain(texto);
	});

	it('o modelo tem aviso próprio, e sem o app ninguém sabe dele', () => {
		const conferir = vigia();
		conferir(semModelo);
		expect(assuntos(conferir(semModelo))).toEqual(['Assistente sem o modelo do servidor']);
		// O app cai junto: o modelo fica como estava, sem "voltou" nem segundo aviso.
		conferir(semResposta);
		expect(assuntos(conferir(semResposta))).toEqual(['Eagles App fora do ar']);
		expect(assuntos(conferir(bem))).toEqual(['Eagles App voltou', 'Assistente completo de novo']);
	});

	it('assistente que não usa o modelo do servidor não é vigiado, nem a API anterior', () => {
		const conferir = vigia();
		const { ia: _, ...antiga } = bem.body;
		for (const body of [{ ...antiga, ia: null }, { ...antiga, ia: null }, antiga, antiga]) {
			expect(conferir({ statusCode: 200, body })).toEqual([]);
		}
	});

	it('pergunta no endereço da produção e não leva senha, conta nem endereço de ninguém', () => {
		const api = readFileSync('.env.production', 'utf8').match(/^PUBLIC_API_URL="?([^"\n]+)/m)![1];
		expect(bloco('Perguntar ao app').parameters.url).toBe(`${api}/api/health?ia=1`);
		expect(JSON.stringify(fluxo)).not.toContain('credentials');
		const { fromEmail, toEmail } = bloco('Avisar por e-mail').parameters;
		expect([fromEmail, toEmail]).toEqual(['troque@exemplo.com', 'troque@exemplo.com']);
	});

	it('os blocos estão ligados até o e-mail', () => {
		const caminho = ['A cada 5 minutos'];
		for (;;) {
			const proximo = fluxo.connections[caminho.at(-1)!]?.main[0]?.[0]?.node;
			if (!proximo) break;
			caminho.push(proximo);
		}
		expect(caminho).toEqual([
			'A cada 5 minutos',
			'Perguntar ao app',
			'Ver o que mudou',
			'Avisar por e-mail'
		]);
	});
});
