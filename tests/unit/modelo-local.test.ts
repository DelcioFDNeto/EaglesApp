import { describe, expect, it } from 'vitest';
import {
	MODELOS_LOCAIS,
	avisoDeMemoria,
	nomeCompleto,
	textoDaBaixa,
	textoDoServidor,
	textoDoTeste,
	type Baixa,
	type Servidor
} from '$shared/modelo-local';
import { CATALOGO_PROVEDORES_IA, metadadoProvedorIa } from '$shared/integracoes';
import { configProvedor } from '$server/ia/provedor';
import { salvarConfigIaSchema } from '$server/ia/config';

const GB = 1_000_000_000;
/** A memória se conta em potências de 2, e o sistema já tirou a parte dele. */
const GIB = 2 ** 30;
const servidor = (extra: Partial<Servidor> = {}): Servidor => ({
	processadores: 4,
	memoria: 23.4 * GIB,
	memoriaLivre: 18.4 * GIB,
	discoLivre: 90 * GB,
	...extra
});
const baixa = (extra: Partial<Baixa>): Baixa => ({
	modelo: 'gemma4:e2b',
	etapa: 'baixando',
	baixado: 0,
	total: 0,
	segundosRestantes: null,
	...extra
});

describe('o que a tela diz do modelo local', () => {
	it('a máquina', () => {
		expect(textoDoServidor(servidor())).toBe(
			'4 processadores, 24 GB de memória (18,4 GB livres) e 90 GB livres no disco.'
		);
		expect(textoDoServidor(servidor({ processadores: 1, discoLivre: null }))).toBe(
			'1 processador e 24 GB de memória (18,4 GB livres).'
		);
	});

	it('nome sem versão é a mais recente, como o Ollama guarda', () => {
		expect(nomeCompleto('gemma4:e2b')).toBe('gemma4:e2b');
		expect(nomeCompleto(' mistral ')).toBe('mistral:latest');
		expect(nomeCompleto('')).toBe('');
	});

	it('avisa quando a memória da máquina é pouca para o modelo', () => {
		const [melhor, leve] = MODELOS_LOCAIS;
		expect(avisoDeMemoria(servidor(), melhor.nome)).toBeNull();
		expect(avisoDeMemoria(servidor({ memoria: 11.7 * GIB }), melhor.nome)).toBeNull();
		expect(avisoDeMemoria(servidor({ memoria: 7.7 * GIB }), melhor.nome)).toBe(
			'Este modelo pede um servidor com 12 GB de memória, e este tem 8 GB. Ele pode deixar o app lento ou nem abrir.'
		);
		expect(avisoDeMemoria(servidor({ memoria: 7.7 * GIB }), leve.nome)).toBeNull();
		expect(avisoDeMemoria(servidor({ memoria: 0.9 * GIB }), 'outro:7b')).toBeNull();
		expect(avisoDeMemoria(null, melhor.nome)).toBeNull();
	});

	it.each<[Partial<Baixa>, string]>([
		[{ etapa: 'comecando' }, 'Procurando o modelo…'],
		[{ baixado: 2.1 * GB, total: 7.2 * GB }, '2,1 GB de 7,2 GB (29%)'],
		[
			{ baixado: 2.1 * GB, total: 7.2 * GB, segundosRestantes: 250 },
			'2,1 GB de 7,2 GB (29%), faltam uns 5 minutos'
		],
		[
			{ baixado: 7 * GB, total: 7.2 * GB, segundosRestantes: 20 },
			'7 GB de 7,2 GB (97%), falta menos de 1 minuto'
		],
		[
			{ baixado: 1 * GB, total: 7.2 * GB, segundosRestantes: 9000 },
			'1 GB de 7,2 GB (13%), faltam umas 3 horas'
		],
		[{ etapa: 'conferindo', baixado: GB, total: GB }, 'Conferindo o que baixou…'],
		[{ etapa: 'pronto' }, 'Pronto para usar.'],
		[{ etapa: 'erro', erro: 'Acabou o espaço.' }, 'Acabou o espaço.']
	])('o download %#', (extra, texto) => {
		expect(textoDaBaixa(baixa(extra))).toBe(texto);
	});

	it('o teste conta o tempo de quem pergunta, e a carga à parte', () => {
		expect(
			textoDoTeste({ latenciaMs: 20_400, primeiraMs: 9_300, cargaMs: 8_100, memoria: 3.9 * GIB })
		).toEqual({
			lento: false,
			texto:
				'Respondeu em 12 segundos, com as primeiras palavras em 1,2. Depois de um tempo parado, carregar o modelo leva mais 8. Ele ocupa pelo menos 3,9 GB de memória.'
		});
		expect(
			textoDoTeste({ latenciaMs: 61_000, primeiraMs: 4_000, cargaMs: 0, memoria: null })
		).toEqual({
			lento: true,
			texto:
				'Respondeu em 61 segundos, com as primeiras palavras em 4. É lento para conversar: prefira um modelo mais leve ou outro jeito de responder.'
		});
		expect(textoDoTeste({ latenciaMs: 700, primeiraMs: 300 }).texto).toBe(
			'Respondeu em 1 segundo, com as primeiras palavras em 0,3.'
		);
	});
});

describe('o catálogo', () => {
	it('o modelo local sugerido é o que testamos, e nenhum é da nuvem', () => {
		const meta = metadadoProvedorIa('ollama');
		expect(meta.modeloPadrao).toBe('gemma4:e4b-it-qat');
		expect(meta.modelosSugeridos).toEqual(MODELOS_LOCAIS.map((m) => m.nome));
	});

	it('separa o que fica no servidor do que sai', () => {
		const aqui = CATALOGO_PROVEDORES_IA.filter((p) => !p.sai).map((p) => p.id);
		expect(aqui).toEqual(['deterministico', 'ollama']);
	});

	it('o modelo local tem 2 minutos para dar o próximo sinal; os outros, 30 segundos', () => {
		expect(configProvedor({ IA_PROVEDOR: 'ollama' }).IA_TIMEOUT_MS).toBe(120_000);
		expect(configProvedor({ IA_PROVEDOR: 'gemini' }).IA_TIMEOUT_MS).toBe(30_000);
		expect(configProvedor({ IA_PROVEDOR: 'ollama', IA_TIMEOUT_MS: '45000' }).IA_TIMEOUT_MS).toBe(
			45_000
		);
		expect(salvarConfigIaSchema.parse({ provedor: 'ollama' }).timeoutMs).toBe(120_000);
		expect(salvarConfigIaSchema.parse({ provedor: 'groq' }).timeoutMs).toBe(30_000);
		expect(salvarConfigIaSchema.parse({ provedor: 'ollama', timeoutMs: 60_000 }).timeoutMs).toBe(
			60_000
		);
	});
});
