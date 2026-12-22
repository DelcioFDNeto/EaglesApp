/**
 * Recados prontos sobre um encontro, para quem organiza mandar no WhatsApp: ao grupo e a cada
 * pessoa. O texto do convite fica em `convite.ts`.
 */
import { diaEHora } from './convite';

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
