/**
 * O assistente tem nome: atende por ele e diz quem é. Tudo pronto, sem modelo: a primeira mensagem
 * costuma ser "Oi, Asa" ou "O que você faz?", e um modelo inventaria o que o app sabe fazer.
 */
import { NOME_DO_ASSISTENTE as NOME } from '$shared/assistente';
import { normalizar } from './frase';
import { gentileza } from './leitura';

const ANTES_DO_NOME =
	'oi+e*|ol[áa]|opa|e a[íi]|eai|ei|hey|al[ôo]|fala|salve|bom dia|boa tarde|boa noite|' +
	'(?:a )?paz(?: do senhor)?|obrigad[oa]|brigad[oa]|valeu|vlw|por favor';
// Repetição com teto: num texto com milhares de espaços, sem ele, cada um recomeçaria a busca.
/** No começo da mensagem ou de uma frase: "Asa, quem…", "asa quem…", "Oi, Asa! Quem…". */
const NO_COMECO = new RegExp(
	`(^|[.!?…\\n]\\s{0,2})((?:${ANTES_DO_NOME})[\\s,]{1,3})?${NOME}(?![\\p{L}\\d])[\\s,.:;!?…-]*`,
	'giu'
);
/** No fim, com vírgula ou sem. Depois destas palavras não é chamado: "quem foi Asa?", "o rei Asa". */
const NO_FIM = new RegExp(
	`(?:,\\s{0,2}|(?<!(?<!\\p{L})(?:rei|foi|era|é|eh?|sobre|d?[ao]|de|com|para|pra|em|que))\\s)${NOME}(?=\\s*(?:[.!?…\\n]|$))`,
	'giu'
);

/** A mensagem sem o chamado: "Asa, quem prega?" pergunta o mesmo que "Quem prega?". */
export const semChamar = (texto: string): string =>
	texto.trim().replace(NO_COMECO, '$1$2').replace(NO_FIM, '').trim();

const SABE = `• encontros, feriados, escalas e quem confirmou
• tarefas, frequência e aniversários
• pessoas e financeiro, dentro do que você pode ver
• onde fica cada coisa no app`;
const EXEMPLOS = 'Por exemplo: "Quando é o próximo PG?" ou "Quais são as minhas tarefas?"';
const EXEMPLOS_COM_PEDIDO = 'Por exemplo: "Quando é o próximo PG?" ou "Confirma que eu vou no PG"';
const LIGAR_UM_MODELO = `Para conversar sobre outros assuntos, o Master liga um modelo na tela do ${NOME}, no botão Configurar IA.`;

/**
 * O que esta pessoa pode pedir para ele preencher, um item por linha. Vazio no app que ainda não
 * mostra o cartão: lá ele só responde.
 */
type Fazer = readonly string[];

const paragrafos = (...partes: Array<string | false>) => partes.filter(Boolean).join('\n\n');
const preencho = (fazer: Fazer) =>
	`Também preencho para você, e nada é gravado antes de você tocar no botão:
${fazer.map((f) => `• ${f}`).join('\n')}`;

/** Para a pergunta aberta, quando não há modelo. */
export const semModelo = (fazer: Fazer = []) =>
	paragrafos(
		`Nenhum modelo de IA está ligado, então respondo só o que o app sabe:
${SABE}
• passagens da Bíblia, como João 3:16`,
		fazer.length > 0 && preencho(fazer),
		fazer.length > 0 ? EXEMPLOS_COM_PEDIDO : EXEMPLOS,
		LIGAR_UM_MODELO
	);

const quemSou = (comModelo: boolean, fazer: Fazer) =>
	paragrafos(
		`Sou o ${NOME}, assistente dos Eagles: um programa, e não uma pessoa. Pergunte sobre:
${SABE}
• ${comModelo ? 'a Bíblia, ideias para encontros e textos' : 'passagens da Bíblia, como João 3:16'}`,
		fazer.length > 0 && preencho(fazer),
		fazer.length > 0 ? EXEMPLOS_COM_PEDIDO : EXEMPLOS,
		fazer.length === 0 &&
			'Eu respondo e mostro a tela certa. Criar, confirmar ou mudar algo no app é sempre com você.',
		!comModelo && LIGAR_UM_MODELO
	);

const oQuePedir = (comModelo: boolean, fazer: Fazer) =>
	(comModelo
		? 'Pergunte sobre os encontros, a sua escala, o app ou a Bíblia, ou peça ideias para o próximo PG.'
		: 'Pergunte sobre os encontros, a sua escala ou as suas tarefas, ou peça uma passagem da Bíblia, como João 3:16.') +
	(fazer.length > 0 ? ' Também dá para pedir: "confirma que eu vou".' : '');

const ELE = `(?:voce|vc|(?:[oa] )?${normalizar(NOME)})`;
/** A mensagem inteira pergunta dele. "Quem foi Asa?" é do rei de Judá, e segue para a conversa. */
const SOBRE_SI = new RegExp(
	`^(?:${[
		`(?:quem|o que) eh? ${ELE}`,
		`${ELE} eh? quem`,
		'(?:qual (?:eh? )?)?(?:o )?(?:seu|teu) nome',
		`como ${ELE} se chama`,
		`o que ${ELE} (?:faz|sabe|pode|consegue)(?: fazer| responder)?`,
		`(?:como|em que|no que|com o que) ${ELE} (?:(?:pode|consegue) )?(?:me )?(?:ajuda|ajudar|funciona)`,
		`o que (?:eu )?(?:posso|consigo|da (?:para|pra)) (?:te )?(?:perguntar|pedir)(?: (?:a|para|pra) ${ELE})?`,
		`(?:para|pra) que (?:serve ${ELE}|${ELE} serve)|como funciona ${ELE}`,
		`${ELE} eh? (?:um |uma )?(?:robo|bot|ia|inteligencia artificial|programa|maquina|pessoa|human[oa]|gente|real)(?: de verdade| mesmo)?`
	].join('|')})$`
);
const CUMPRIMENTO_NA_FRENTE = /^(?:(?:oi+e*|ola|opa|e ai|ei|hey|bom dia|boa tarde|boa noite) )+/;

function devolver(cumprimento: string): string {
	const [igual] = /\bbom dia\b|\bboa (?:tarde|noite)\b|\ba paz\b/.exec(cumprimento) ?? ['oi'];
	return `${igual.charAt(0).toUpperCase()}${igual.slice(1)}!`;
}

/**
 * Cumprimento, agradecimento e pergunta sobre o próprio assistente: a resposta pronta; `null` nas
 * outras mensagens. `texto`: já sem o chamado, então quem só escreveu o nome chega vazio.
 */
export function responderSobreSi(
	texto: string,
	comModelo: boolean,
	fazer: Fazer = []
): string | null {
	const t = normalizar(texto);
	const oi = texto === '' ? 'cumprimento' : gentileza(texto);
	if (oi === 'agradecimento') return 'Por nada! Se precisar, é só chamar.';
	if (oi) {
		return `${devolver(t)} Sou o ${NOME}, assistente dos Eagles. ${oQuePedir(comModelo, fazer)}`;
	}
	return SOBRE_SI.test(t.replace(CUMPRIMENTO_NA_FRENTE, '')) ? quemSou(comModelo, fazer) : null;
}
