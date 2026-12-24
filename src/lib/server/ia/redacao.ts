import { z } from 'zod';
import { MAX_TEXTO_CONVITE } from '$shared/convite';
import { diaDoConvite, rodapeDadosConvite, type EntradaTextoEvento } from './motor';
import { gerarRespostaLlm, type ChamadaLlm, type ConfigProvedor } from './provedor';
import { regraDosCodigos, type NomesEscondidos } from './pseudonimos';

/**
 * Textos que a liderança pede à IA: aviso, resumo de ata, convite e descrição de evento.
 *
 * Nenhum nome ou contato sai do servidor (ADR 0003): `nomes` esconde o que a pessoa escreveu e
 * devolve igual na resposta. O endereço e o mapa do encontro também não saem: o app escreve essas linhas.
 * Resposta que não serve vira `{ ok: false }`, e quem chama usa o texto do próprio app.
 */

type Opcoes = { config: ConfigProvedor; nomes: NomesEscondidos; fetchImpl?: typeof fetch };
type Escrito<T> = { ok: true; resultado: T; modelo: string; tokens: number } | { ok: false };

/** O que o modelo não tem como saber, e inventa. */
const DA_CASA = 'PG é Pequeno Grupo.';

function extrairJson<T>(texto: string, schema: z.ZodType<T>): T | null {
	const limpo = texto
		.trim()
		.replace(/^```(?:json)?\s*/i, '')
		.replace(/\s*```$/i, '')
		.trim();
	const inicio = limpo.indexOf('{');
	const fim = limpo.lastIndexOf('}');
	if (inicio === -1 || fim <= inicio) return null;
	try {
		const parsed = schema.safeParse(JSON.parse(limpo.slice(inicio, fim + 1)));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

/** Pede o JSON, confere o formato e devolve os nomes. */
async function pedir<T>(
	schema: z.ZodType<T>,
	chamada: Pick<ChamadaLlm, 'system' | 'user' | 'maxTokens' | 'temperatura'>,
	{ config, nomes, fetchImpl }: Opcoes
): Promise<Escrito<T>> {
	const res = await gerarRespostaLlm({
		...chamada,
		system: [chamada.system, DA_CASA, regraDosCodigos(chamada.user)].filter(Boolean).join(' '),
		config,
		fetchImpl,
		respostaJson: true,
		esquema: schema
	});
	if (!res.ok) return { ok: false };
	// O nome entra depois de o JSON ser lido, para uma aspa no nome não quebrar o formato.
	const lido = extrairJson(res.texto, schema);
	const resultado = lido && comNomes(lido, nomes);
	return resultado
		? { ok: true, resultado, modelo: res.modelo, tokens: res.tokens }
		: { ok: false };
}

/** `null` quando algum texto traz um código que não foi enviado. */
function comNomes<T>(valor: T, nomes: NomesEscondidos): T | null {
	let falhou = false;
	const trocar = (v: unknown): unknown => {
		if (typeof v === 'string') {
			const texto = nomes.mostrar(v);
			if (texto === null) falhou = true;
			return texto;
		}
		if (Array.isArray(v)) return v.map(trocar);
		if (!v || typeof v !== 'object') return v;
		return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)]));
	};
	const saida = trocar(valor) as T;
	return falhou ? null : saida;
}

// ---------------------------------------------------------------------------
// Aviso
// ---------------------------------------------------------------------------

const avisoSchema = z.object({
	tituloSugerido: z.string().trim().min(2).max(160),
	textoApp: z.string().trim().min(5).max(4000),
	textoWhatsapp: z.string().trim().min(5).max(4000)
});

/** Um aviso em duas versões: a do app e a do WhatsApp. */
export async function redigirAvisoComLlm(
	params: {
		tema: string;
		detalhes: string;
		tom: 'acolhedor' | 'objetivo' | 'lembrete';
		publico?: string;
	},
	opcoes: Opcoes
): Promise<Escrito<z.infer<typeof avisoSchema>>> {
	const { nomes } = opcoes;
	return pedir(
		avisoSchema,
		{
			temperatura: 0.4,
			maxTokens: 1200,
			system:
				'Você redige comunicados claros, acolhedores e sem clichês em português do Brasil para os Eagles (grupo de jovens de igreja). ' +
				'Responda APENAS com um objeto JSON válido contendo exatamente as chaves: "tituloSugerido", "textoApp", "textoWhatsapp". ' +
				'No "textoWhatsapp", use formatação leve do WhatsApp (*negrito* quando ajudar), sem excesso de emojis. ' +
				'Não invente datas, horários, valores ou locais que não estejam nos detalhes fornecidos.',
			user: JSON.stringify({
				tema: nomes.esconder(params.tema),
				detalhes: nomes.esconder(params.detalhes),
				tom: params.tom,
				publico: params.publico ? nomes.esconder(params.publico) : 'toda a equipe'
			})
		},
		opcoes
	);
}

// ---------------------------------------------------------------------------
// Ata
// ---------------------------------------------------------------------------

const ataSchema = z.object({
	resumo: z.string().trim().min(5).max(3000),
	decisoes: z.array(z.string().trim().min(2).max(400)).max(30),
	tarefas: z
		.array(
			z.object({
				descricao: z.string().trim().min(2).max(300),
				responsavelSugerido: z.string().trim().max(80).nullable().optional().default(null)
			})
		)
		.max(30)
});

/** Resume a ata e separa as decisões e as tarefas. */
export async function resumirAtaComLlm(
	textoAta: string,
	opcoes: Opcoes
): Promise<
	Escrito<{
		resumo: string;
		decisoes: string[];
		tarefas: Array<{ descricao: string; responsavelSugerido: string | null }>;
	}>
> {
	return pedir(
		ataSchema as z.ZodType<z.infer<typeof ataSchema>>,
		{
			temperatura: 0.2,
			maxTokens: 1600,
			system:
				'Você organiza atas de reunião em português do Brasil para o app Eagles. ' +
				'Responda APENAS com um JSON válido com exatamente as chaves: ' +
				'"resumo" (string curta de 1 a 3 frases), ' +
				'"decisoes" (array de strings com decisões tomadas), ' +
				'"tarefas" (array de objetos { "descricao": string, "responsavelSugerido": string | null }). ' +
				'Não invente decisões nem tarefas que não estejam na ata.',
			user: opcoes.nomes.esconder(textoAta)
		},
		opcoes
	);
}

// ---------------------------------------------------------------------------
// Convite e descrição de evento
// ---------------------------------------------------------------------------

const textoEventoSchema = z.object({ texto: z.string().trim().min(5).max(MAX_TEXTO_CONVITE) });

/** Linhas de data, horário, lugar e mapa: quem as escreve é o app (`rodapeDadosConvite`). */
const LINHA_DE_DADO = /^\s*(?:📅|⏰|📍|🗺)|https?:\/\//u;
const semLinhasDeDados = (texto: string) =>
	texto
		.split('\n')
		.filter((linha) => !LINHA_DE_DADO.test(linha))
		.join('\n')
		.trim();

const GUIAS_DE_TOM: Record<EntradaTextoEvento['tom'], string> = {
	acolhedor: 'acolhedor, leve, próximo e caloroso (foco em comunhão, amizade e Palavra)',
	animado: 'animado, vibrante e convidativo, com energia jovem sem soar forçado',
	direto: 'curto, claro e objetivo (2 a 3 linhas), sem rodeios'
};

/**
 * Um texto novo de convite ou descrição, diferente dos anteriores. O texto base é só referência
 * de estilo.
 */
export async function gerarTextoEventoComLlm(
	entrada: EntradaTextoEvento,
	opcoes: Opcoes
): Promise<{ ok: true; texto: string; modelo: string; tokens: number } | { ok: false }> {
	const { nomes } = opcoes;
	const limpar = (texto: string | null | undefined) =>
		texto?.trim() ? nomes.esconder(semLinhasDeDados(texto)) : null;
	const anteriores = [
		...(entrada.anteriores ?? []),
		...(entrada.textoAnterior ? [entrada.textoAnterior] : [])
	]
		.map(semLinhasDeDados)
		.filter(Boolean)
		.slice(-5);

	const comum =
		'Responda APENAS com um objeto JSON válido contendo exatamente a chave: { "texto": "..." }. ' +
		'Não escreva horário, endereço nem link: o app mostra essas informações. Para falar do dia, use "quando". ' +
		'Não invente valores nem atividades que não estejam nos dados. ';
	const system =
		entrada.tipo === 'convite'
			? 'Você escreve convites naturais e acolhedores em português do Brasil para os Eagles (comunidade jovem cristã). ' +
				comum +
				'Use o textoBase (se fornecido) apenas como inspiração de estilo e identidade ("águias", clima leve, convidar amigos), ' +
				'MAS SEMPRE crie uma versão NOVA e claramente diferente em abertura, frases e fechamento. ' +
				'NUNCA repita nem parafraseie quase igual nenhum texto listado em "evitar". ' +
				'Use no máximo 2 a 3 emojis. Máximo 1200 caracteres.'
			: 'Você escreve descrições claras e convidativas em português do Brasil para eventos dos Eagles (comunidade jovem cristã). ' +
				comum +
				'Escreva entre 2 e 4 frases naturais (sem listas extensas nem clichês) explicando o clima do encontro e incentivando a confirmação de presença. ' +
				'SEMPRE crie uma versão nova e diferente de qualquer texto listado em "evitar". Máximo 900 caracteres.';

	const r = await pedir(
		textoEventoSchema,
		{
			temperatura: 0.92,
			maxTokens: 900,
			system,
			user: JSON.stringify({
				tipo: entrada.tipo,
				titulo: nomes.esconder(entrada.titulo),
				tipoEvento: entrada.tipoEvento
					? nomes.esconder(entrada.tipoEvento)
					: entrada.ehPg
						? 'PG (Pequeno Grupo)'
						: null,
				ehPg: Boolean(entrada.ehPg),
				tom: `${entrada.tom}: ${GUIAS_DE_TOM[entrada.tom]}`,
				quando: diaDoConvite(entrada.inicio, entrada.agora),
				descricaoAtual: limpar(entrada.descricao),
				textoBase: limpar(entrada.textoBase),
				evitar: anteriores.map((t) => nomes.esconder(t)),
				variacao: entrada.variacao ?? 0
			})
		},
		opcoes
	);
	if (!r.ok) return { ok: false };

	const escrito = semLinhasDeDados(r.resultado.texto);
	const igual = (a: string, b: string) =>
		a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
	if (!escrito || anteriores.some((t) => igual(t, escrito))) return { ok: false };

	const rodape = entrada.tipo === 'convite' ? rodapeDadosConvite(entrada) : [];
	const espaco = MAX_TEXTO_CONVITE - rodape.join('\n').length - 1;
	const corpo = Array.from(escrito).slice(0, espaco).join('');
	return {
		ok: true,
		texto: [corpo, ...rodape].join('\n'),
		modelo: r.modelo,
		tokens: r.tokens
	};
}
