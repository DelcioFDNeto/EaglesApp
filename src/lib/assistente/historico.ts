/**
 * Chat do Assistente — as mensagens como a tela as guarda e o que vai em cada envio.
 */
import {
	CORTE_ANTERIOR,
	MAX_HISTORICO,
	MAX_MENSAGEM,
	MIN_MENSAGEM,
	cortar,
	type Atalho,
	type MensagemConversa
} from '$shared/conversa-ia';

export type ResultadoAviso = { tituloSugerido: string; textoApp: string; textoWhatsapp: string };

export type ResultadoAta = {
	resumo: string;
	decisoes: string[];
	tarefas: Array<{ descricao: string; responsavelSugerido: string | null }>;
};

/**
 * Uma mensagem na tela. `texto` é o que volta ao assistente como histórico;
 * os resultados dos atalhos guardam também o que o cartão mostra.
 */
export type MensagemTela =
	| {
			id: string;
			papel: 'pessoa';
			texto: string;
			/** O encontro da página aberta quando ela perguntou. */
			encontro?: string;
	  }
	| {
			id: string;
			papel: 'assistente';
			tipo: 'resposta';
			texto: string;
			aviso: string | null;
			/** Botões para as telas de que a resposta fala. */
			atalhos?: Atalho[];
	  }
	| {
			id: string;
			papel: 'assistente';
			tipo: 'redigido';
			texto: string;
			resultado: ResultadoAviso;
			aviso: string | null;
	  }
	| {
			id: string;
			papel: 'assistente';
			tipo: 'ata';
			texto: string;
			resultado: ResultadoAta;
			aviso: string | null;
	  }
	| { id: string; papel: 'assistente'; tipo: 'analise'; texto: string }
	| { id: string; papel: 'assistente'; tipo: 'sugestoes'; texto: string }
	| {
			id: string;
			papel: 'erro';
			texto: string;
			/** A pergunta que ficou sem resposta, quando adianta mandar de novo. */
			pergunta?: string;
			encontro?: string;
	  };

/** As últimas mensagens (sem os erros), cortadas, com a nova no fim: no máximo 12. */
export function historicoParaEnvio(
	anteriores: readonly MensagemTela[],
	nova: string
): MensagemConversa[] {
	const validas = anteriores.filter(
		(m): m is Exclude<MensagemTela, { papel: 'erro' }> => m.papel !== 'erro'
	);
	return [
		...validas
			.slice(-(MAX_HISTORICO - 1))
			.map((m) => ({ papel: m.papel, texto: cortar(m.texto, CORTE_ANTERIOR) })),
		{ papel: 'pessoa', texto: nova }
	];
}

/**
 * O endereço do envio. Na página de um encontro, diz qual é e quantas das últimas perguntas, com a
 * nova, foram feitas nela. Vai no endereço porque a API antiga recusaria um campo novo no corpo.
 */
export function enderecoDoEnvio(
	anteriores: readonly MensagemTela[],
	encontro: string | undefined
): string {
	if (!encontro) return '/api/ia/conversa';
	const perguntas = anteriores.filter((m) => m.papel === 'pessoa');
	const fora = perguntas.findLastIndex((m) => m.encontro !== encontro);
	return `/api/ia/conversa?encontro=${encontro}&nela=${perguntas.length - fora}`;
}

/** A ata como volta ao assistente: o resumo, depois decisões e tarefas com hífen. */
export function textoDaAta(r: ResultadoAta): string {
	const partes = [r.resumo];
	if (r.decisoes.length > 0) {
		partes.push(['Decisões:', ...r.decisoes.map((d) => `- ${d}`)].join('\n'));
	}
	if (r.tarefas.length > 0) {
		const linhas = r.tarefas.map((t) =>
			t.responsavelSugerido
				? `- ${t.descricao} (sugestão: ${t.responsavelSugerido})`
				: `- ${t.descricao}`
		);
		partes.push(['Tarefas:', ...linhas].join('\n'));
	}
	return partes.join('\n\n');
}

/** Texto de 2 a 500 caracteres, e nunca durante a espera de uma resposta. */
export function podeEnviar(texto: string, enviando: boolean): boolean {
	const tamanho = texto.trim().length;
	return !enviando && tamanho >= MIN_MENSAGEM && tamanho <= MAX_MENSAGEM;
}

/** UUID v4, também onde `crypto.randomUUID` não existe (página fora de HTTPS). */
export function novoId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	const b = crypto.getRandomValues(new Uint8Array(16));
	b[6] = (b[6]! & 0x0f) | 0x40;
	b[8] = (b[8]! & 0x3f) | 0x80;
	const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
