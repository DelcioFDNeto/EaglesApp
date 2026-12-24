/**
 * O cartão do que o Asa preencheu: o que falta, o que o toque grava (nas mesmas rotas das telas) e o
 * que fica escrito depois. Puro: a rede fica em `estado-conversa.svelte.ts`, e os campos, em `CartaoDaAcao`.
 *
 * O que está no cartão é o que fica gravado: nada vai sem aparecer nele.
 */
import type { AcaoProposta, EncontroProposto } from '$shared/acoes-ia';
import { normalizarNomeLivre } from '$shared/categorias';
import type { Atalho } from '$shared/conversa-ia';
import type { MinhaFuncao } from '$shared/escala';
import { opcaoConfirma, textoDaResposta } from '$shared/rsvp';

const noFormato = (formato: Intl.DateTimeFormatOptions) => {
	const f = new Intl.DateTimeFormat('pt-BR', formato);
	return (data: string) => f.format(new Date(data));
};
const dia = noFormato({ weekday: 'long', day: '2-digit', month: '2-digit' });
const hora = noFormato({ hour: '2-digit', minute: '2-digit' });

/** "26/12", no fuso do aparelho, como nas outras telas. */
export const diaCurto = noFormato({ day: '2-digit', month: '2-digit' });
/** "sábado, 26/12, às 19:30". */
export const quando = (inicio: string): string => `${dia(inicio)}, às ${hora(inicio)}`;

/** O encontro escolhido no cartão. */
export const encontroDaAcao = <T extends EncontroProposto>(acao: {
	encontros: T[];
	encontroId: string;
}): T => acao.encontros.find((e) => e.id === acao.encontroId) ?? acao.encontros[0]!;

/** `campo`: o `name` dele no cartão, para onde vai o foco. */
export type Falta = { campo: string; texto: string };

/** O primeiro que falta para gravar, na ordem do cartão. */
export function faltaNaAcao(acao: AcaoProposta): Falta | null {
	const falta = (campo: string, texto: string): Falta => ({ campo, texto });
	switch (acao.tipo) {
		case 'presenca': {
			const { opcao } = encontroDaAcao(acao);
			if (!opcao) return falta('opcao', 'Escolha a sua resposta.');
			// O campo apagado vale `null`. O limite é o da rota.
			const { convidados: n } = acao;
			return opcao !== 'convidado' || (Number.isInteger(n) && n >= 1 && n <= 50)
				? null
				: falta('convidados', 'Diga quantos convidados você leva.');
		}
		case 'servir':
			return funcoesMarcadas(acao).length > 0 ? null : falta('funcoes', 'Marque a função.');
		case 'concluir':
			return acao.tarefaId ? null : falta('tarefaId', 'Escolha a tarefa.');
		case 'tarefa':
			return acao.titulo.trim().length >= 3
				? null
				: falta('titulo', 'Escreva o que precisa ser feito.');
		case 'escalar':
			if (!funcaoEscolhida(acao)) return falta('funcaoId', 'Escolha a função.');
			return acao.pessoaId || normalizarNomeLivre(acao.nome)
				? null
				: falta('pessoaId', 'Escolha a pessoa.');
		case 'encontro':
			if (!acao.titulo.trim()) return falta('titulo', 'Dê um nome ao encontro.');
			if (!acao.tipoId) return falta('tipoId', 'Escolha o tipo.');
			if (!acao.dia) return falta('dia', 'Escolha o dia.');
			return acao.hora ? null : falta('hora', 'Diga a que horas começa.');
	}
}

type Servir = Extract<AcaoProposta, { tipo: 'servir' }>;
type Escalar = Extract<AcaoProposta, { tipo: 'escalar' }>;

/** As do encontro escolhido: trocar de encontro não leva as do outro. */
const funcoesMarcadas = (acao: Servir) =>
	encontroDaAcao(acao).funcoes.filter((f) => acao.funcoes.includes(f.id));
const funcaoEscolhida = (acao: Escalar) =>
	encontroDaAcao(acao).funcoes.find((f) => f.id === acao.funcaoId);

export type PedidoDaAcao = { metodo: 'post' | 'patch'; caminho: string; corpo: unknown };

/** O que o toque manda, na ordem. Só com o cartão completo (`faltaNaAcao`). */
export function pedidosDaAcao(acao: AcaoProposta): PedidoDaAcao[] {
	const post = (caminho: string, corpo: unknown): PedidoDaAcao => ({
		metodo: 'post',
		caminho,
		corpo
	});
	switch (acao.tipo) {
		case 'presenca': {
			const { id, opcao, obs } = encontroDaAcao(acao);
			const guests = opcao === 'convidado' ? acao.convidados : 0;
			return [post(`/api/eventos/${id}/inscricoes`, { option: opcao, guests, notes: obs.trim() })];
		}
		case 'servir': {
			const corpo = acao.posso
				? { resposta: 'posso' }
				: { resposta: 'nao_posso', motivo: acao.motivo.trim() };
			return funcoesMarcadas(acao).map((f) => post(`/api/escalas/${f.id}/resposta`, corpo));
		}
		case 'concluir':
			return [
				{
					metodo: 'patch',
					caminho: `/api/tarefas/${acao.tarefaId}`,
					corpo: { status: 'concluida' }
				}
			];
		case 'tarefa': {
			const { titulo, prazo, responsavelId, eventoId, grupoId } = acao;
			return [
				post('/api/tarefas', { titulo: titulo.trim(), prazo, responsavelId, eventoId, grupoId })
			];
		}
		case 'escalar':
			return [
				post('/api/escalas', {
					eventoId: encontroDaAcao(acao).id,
					responsabilidadeId: acao.funcaoId,
					...(acao.pessoaId
						? { personId: acao.pessoaId }
						: { nomeLivre: normalizarNomeLivre(acao.nome) })
				})
			];
		case 'encontro': {
			const { dia, hora, fim } = acao;
			const inicio = new Date(`${dia}T${hora}`);
			const termino = fim ? new Date(`${dia}T${fim}`) : null;
			if (termino && acabaNoDiaSeguinte(acao)) termino.setDate(termino.getDate() + 1);
			return [
				post('/api/eventos', {
					title: acao.titulo.trim(),
					eventTypeId: acao.tipoId,
					startsAt: inicio.toISOString(),
					...(termino && { endsAt: termino.toISOString() }),
					...(acao.local.trim() && { location: acao.local.trim() }),
					...(acao.grupoId && { groupId: acao.grupoId })
				})
			];
		}
	}
}

/** "Das 22h à 1h". */
export const acabaNoDiaSeguinte = ({ hora, fim }: { hora: string | null; fim: string | null }) =>
	Boolean(hora && fim && fim <= hora);

/** O que as rotas devolvem e o cartão usa. */
export type Gravado = {
	minhasFuncoes?: MinhaFuncao[];
	evento?: { id: string; title: string; startsAt: string };
};

export type Resultado = {
	texto: string;
	atalhos: Atalho[];
	/** A resposta foi um "vou". */
	confirmou?: boolean;
	/** O que a pessoa faz no encontro a que vai, e ainda não disse se pode. */
	funcoes?: MinhaFuncao[];
};

const enumerar = (nomes: string[]) => new Intl.ListFormat('pt-BR').format(nomes);
/** Com ponto no fim, se quem escreveu não pôs nenhum. */
const comPonto = (texto: string) => (/[.!?…]$/.test(texto) ? texto : `${texto}.`);

/** O que fica no lugar do cartão. O texto continua na conversa, então não diz o nome de ninguém. */
export function resultadoDaAcao(acao: AcaoProposta, gravado: Gravado): Resultado {
	const verEncontro = (id: string): Atalho => ({ rotulo: 'Ver encontro', href: `/eventos/${id}` });
	const verTarefas: Atalho = { rotulo: 'Ver tarefas', href: '/tarefas' };
	switch (acao.tipo) {
		case 'presenca': {
			const { id, titulo, opcoes, opcao } = encontroDaAcao(acao);
			const dito = textoDaResposta(opcoes, opcao!).replace(/^Você /, 'você ');
			const levo = opcao === 'convidado' ? ` (${acao.convidados})` : '';
			const confirmou = opcoes.some((o) => o.key === opcao && opcaoConfirma(o));
			const semResposta = (f: MinhaFuncao) => f.podeResponder && f.situacao === 'sem_resposta';
			return {
				texto: `Resposta enviada. ${titulo}: ${dito}${levo}.`,
				atalhos: [verEncontro(id)],
				confirmou,
				funcoes: confirmou ? (gravado.minhasFuncoes ?? []).filter(semResposta) : []
			};
		}
		case 'servir': {
			const { id, titulo } = encontroDaAcao(acao);
			const funcoes = enumerar(funcoesMarcadas(acao).map((f) => f.nome));
			return {
				texto: acao.posso
					? `Resposta enviada. ${titulo}: você pode fazer ${funcoes}.`
					: `Resposta enviada. ${titulo}: você não pode fazer ${funcoes}. A liderança procura outra pessoa.`,
				atalhos: [verEncontro(id)]
			};
		}
		case 'concluir': {
			const feita = acao.tarefas.find((t) => t.id === acao.tarefaId)!;
			return { texto: comPonto(`Tarefa concluída: ${feita.titulo}`), atalhos: [verTarefas] };
		}
		case 'tarefa':
			return { texto: comPonto(`Tarefa criada: ${acao.titulo.trim()}`), atalhos: [verTarefas] };
		case 'escalar': {
			const { id, titulo } = encontroDaAcao(acao);
			return {
				texto: `Escala atualizada: ${funcaoEscolhida(acao)!.nome} em ${titulo}.`,
				atalhos: [{ rotulo: 'Ver escala', href: `/responsabilidades?eventoId=${id}` }]
			};
		}
		case 'encontro': {
			const novo = gravado.evento;
			return {
				texto: novo
					? `Encontro marcado: ${novo.title}, ${quando(novo.startsAt)}.`
					: comPonto(`Encontro marcado: ${acao.titulo.trim()}`),
				atalhos: novo ? [verEncontro(novo.id)] : []
			};
		}
	}
}

const SIM =
	/^(?:sim|isso|isso ai|isso mesmo|ok|okay|certo|correto|beleza|claro|pode|pode sim|manda|manda ver|grava|envia|cria|salva|confirma|confirmo|confirmar|confirmado|(?:pode|sim|isso) (?:pode|gravar|enviar|criar|salvar|confirmar|confirma|mandar|ser))$/;
const NAO =
	/^(?:n|nao|agora nao|nao agora|nao quero|nao precisa|nao grava|nao obrigad[oa]|deixa|deixa (?:pra la|para la|quieto|assim)|cancela|cancelar|esquece|desisti|desisto)$/;

const PRONTO = '(?:feito|pronto|gravado|salvo|enviado|criado|marcado|confirmado)';
const JA_FOI = new RegExp(
	`^(?:(?:ja |e )*(?:foi|gravou|salvou|enviou|mandou|criou|marcou|confirmou|concluiu|deu certo)|(?:ja )?(?:esta|ta|foi) ${PRONTO})$`
);
const SO_PRONTO = new RegExp(`^${PRONTO}$`);

/**
 * Com um cartão logo acima, "sim", "não" e "já foi?" escritos são sobre ele. Escrever não grava: o
 * "sim" aponta o botão. Qualquer outra coisa ("não, para domingo") segue para o Asa.
 */
export function respostaEscrita(texto: string): 'sim' | 'nao' | 'ja' | null {
	if (/^(?:👍\p{Emoji_Modifier}?\s*)+$/u.test(texto.trim())) return 'sim';
	const limpo = texto
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
	if (JA_FOI.test(limpo) || (texto.includes('?') && SO_PRONTO.test(limpo))) return 'ja';
	return SIM.test(limpo) ? 'sim' : NAO.test(limpo) ? 'nao' : null;
}
