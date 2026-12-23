/**
 * Recados prontos sobre um encontro, para quem organiza mandar no WhatsApp: ao grupo e a cada
 * pessoa. O texto do convite fica em `convite.ts`.
 */
import { comMaiuscula, diaDoEncontro, diaEHora, horaDoEncontro, linhaDoLink } from './convite';

/** Quem falta responder, como a API entrega a quem organiza o encontro. */
export type PessoaSemResposta = {
	id: string;
	nome: string;
	apelido: string | null;
	/** Já criou a senha: o link do encontro abre para ela. */
	temAcesso: boolean;
	/** Só para quem pode ver contatos; de menor, só com o consentimento do responsável. */
	whatsapp: string | null;
};

type Encontro = { titulo: string; inicio: string | Date };

const qualEncontro = (e: Encontro) => `*${e.titulo.trim()}* (${diaEHora(e.inicio)})`;

/** Ao grupo: só quantas respostas faltam. Cobrar pelo nome, na frente de todos, não. */
export function recadoDeQuemFalta(e: Encontro & { total: number; link: string }): string {
	const faltam = e.total === 1 ? 'falta 1 resposta' : `faltam ${e.total} respostas`;
	return [
		`Oi, águias! Ainda ${faltam} para ${qualEncontro(e)}.`,
		`Você vai? Responda por aqui: ${e.link}`
	].join('\n');
}

/** A uma pessoa. `link: null` para quem ainda não tem acesso: ela responde na conversa. */
export function recadoParaPessoa(e: Encontro & { nome: string; link: string | null }): string {
	return [
		`Oi, ${e.nome}! Você vai participar de ${qualEncontro(e)}?`,
		e.link ? `Responda por aqui: ${e.link}` : 'Pode responder por esta conversa mesmo.'
	].join('\n');
}

/** Onde é: o endereço escrito e, se houver, o link do mapa. */
type Lugar = { local: string | null; mapa: string | null };

/** Uma mudança que as pessoas precisam saber, como a API devolve a quem a fez. */
export type MudancaDoEncontro = {
	/** Na série, o primeiro encontro que mudou e ainda vai acontecer. */
	eventoId: string;
	tipo: 'alterado' | 'cancelado' | 'reativado';
	titulo: string;
	antes: { inicio: string | Date } & Lugar;
	depois: { inicio: string | Date } & Lugar;
	motivo: string | null;
	/** Série: quantos encontros seguintes mudaram junto. */
	seguintes: number;
	recebeRespostas: boolean;
	/** Quantas pessoas com acesso ao app receberam; `null` com as notificações desligadas. */
	avisados: number | null;
	/** Quantas deveriam saber, mas ainda não têm acesso ao app. */
	semAcesso: number;
};

const texto = (t: string | null) => (t ?? '').trim();
/** "Rua  Exemplo, 10 " e "rua exemplo, 10" são o mesmo endereço. */
const endereco = (l: Lugar) => texto(l.local).replace(/\s+/g, ' ').toLowerCase();

/** O endereço escrito manda; sem ele, vale o link do mapa. */
export function mudouLocal(antes: Lugar, depois: Lugar): boolean {
	const [de, para] = [endereco(antes), endereco(depois)];
	if (de && para) return de !== para;
	// Escrever, ou apagar, o endereço de um link que continua o mesmo não muda o lugar.
	if (texto(antes.mapa) && texto(antes.mapa) === texto(depois.mapa)) return false;
	return (de || texto(antes.mapa)) !== (para || texto(depois.mapa));
}

const minuto = (d: string | Date) => Math.floor(new Date(d).getTime() / 60_000);

/** Conta o que as pessoas veem, hora e minuto: o formulário não guarda os segundos. */
export const mudouInicio = (antes: string | Date, depois: string | Date) =>
	minuto(antes) !== minuto(depois);

function oQueMudou({ tipo, antes, depois }: MudancaDoEncontro): string {
	if (tipo === 'cancelado') return 'foi cancelado';
	if (tipo === 'reativado') return 'vai acontecer';
	if (mudouLocal(antes, depois)) {
		if (mudouInicio(antes.inicio, depois.inicio)) return 'mudou';
		return texto(antes.local) || texto(antes.mapa) ? 'mudou de lugar' : 'já tem local';
	}
	const outroDia = diaDoEncontro(antes.inicio) !== diaDoEncontro(depois.inicio);
	return outroDia ? 'mudou de data' : 'mudou de horário';
}

const era = (antes: string, depois: string) => (antes && antes !== depois ? ` (era ${antes})` : '');

/** "Rua Nova, 20 (era Rua Exemplo, 100)"; `null` quando não há local, nem havia. */
function onde({ antes, depois }: MudancaDoEncontro, soMapa: string): string | null {
	const mudou = mudouLocal(antes, depois);
	const agora = texto(depois.local) || (texto(depois.mapa) && soMapa) || (mudou && 'a definir');
	return agora ? `${agora}${mudou ? era(texto(antes.local), agora) : ''}` : null;
}

function comPonto(motivo: string): string {
	const limpo = motivo.trim();
	return /[.!?…]$/.test(limpo) ? limpo : `${limpo}.`;
}

/** O que os avisos de cancelamento, no grupo e no app, dizem depois do dia. */
const motivoEm = (m: MudancaDoEncontro) =>
	m.tipo === 'cancelado' && texto(m.motivo) ? `Motivo: ${comPonto(texto(m.motivo))}` : null;

const SEGUINTES = {
	alterado: ['mudou', 'mudaram'],
	cancelado: ['foi cancelado', 'foram cancelados'],
	reativado: ['volta', 'voltam']
} as const;

function osSeguintes({ tipo, seguintes }: MudancaDoEncontro): string | null {
	if (seguintes === 0) return null;
	const [um, varios] = SEGUINTES[tipo];
	return seguintes === 1
		? `O encontro seguinte também ${um}.`
		: `Os ${seguintes} encontros seguintes também ${varios}.`;
}

const juntar = (partes: (string | null)[], separador: string) =>
	partes.filter((parte) => parte !== null).join(separador);

/** Ao grupo: o que mudou, com "(era …)" ao lado, e o link enquanto dá para responder. */
export function recadoDaMudanca(m: MudancaDoEncontro, link: string | null): string {
	const abertura = `Atenção, águias! O encontro *${m.titulo.trim()}* ${oQueMudou(m)}.`;
	const { antes, depois } = m;
	if (m.tipo === 'cancelado') {
		return juntar(
			[abertura, `📅 Seria ${diaEHora(antes.inicio)}.`, motivoEm(m), osSeguintes(m)],
			'\n'
		);
	}
	const [dia, hora] = [diaDoEncontro(depois.inicio), horaDoEncontro(depois.inicio)];
	const local = onde(m, texto(depois.mapa));
	return juntar(
		[
			abertura,
			`📅 Data: ${comMaiuscula(dia)}${era(diaDoEncontro(antes.inicio), dia)}`,
			`⏰ Horário: ${hora}${era(horaDoEncontro(antes.inicio), hora)}`,
			local ? `📍 Local: ${local}` : null,
			texto(depois.local) && texto(depois.mapa) ? `🗺️ Mapa: ${texto(depois.mapa)}` : null,
			osSeguintes(m),
			link && m.recebeRespostas ? linhaDoLink(link) : null
		],
		'\n'
	);
}

/** O aviso que cada pessoa recebe no app: o título diz o que mudou; o texto, como ficou. */
export function avisoDaMudanca(m: MudancaDoEncontro): { titulo: string; corpo: string } {
	const titulo = `${comMaiuscula(oQueMudou(m))}: ${m.titulo.trim()}`;
	const { antes, depois } = m;
	if (m.tipo === 'cancelado') {
		return {
			titulo,
			corpo: juntar([`Seria ${diaEHora(antes.inicio)}.`, motivoEm(m), osSeguintes(m)], ' ')
		};
	}
	const local = onde(m, 'no mapa');
	const lugar = local ? `Local: ${local}.` : null;
	const [de, para] = [diaEHora(antes.inicio), diaEHora(depois.inicio)];
	if (m.tipo === 'alterado' && de !== para) {
		return {
			titulo,
			corpo: juntar(
				[
					`Agora é ${para} (era ${de}).`,
					mudouLocal(antes, depois) ? lugar : null,
					osSeguintes(m),
					m.recebeRespostas ? 'Confira sua resposta.' : null
				],
				' '
			)
		};
	}
	const quando = `O encontro é ${para}.`;
	const partes = m.tipo === 'reativado' ? [quando, lugar] : [lugar, quando];
	return { titulo, corpo: juntar([...partes, osSeguintes(m)], ' ') };
}

/** A quem mudou o encontro: até onde o aviso do app chegou, para saber quanto o grupo faz falta. */
export function alcanceDoAviso({
	avisados,
	semAcesso
}: Pick<MudancaDoEncontro, 'avisados' | 'semAcesso'>): string {
	if (avisados === null) return 'O app não avisou ninguém: as notificações estão desligadas.';
	const quem =
		avisados === 0
			? 'não avisou ninguém'
			: `avisou ${avisados} ${avisados === 1 ? 'pessoa' : 'pessoas'}`;
	const fora =
		semAcesso === 0
			? ''
			: `; ${semAcesso} ainda ${semAcesso === 1 ? 'não tem' : 'não têm'} acesso a ele`;
	return `O app ${quem}${fora}.`;
}
