import { and, eq, gt, isNotNull, isNull, like, lt, ne, or, sql } from 'drizzle-orm';
import type { Database } from '../db';
import { notification, person, personRole, role, senhaReset, userAccount } from '../db/schema';
import { audit } from '../audit/log';
import { enviarEmailReset } from '../auth/email';
import { checkRateLimit, RULES } from '../auth/ratelimit';
import { generateToken, hashToken } from '../auth/token';
import { env } from '../env';
import { ehMaster, naoEhLider, naoEhMaster } from '../lideranca/regras';
import { cancelarEnviosQueComecamCom } from '../notificacoes/fila';
import { notificarPessoa } from '../notificacoes/motor';
import type { ContatoDeLogin } from '../pessoas/contato';
import type { Actor } from '../policy/policy';
import { PAPEL_LIDER, PAPEL_MASTER } from '../policy/roles';
import { carregarConfigWhatsapp } from '../whatsapp/config';
import { enviarMensagemWhatsapp } from '../whatsapp/servico';

/**
 * "Esqueci minha senha". O link vai pelo contato que a pessoa digitou; se não der, pelo outro
 * contato de login da conta; se nenhum serve, o pedido fica com quem pode mandar o link por
 * Administração → Contas.
 *
 * Só usa contato de login, que a liderança confere. O do perfil a própria pessoa muda, e bastaria
 * um aparelho emprestado para desviar o link.
 */

const VALIDADE_MINUTOS = 15;

type Conta = {
	id: string;
	personId: string;
	teamId: string;
	nome: string;
	email: string | null;
	telefone: string | null;
};

/**
 * Atende o pedido. Roda depois que a rota já respondeu: quem pediu não sabe por aqui se a conta
 * existe, e a demora do envio também não conta.
 */
export async function atenderPedidoDeSenha(
	banco: Database,
	contato: ContatoDeLogin,
	origem: { ip: string; userAgent: string | null }
): Promise<void> {
	const [conta] = await banco
		.select({
			id: userAccount.id,
			personId: userAccount.personId,
			teamId: person.teamId,
			nome: person.fullName,
			email: userAccount.email,
			telefone: userAccount.phone
		})
		.from(userAccount)
		.innerJoin(person, eq(person.id, userAccount.personId))
		.where(
			and(
				contato.tipo === 'email'
					? sql`lower(${userAccount.email}) = ${contato.valor}`
					: eq(userAccount.phone, contato.valor),
				isNull(userAccount.disabledAt),
				isNull(person.deletedAt)
			)
		)
		.limit(1);
	if (!conta) return;
	if (!checkRateLimit(`reset:conta:${conta.id}`, RULES.resetPorConta).allowed) return;

	const enviado = await mandarLink(banco, conta, contato.tipo);
	if (!enviado) await deixarComALideranca(banco, conta);

	await audit(banco, {
		teamId: conta.teamId,
		actorPersonId: null,
		action: enviado ? 'auth.link_senha_enviado' : 'auth.senha_pedida',
		entity: 'user_account',
		entityId: conta.id,
		ip: origem.ip,
		userAgent: origem.userAgent
	});
}

async function mandarLink(
	banco: Database,
	conta: Conta,
	preferido: ContatoDeLogin['tipo']
): Promise<boolean> {
	// Como na sessão, o banco guarda só o hash: um dump não entrega links válidos.
	const token = generateToken();
	const [novo] = await banco
		.insert(senhaReset)
		.values({
			personId: conta.personId,
			token: hashToken(token),
			expiresAt: new Date(Date.now() + VALIDADE_MINUTOS * 60_000)
		})
		.returning({ id: senhaReset.id, createdAt: senhaReset.createdAt });
	if (!novo) return false;
	const link = `${env().PUBLIC_ORIGIN}/resetar-senha?token=${encodeURIComponent(token)}`;

	const canais = [() => porEmail(conta, link), () => porWhatsapp(banco, conta, link)];
	if (preferido === 'telefone') canais.reverse();
	for (const enviar of canais) {
		if (await enviar()) {
			// Um link por vez: chegou o novo, os de antes deixam de valer.
			await banco
				.update(senhaReset)
				.set({ usedAt: new Date() })
				.where(
					and(
						eq(senhaReset.personId, conta.personId),
						isNull(senhaReset.usedAt),
						lt(senhaReset.createdAt, novo.createdAt)
					)
				);
			return true;
		}
	}

	// Ninguém recebeu este. O que a liderança já tiver mandado continua valendo.
	await banco.delete(senhaReset).where(eq(senhaReset.id, novo.id));
	return false;
}

async function porEmail(conta: Conta, link: string): Promise<boolean> {
	if (!conta.email) return false;
	try {
		await enviarEmailReset(conta.email, link);
		return true;
	} catch (erro) {
		console.error('[RESET] falha ao enviar e-mail de redefinição', erro);
		return false;
	}
}

async function porWhatsapp(banco: Database, conta: Conta, link: string): Promise<boolean> {
	if (!conta.telefone) return false;
	const config = await carregarConfigWhatsapp(banco, conta.teamId);
	if (!config.ativo || !config.enviarConvitesESenha) return false;

	const primeiroNome = conta.nome.trim().split(/\s+/)[0] ?? conta.nome;
	const envio = await enviarMensagemWhatsapp(banco, {
		teamId: conta.teamId,
		destino: conta.telefone,
		mensagem:
			`Oi, ${primeiroNome}! Você pediu uma senha nova no app dos Eagles. ` +
			`Crie a sua por este link, que vale por ${VALIDADE_MINUTOS} minutos e só funciona uma vez:` +
			`\n\n${link}\n\nSe não foi você, ignore esta mensagem.`,
		tipo: 'link_senha',
		config
	});
	return envio.ok;
}

const chaveDoAviso = (personId: string) => `senha-pedida:${personId}:`;

/**
 * Registra o pedido e avisa quem pode gerar o link: os líderes ou, para a conta de um líder, o
 * Master. O aviso não diz quem é, porque pode aparecer na tela bloqueada (C-16).
 */
async function deixarComALideranca(banco: Database, conta: Conta): Promise<void> {
	const masters = await comPapel(banco, conta.teamId, PAPEL_MASTER);
	// A equipe não sabe que o Master existe. Ele volta a entrar pelo servidor (DEPLOY.md, 2.5).
	if (masters.includes(conta.personId)) return;

	const agora = new Date();
	await banco
		.update(userAccount)
		.set({ passwordRequestedAt: agora })
		.where(eq(userAccount.id, conta.id));

	const lideres = await comPapel(banco, conta.teamId, PAPEL_LIDER);
	const resolvem = lideres.length === 0 || lideres.includes(conta.personId) ? masters : lideres;
	for (const personId of resolvem) {
		await notificarPessoa(banco, {
			teamId: conta.teamId,
			personId,
			kind: 'sistema',
			title: 'Pedido de senha nova',
			body: 'Uma pessoa não consegue entrar no app. Abra Contas para mandar o link.',
			href: `/admin?aba=contas&pessoa=${conta.personId}`,
			dedupeKey: `${chaveDoAviso(conta.personId)}${agora.toISOString().slice(0, 10)}`
		});
	}
}

async function comPapel(banco: Database, teamId: string, papel: string): Promise<string[]> {
	const linhas = await banco
		.selectDistinct({ id: person.id })
		.from(personRole)
		.innerJoin(role, eq(role.id, personRole.roleId))
		.innerJoin(person, eq(person.id, personRole.personId))
		.where(
			and(
				eq(person.teamId, teamId),
				isNull(person.deletedAt),
				eq(role.key, papel),
				or(isNull(personRole.expiresAt), gt(personRole.expiresAt, new Date()))
			)
		);
	return linhas.map((l) => l.id);
}

/**
 * Quem espera um link desta pessoa, e desde quando. O pedido de um líder só o Master vê, porque só
 * ele age na conta de um líder. Chamar só para quem tem `account.manage`.
 */
export async function pedidosDeSenha(banco: Database, actor: Actor): Promise<Map<string, Date>> {
	const pedidos = await banco
		.select({ personId: userAccount.personId, em: userAccount.passwordRequestedAt })
		.from(userAccount)
		.innerJoin(person, eq(person.id, userAccount.personId))
		.where(
			and(
				isNotNull(userAccount.passwordRequestedAt),
				isNull(userAccount.disabledAt),
				eq(person.teamId, actor.teamId),
				isNull(person.deletedAt),
				ne(person.id, actor.personId),
				naoEhMaster(person.id),
				ehMaster(actor) ? undefined : naoEhLider(person.id)
			)
		);
	return new Map(pedidos.map((p) => [p.personId, p.em!]));
}

/**
 * O pedido se resolveu (a pessoa entrou ou trocou a senha, ou a liderança mandou o link) ou deixou
 * de fazer sentido: sai das pendências, com o aviso que ninguém leu e o que ainda ia sair.
 */
export async function encerrarPedidoDeSenha(
	banco: Database,
	alvo: { teamId: string; personId: string }
): Promise<void> {
	const [pendente] = await banco
		.update(userAccount)
		.set({ passwordRequestedAt: null })
		.where(and(eq(userAccount.personId, alvo.personId), isNotNull(userAccount.passwordRequestedAt)))
		.returning({ id: userAccount.id });
	if (!pendente) return;

	const chave = chaveDoAviso(alvo.personId);
	await banco
		.delete(notification)
		.where(
			and(
				eq(notification.teamId, alvo.teamId),
				like(notification.dedupeKey, `${chave}%`),
				isNull(notification.readAt)
			)
		);
	await cancelarEnviosQueComecamCom(banco, alvo.teamId, chave);
}
