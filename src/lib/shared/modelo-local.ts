/**
 * O modelo que roda no nosso servidor (Ollama), do jeito que a tela Configurar IA mostra: a máquina,
 * o download e o teste. Tamanhos em bytes.
 */

export type Servidor = {
	processadores: number;
	memoria: number;
	memoriaLivre: number;
	/** `null`: não deu para saber. */
	discoLivre: number | null;
};

export type Baixa = {
	modelo: string;
	etapa: 'comecando' | 'baixando' | 'conferindo' | 'pronto' | 'erro';
	baixado: number;
	/** 0 até o Ollama dizer. */
	total: number;
	segundosRestantes: number | null;
	erro?: string;
};

export type SituacaoLocal = {
	ok: boolean;
	erro?: string;
	versao: string | null;
	/** Os baixados que conversam. */
	modelos: Array<{ nome: string; tamanho: number; ouve?: true }>;
	/** `null`: o modelo roda em outra máquina. */
	servidor: Servidor | null;
	baixa: Baixa | null;
};

/**
 * Os que testamos, com as perguntas da equipe e com fatos da Bíblia de resposta conhecida. Os outros
 * servem também, sem garantia. `qat`: a versão feita para perder pouco ao encolher.
 */
export const MODELOS_LOCAIS = [
	{
		nome: 'gemma4:e4b-it-qat',
		resumo: 'Recomendado: foi o que menos errou nos nossos testes, principalmente sobre a Bíblia.',
		download: '6,1 GB',
		memoriaDoServidor: 12
	},
	{
		nome: 'gemma4:e2b-it-qat',
		resumo: 'Mais leve, responde na metade do tempo. Erra mais fatos da Bíblia.',
		download: '4,3 GB',
		memoriaDoServidor: 8
	}
] as const;

/** O Ollama guarda sem versão como `latest`. */
export const nomeCompleto = (modelo: string) =>
	/:|^$/.test(modelo.trim()) ? modelo.trim() : `${modelo.trim()}:latest`;

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const gb = (bytes: number) => `${numero.format(bytes / 1e9)} GB`;

/** A memória se conta em potências de 2: a máquina "de 24 GB" mostra 23,4, sem a parte do sistema. */
const GIB = 2 ** 30;
const memoriaDaMaquina = (bytes: number) => Math.ceil(bytes / GIB);
const memoria = (bytes: number) => `${numero.format(bytes / GIB)} GB`;

export function textoDoServidor(s: Servidor): string {
	const cpu = `${s.processadores} ${s.processadores === 1 ? 'processador' : 'processadores'}`;
	const ram = `${memoriaDaMaquina(s.memoria)} GB de memória (${memoria(s.memoriaLivre)} livres)`;
	return s.discoLivre === null
		? `${cpu} e ${ram}.`
		: `${cpu}, ${ram} e ${gb(s.discoLivre)} livres no disco.`;
}

export function avisoDeMemoria(s: Servidor | null, modelo: string): string | null {
	const pede = MODELOS_LOCAIS.find((m) => m.nome === modelo)?.memoriaDoServidor;
	if (!s || !pede || memoriaDaMaquina(s.memoria) >= pede) return null;
	return `Este modelo pede um servidor com ${pede} GB de memória, e este tem ${memoriaDaMaquina(s.memoria)} GB. Ele pode deixar o app lento ou nem abrir.`;
}

function faltam(segundos: number): string {
	const minutos = Math.ceil(segundos / 60);
	if (minutos <= 1) return 'falta menos de 1 minuto';
	if (minutos < 90) return `faltam uns ${minutos} minutos`;
	return `faltam umas ${Math.round(minutos / 60)} horas`;
}

export function textoDaBaixa(b: Baixa): string {
	switch (b.etapa) {
		case 'comecando':
			return 'Procurando o modelo…';
		case 'baixando': {
			const parte = Math.floor((b.baixado / b.total) * 100);
			const tempo = b.segundosRestantes === null ? '' : `, ${faltam(b.segundosRestantes)}`;
			return `${gb(b.baixado)} de ${gb(b.total)} (${parte}%)${tempo}`;
		}
		case 'conferindo':
			return 'Conferindo o que baixou…';
		case 'pronto':
			return 'Pronto para usar.';
		case 'erro':
			return b.erro ?? 'O download falhou.';
	}
}

/** Mais do que isso, a pessoa desiste de esperar. */
const LENTO_MS = 45_000;

export function textoDoTeste(t: {
	latenciaMs: number;
	primeiraMs?: number;
	cargaMs?: number;
	memoria?: number | null;
}): { lento: boolean; texto: string } {
	const carga = t.cargaMs ?? 0;
	const resposta = t.latenciaMs - carga;
	const primeira = Math.max(0, (t.primeiraMs ?? 0) - carga);
	const segundos = Math.max(1, Math.round(resposta / 1000));
	const lento = resposta > LENTO_MS;
	const frases = [
		`Respondeu em ${segundos} ${segundos === 1 ? 'segundo' : 'segundos'}, com as primeiras palavras em ${numero.format(primeira / 1000)}.`,
		...(carga >= 1000
			? [`Depois de um tempo parado, carregar o modelo leva mais ${Math.round(carga / 1000)}.`]
			: []),
		...(t.memoria ? [`Ele ocupa pelo menos ${memoria(t.memoria)} de memória.`] : []),
		...(lento
			? ['É lento para conversar: prefira um modelo mais leve ou outro jeito de responder.']
			: [])
	];
	return { lento, texto: frases.join(' ') };
}
