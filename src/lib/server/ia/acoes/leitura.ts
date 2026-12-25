/**
 * Entende um pedido sem modelo de linguagem: "confirma que eu vou", "cria uma tarefa para sábado:
 * comprar pão".
 *
 * Só lê. Quem procura o encontro, a função, a tarefa e a pessoa no banco é `./index.ts`, e quem
 * grava é a pessoa, no cartão. Um pedido pode ter mais de uma leitura ("não posso no sábado" é a
 * escala ou a presença): elas vêm da mais provável para a menos, e o banco diz qual serve.
 *
 * Puro: sem banco e sem rede.
 */
import { noComeco, noFim, normalizar, palavrasDe, raiz, re, Frase } from '../frase';
import { gentileza, lerEncontro, type Leitura } from '../leitura';
import { lerEscalar, lerMarcar, lerTarefa } from './novo';
import {
	CONFIRMA,
	INFINITIVO,
	LIGACAO,
	NAO,
	PERGUNTA,
	REGISTRA,
	TIPO,
	citaEncontro,
	comFoco,
	preparar,
	semLigacao,
	tomarPessoa,
	type ContextoDoPedido,
	type NaoFaz,
	type PedidoDeAcao,
	type Preparada
} from './pedido';
import { lerResposta } from './resposta';

export type { PedidoDeAcao } from './pedido';

// ---------------------------------------------------------------------------
// O que ele ainda não faz
// ---------------------------------------------------------------------------

const MUDA =
	'(?:mud[ae]|mudar|alter[ae]|alterar|troca|troque|trocar|edit[ae]|editar|atualiz[ae]|atualizar|corrig[ei]r?|corrija|apaga|apague|apagar|exclu[iae]|excluir|delet[ae]|deletar|remov[ae]|remove|remover|cancel[ae]|cancelar|adi[ae]|adiar)';
const DO_ENCONTRO =
	'(?:desmarca|desmarque|desmarcar|remarca|remarque|remarcar|antecip[ae]|antecipar|transfer[ei]r?|transfira|passa|passe|passar)';
const UM =
	'(?: (?:um|uma|uns|umas|o|a|os|as|meus?|minhas?|novo|nova|mais um|mais uma|ess[ae]s?|est[ae]s?))*';
const MANDA =
	'(?:mand[ae]|mandar|envi[ae]|enviar|compartilh[ae]|compartilhar|encaminh[ae]|encaminhar)';
const PUBLICA = '(?:publica|publique|publicar|post[ae]|postar|sobe|suba|subir)';
const LIGA =
	'(?:ativ[ae]|ativar|liga|ligue|ligar|habilit[ae]|habilitar|desativ[ae]|desativar|desliga|desligue|desligar|silenci[ae]|silenciar)';
const FOTOS = '(?:fotos?|videos?)';
const ENTREGA = '(?:da|dar|de|entreg[ae]|entregar)';

const NAO_FACO: ReadonlyArray<[NaoFaz, RegExp]> = [
	[
		'conta',
		noComeco(
			`${MUDA}(?: a| o| os| as)? (?:minhas?|meus?)(?: (?:senha|fotos?|telefone|celular|e ?mail|endereco|nome|cadastro|dados|perfil))`
		)
	],
	[
		'tarefa',
		noComeco(`(?:${MUDA}|reabr[ae]|reabrir)${UM}(?: prazo d[ae])? (?:tarefas?|pendencias?)`)
	],
	[
		'encontro',
		noComeco(
			`(?:${MUDA}|${DO_ENCONTRO})${UM}(?: (?:nome|titulo|dia|data|hora|horario|local|lugar|endereco) d[eoa]s?)?(?: proxim[oa])?(?= ${TIPO} )`
		)
	],
	[
		'aviso',
		noComeco(
			`(?:mand[ae]|mandar|envi[ae]|enviar|publica|publique|publicar|dispar[ae]|disparar|post[ae]|postar)${UM} (?:avisos?|comunicados?|mensagens?|mensagem|recados?|notificac(?:ao|oes)|whatsapp|e ?mails?)|avis[ae] (?:o pessoal|todo mundo|a equipe|a galera|a turma|todos|os lideres)`
		)
	],
	[
		'dinheiro',
		noComeco(
			`${REGISTRA}${UM} (?:despesas?|gastos?|entradas?|receitas?|pagamentos?|contribuic(?:ao|oes)|ofertas?|doac(?:ao|oes)|saidas?|compras?|vendas?)`
		)
	],
	['chamada', noComeco(`(?:faz|faca|fazer|${REGISTRA})${UM} (?:chamada|lista de presenca)`)],
	[
		'convite',
		noComeco(
			`${MANDA}${UM} convites?|(?:convid[ae]|convidar|cham[ae]|chamar)(?=(?: [a-z]+){1,6} (?:para|pra|pro|ao)(?: [oa])?(?: proxim[oa])? ${TIPO} )`
		)
	],
	[
		'pessoa',
		noComeco(
			`(?:${REGISTRA}|convid[ae]|convidar)${UM} (?:pessoas?|membros?|visitantes?|participantes?|integrantes?|conselheiros?|lider)`
		)
	],
	// Grupo de WhatsApp e "grupo de perguntas" são outra coisa.
	[
		'subgrupo',
		noComeco(
			`(?:cri[ae]|criar|cadastr[ae]|cadastrar)(?!.* (?:whats|zap|wpp))${UM} (?:subgrupos?|grupos?(?: novo)?(?! (?:d[eoa]s?|com|para|pra|pro|n[oa]s?) ))`
		)
	],
	[
		'acesso',
		noComeco(
			`(?:aprov[ae]|aprovar|aceit[ae]|aceitar|liber[ae]|liberar|recus[ae]|recusar|rejeit[ae]|rejeitar)${UM} (?:pedidos? de (?:acesso|cadastro)|cadastros?|acessos?)`
		)
	],
	[
		'fotos',
		noComeco(
			`${PUBLICA}${UM} ${FOTOS}|(?:me )?(?:${MANDA}|mostr[ae]|mostrar|${REGISTRA})${UM} ${FOTOS}(?= (?:d|n)[oa]s?(?: ultim[oa])? (?:${TIPO}|momentos|app) )`
		)
	],
	['trofeu', noComeco(`(?:${ENTREGA}|${REGISTRA})${UM} trofeus?`)],
	[
		'emblema',
		noComeco(`(?:${ENTREGA}|${REGISTRA}|${MUDA})${UM} (?:emblemas?|badges?|medalhas?|insignias?)`)
	],
	['alertas', noComeco(`${LIGA}${UM} (?:alertas?|notificac(?:ao|oes)|lembretes)`)],
	[
		'aparencia',
		noComeco(
			`(?:${MUDA}|${LIGA}|coloca|coloque|colocar|poe|bot[ae]|deix[ae]|deixar|usa|use|usar)(?=(?: [a-z]+){0,4} (?:tema|modo|app|tela)(?: [a-z]+){0,4} (?:escur[oa]|clar[oa]|noturno))`
		)
	]
];
/** "Avisa o pessoal que eu não vou": o pedido é a resposta da pessoa. */
const DIZ_DE_SI = noComeco(
	'(?:avis[ae]|avisar|fal[ae]|falar|diz|diga|dizer)(?: [a-z]+){1,5} que (?:eu|nao|talvez)'
);
/** "Avisa o Fulano por mim". */
const FALA_COM = noComeco(
	`avis[ae]|avisar|(?:lig[ae]|ligue|ligar|fal[ae]|falar) (?:para|pra|pro|com)|${MANDA}(?: (?:um|uma|o|a))? (?:mensagem|recado|whats[a-z]*|zap) (?:para|pra|pro|ao|a)`
);
const CONFIRMA_ALGUEM = noComeco('confirm[ae]|confirmar|marca|marque|marcar');
const NA_ESCALA = re('escalas?|funcao|funcoes');
const TROCA_NA_ESCALA = noComeco(
	'(?:troca|troque|trocar|substitu[ia]|substituir)(?! (?:eu|(?:a )?minha resposta) )|me (?:troca|troque|trocar|substitu[ia]|substituir) (?:com|por|pel[oa])|(?:tir[ae]|tirar|remov[ae]|remove|remover|mud[ae]|mudar|cancel[ae]|cancelar)(?! (?:a |o )?(?:minha|meu|eu) )'
);

function lerNaoFaz({ frase }: Preparada, ctx: ContextoDoPedido): PedidoDeAcao | null {
	const nao = (oque: NaoFaz): PedidoDeAcao => ({
		acao: 'nao_faz',
		oque,
		l: comFoco(lerEncontro(frase, ctx.agora), true, ctx)
	});
	if (frase.tem(DIZ_DE_SI)) return null;
	const recado = frase.copia();
	if (recado.tirar(FALA_COM) && tomarPessoa(recado, ctx.pessoas)) return nao('recado');
	for (const [oque, expressao] of NAO_FACO) if (frase.tirar(expressao)) return nao(oque);

	const deQuem = frase.copia();
	if (deQuem.tirar(noComeco(`${CONFIRMA} (?:a )?(?:presenca|ida) d[eoa]s?(?! ${TIPO} )`))) {
		return nao('presenca');
	}
	const alguem = frase.copia();
	if (alguem.tirar(CONFIRMA_ALGUEM) && tomarPessoa(alguem, ctx.pessoas)) {
		return nao(alguem.tem(NA_ESCALA) ? 'escala' : 'presenca');
	}
	const queVai = frase.copia();
	if (
		queVai.tirar(noComeco(`${CONFIRMA} que`)) &&
		tomarPessoa(queVai, ctx.pessoas) &&
		queVai.tem(noComeco(`(?:${NAO} )?(?:vai|vem|pode)`))
	) {
		return nao('presenca');
	}
	const troca = frase.copia();
	if (troca.tirar(TROCA_NA_ESCALA)) {
		if (troca.tem(NA_ESCALA) || tomarPessoa(troca, ctx.pessoas)) return nao('escala');
	}
	return null;
}

// ---------------------------------------------------------------------------
// Tarefa concluída
// ---------------------------------------------------------------------------

const FEITA =
	'(?:feit[oa]s?|concluid[oa]s?|pront[oa]s?|terminad[oa]s?|finalizad[oa]s?|resolvid[oa]s?|cumprid[oa]s?|ok)';
const A_TAREFA = '(?:(?:a|as|minha|minhas|uma|essa|esta) )*(?:tarefas?|pendencias?)';
const CONCLUI =
	'(?:terminei|terminar|conclui|conclua|concluir|finalizei|finaliz[ae]|finalizar|completei|completar|fiz|fechei|fech[ae]|fechar|cumpri|resolvi|encerrei|encerr[ae]|encerrar)';
const JA_FEITA = [
	noComeco(`(?:eu )?(?:ja )?${CONCLUI} ${A_TAREFA}`),
	noComeco(`(?:da|dar|de) baixa (?:n[ao]s?|em|d[ao]) ${A_TAREFA.replace('(?:(?:a|', '(?:(?:')}`),
	noComeco(`(?:marc[ao]|marque|marcar|coloca|deixa|da)(?: como| de| por)? ${FEITA} ${A_TAREFA}`)
];
const MARCA_COMO = noComeco(`(?:marca|marque|marcar|coloca|deixa|poe|bota) ${A_TAREFA}`);
const ESTA_FEITA = noFim(`(?:(?:ja )?(?:esta|ta|foi|como|de|por) )?${FEITA}`);
/** "Comprei", "abri", "fiz": o que se conta que já fez. */
const JA_FIZ = re(
	'(?<=^ (?:eu )?(?:ja )?(?:eu )?)(?!(?:vai|sai|cai|foi|fui|sei|pai|lei|rei|ai|dai|ali|aqui|confirmei|respondi|faltei|servi|contribui|mudei de (?:ideia|planos?)) )(?:[a-z]{2,}(?:ei|i)|fiz|trouxe|pus)'
);

/** "Gelo comprado", "o som está pronto". "Estou cansado" fala da pessoa. */
const ESTA = re('(?:ja )?(?:esta|ta|estao|tao|foi|foram)');
const FICOU_PRONTO = noFim(FEITA);
const FICOU_FEITO = noFim(
	'(?!(?:sabado|feriado|cuidado|obrigad[oa]|convidad[oa]|atrasad[oa]|confirmad[oa])s? )' +
		'(?:[a-z]{2,}[ai]d[oa]s?|pag[oa]|entregue|limp[oa]|impress[oa])'
);
const DE_ALGUEM = re('eu|me|estou|to|sou|fui|fiquei|ando|voce|vc');

function lerConclusao({ frase, pergunta }: Preparada, ctx: ContextoDoPedido): PedidoDeAcao | null {
	if (pergunta) return null;
	const pronta = (explicito: boolean): PedidoDeAcao => ({
		acao: 'concluir',
		palavras: frase
			.resto()
			.filter((w) => !LIGACAO.has(w))
			.map(raiz),
		explicito,
		l: lerEncontro(new Frase(''), ctx.agora)
	});
	if (JA_FEITA.some((x) => frase.tirar(x))) return pronta(true);
	const marcada = frase.copia();
	const citou = marcada.tirar(MARCA_COMO) ?? marcada.tirar(noComeco(A_TAREFA.replace('uma|', '')));
	if (citou && marcada.tem(ESTA_FEITA)) {
		frase.tomar(citou[0].split(' ').length);
		frase.tirar(ESTA_FEITA);
		return pronta(true);
	}
	if (frase.tirar(noComeco(`(?:eu )?(?:ja )?(?:terminei|acabei) de(?= ${INFINITIVO} )`))) {
		return pronta(false);
	}
	if (!frase.tem(JA_FIZ)) {
		if (frase.tem(DE_ALGUEM)) return null;
		if (!frase.tirar(FICOU_PRONTO) && !frase.tem(FICOU_FEITO)) return null;
		frase.tirar(ESTA);
		return semLigacao(frase).length > 0 ? pronta(false) : null;
	}
	frase.tirar(noComeco('(?:eu )?ja(?: eu)?|eu'));
	return frase.resto().length > 1 ? pronta(false) : null;
}

// ---------------------------------------------------------------------------
// A mensagem
// ---------------------------------------------------------------------------

/** Mais que isto é um texto, e não um pedido. */
const MAX_PEDIDO = 400;
const FRASES = /(?<=[?!;\n])|(?<=\.)(?=\s|$)/;

/** As leituras possíveis do pedido, da mais provável para a menos; vazio quando não é um. */
export function lerAcao(texto: string, ctx: ContextoDoPedido): PedidoDeAcao[] {
	if (texto.length > MAX_PEDIDO) return [];
	const frases = texto
		.normalize('NFC')
		.split(FRASES)
		.map((t) => t.trim())
		.filter((t) => normalizar(t) && !gentileza(t));
	for (const [i, frase] of frases.entries()) {
		// O título de uma tarefa ou de um encontro pode ter mais de uma frase.
		const daqui = frases.slice(i).join(' ');
		const novo = lerTarefa(preparar(daqui), ctx) ?? lerMarcar(preparar(daqui), ctx);
		if (novo) return [novo];
		if (preparar(frase).frase.tem(PERGUNTA)) continue;
		const outras = frases.filter((_, j) => j !== i);
		const resposta = lerResposta(frase, outras, ctx);
		const unico =
			lerNaoFaz(preparar(frase), ctx) ??
			lerConclusao(preparar(frase), ctx) ??
			lerEscalar(preparar(frase), ctx);
		// O que só vale se o banco conhecer vem depois da resposta da pessoa, e não no lugar dela.
		const duvidoso = unico?.acao === 'escalar' || (unico?.acao === 'concluir' && !unico.explicito);
		const lidas = !unico ? resposta : duvidoso ? [...resposta, unico] : [unico];
		if (lidas.length > 0) return lidas;
	}
	return [];
}

/** O encontro de que fala um pedido, para a mensagem que vem depois dele (`Conhecidos`). */
export function encontroDoPedido(texto: string, ctx: ContextoDoPedido): Leitura | null | undefined {
	const [lida] = lerAcao(texto, ctx);
	if (!lida) return undefined;
	const { l } = lida;
	switch (lida.acao) {
		case 'presenca':
			return { ...l, assuntos: ['confirmacoes'] };
		case 'servir':
		case 'escalar':
			return { ...l, assuntos: ['escalas'] };
		case 'encontro': {
			const tipos = lida.tipo ? [lida.tipo] : [];
			const doTitulo = palavrasDe(lida.titulo).filter((w) => !tipos.includes(w));
			return { ...l, tipos, periodo: lida.dia, sobra: doTitulo };
		}
		case 'tarefa':
		case 'nao_faz':
			return citaEncontro(l) ? l : null;
		case 'concluir':
			return lida.explicito ? null : undefined;
	}
}
