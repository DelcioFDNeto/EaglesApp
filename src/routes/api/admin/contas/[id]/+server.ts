import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { userAccount } from '$server/db/schema';
import { autenticarAtor, isUuid } from '$lib/server/auth/middleware';
import { can, type Actor } from '$server/policy/policy';
import { audit } from '$server/audit/log';
import { hashPassword, PASSWORD_PROBLEM_MESSAGE, validatePassword } from '$server/auth/password';
import { checkRateLimit, limparLimitesDeLogin, RULES } from '$server/auth/ratelimit';
import { ehMaster } from '$server/lideranca/regras';
import { carregarAlvo, type Alvo } from '$server/pessoas/alvo';
import { buscarContatoEmUso, contatoSchema, mensagemContatoEmUso } from '$server/pessoas/contato';
import { encerrarPedidoDeSenha, pedidosDeSenha } from '$server/contas/recuperacao';
import {
	contaDaPessoa,
	detalheDeAcesso,
	emitirLinkDeSenha,
	encerrarAcessos,
	telefoneParaContato,
	type ContaCompleta
} from '$server/contas/suporte';
import { ACOES_PERMITIDAS_NO_TOPO, estadoDaConta, type AcaoConta } from '$shared/contas';
import { formatarTelefone } from '$shared/telefone';
import { carregarConfigWhatsapp } from '$server/whatsapp/config';
import { enviarMensagemWhatsapp } from '$server/whatsapp/servico';

/**
 * A conta de acesso de UMA pessoa, para suporte.
 *
 * GET  — estado, aparelhos conectados e os últimos eventos de acesso.
 * POST — uma ação de suporte por chamada (`acao`), cada uma auditada:
 *        link de nova senha, senha provisória, desbloquear, desconectar
 *        aparelhos, desativar/reativar, trocar o contato de login, remover
 *        o acesso (a pessoa continua no cadastro) e dispensar o pedido de
 *        senha nova que não era para ter vindo.
 *
 * PERMISSÃO: `account.manage` (reservada a líderes e Master). Sobre a conta
 * de outro líder, um líder só ajuda (desbloquear, desconectar); o resto
 * fica com o Master. A própria conta se cuida em "Meu perfil".
 */

type Contexto = { actor: Actor; alvo: Alvo; ip: string; userAgent: string | null };

const NEGADO_NO_TOPO =
	'Esta pessoa é da liderança: daqui você pode desbloquear ou desconectar aparelhos. Link de senha, senha provisória ou desligar acesso ficam só com o Master.';

async function preparar(
	request: Request,
	params: { id?: string },
	locals: App.Locals | undefined,
	getClientAddress: () => string
): Promise<{ ok: true; ctx: Contexto } | { ok: false; resposta: Response }> {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return { ok: false, resposta: json({ erro: 'Não autenticado' }, { status: 401 }) };

	const { actor } = auth;
	if (!can(actor, 'account.manage')) {
		return {
			ok: false,
			resposta: json({ erro: 'Sem permissão para dar suporte a contas.' }, { status: 403 })
		};
	}
	if (!isUuid(params.id)) {
		return { ok: false, resposta: json({ erro: 'Identificador inválido.' }, { status: 400 }) };
	}

	// O Master e pessoas removidas não são encontrados (404), como no resto do app.
	const alvo = await carregarAlvo(banco, actor.teamId, params.id);
	if (!alvo) {
		return { ok: false, resposta: json({ erro: 'Pessoa não encontrada.' }, { status: 404 }) };
	}

	return {
		ok: true,
		ctx: { actor, alvo, ip: getClientAddress(), userAgent: request.headers.get('user-agent') }
	};
}

export const GET = async ({ request, params, locals, getClientAddress }) => {
	const preparo = await preparar(request, params, locals, getClientAddress);
	if (!preparo.ok) return preparo.resposta;
	const { actor, alvo } = preparo.ctx;

	const banco = db();
	const conta = await contaDaPessoa(banco, alvo.id);
	const [detalhe, pedidos] = await Promise.all([
		detalheDeAcesso(banco, { personId: alvo.id, contaId: conta?.id ?? null }),
		pedidosDeSenha(banco, actor)
	]);

	return json({
		pessoa: { id: alvo.id, nome: alvo.nome, grupo: alvo.grupoNome, topo: alvo.topo },
		conta: conta
			? {
					email: conta.email,
					telefone: conta.phone ? formatarTelefone(conta.phone) : null,
					temSenha: Boolean(conta.passwordHash),
					ultimoAcesso: conta.lastLoginAt,
					senhaAlteradaEm: conta.passwordChangedAt,
					trocaObrigatoria: conta.mustChangePassword,
					tentativasFalhas: conta.failedAttempts,
					bloqueadaAte: conta.lockedUntil,
					desativadaEm: conta.disabledAt,
					criadaEm: conta.createdAt,
					pediuSenhaEm: pedidos.get(alvo.id) ?? null
				}
			: null,
		...detalhe
	});
};

const acaoSchema = z.discriminatedUnion('acao', [
	z.object({ acao: z.literal('link_senha'), enviarWhatsappDireto: z.boolean().optional() }),
	z.object({ acao: z.literal('senha_provisoria'), senha: z.string().min(1).max(200) }),
	z.object({ acao: z.literal('desbloquear') }),
	z.object({ acao: z.literal('desconectar') }),
	z.object({ acao: z.literal('desativar') }),
	z.object({ acao: z.literal('reativar') }),
	contatoSchema.extend({ acao: z.literal('contato') }),
	z.object({ acao: z.literal('remover_acesso') }),
	z.object({ acao: z.literal('dispensar_pedido') })
]);

type Acao = z.infer<typeof acaoSchema>;

export const POST = async ({ request, params, locals, getClientAddress }) => {
	const preparo = await preparar(request, params, locals, getClientAddress);
	if (!preparo.ok) return preparo.resposta;
	const ctx = preparo.ctx;
	const { actor, alvo } = ctx;

	const corpo = await request.json().catch(() => null);
	const parsed = acaoSchema.safeParse(corpo);
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Ação inválida.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}
	const dados = parsed.data;

	if (alvo.id === actor.personId) {
		return json(
			{
				erro: 'Para a sua própria conta, use "Alterar senha" e "Aparelhos conectados" no seu perfil.',
				codigo: 'propria_conta'
			},
			{ status: 400 }
		);
	}

	if (alvo.topo && !ehMaster(actor) && !ACOES_PERMITIDAS_NO_TOPO.includes(dados.acao)) {
		return json({ erro: NEGADO_NO_TOPO, codigo: 'alvo_lideranca' }, { status: 403 });
	}

	const banco = db();
	const conta = await contaDaPessoa(banco, alvo.id);
	if (!conta) {
		return json(
			{
				erro: 'Esta pessoa ainda não tem acesso. Envie um convite pela ficha dela em Pessoas.',
				codigo: 'sem_conta'
			},
			{ status: 409 }
		);
	}

	return executar(banco, ctx, conta, dados);
};

async function registrar(
	banco: ReturnType<typeof db>,
	ctx: Contexto,
	conta: ContaCompleta,
	action: Parameters<typeof audit>[1]['action'],
	after?: unknown
) {
	await audit(banco, {
		teamId: ctx.actor.teamId,
		actorPersonId: ctx.actor.personId,
		action,
		entity: 'user_account',
		entityId: conta.id,
		after,
		ip: ctx.ip,
		userAgent: ctx.userAgent
	});
}

/** Estado da conta depois da ação, para a tela atualizar a linha sem recarregar tudo. */
async function estadoAtual(banco: ReturnType<typeof db>, personId: string) {
	const conta = await contaDaPessoa(banco, personId);
	if (!conta) return 'sem_acesso' as const;
	return estadoDaConta({
		temConta: true,
		temSenha: Boolean(conta.passwordHash),
		desativadaEm: conta.disabledAt,
		bloqueadaAte: conta.lockedUntil,
		conviteAberto: false
	});
}

async function executar(
	banco: ReturnType<typeof db>,
	ctx: Contexto,
	conta: ContaCompleta,
	dados: Acao
): Promise<Response> {
	const { alvo } = ctx;
	const agora = new Date();
	const acao: AcaoConta = dados.acao;
	const pedido = { teamId: ctx.actor.teamId, personId: alvo.id };

	switch (dados.acao) {
		case 'link_senha': {
			const limiteLink = checkRateLimit(`suporte:link:${ctx.actor.personId}`, RULES.suportePorAtor);
			if (!limiteLink.allowed) {
				return json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
			}
			if (conta.disabledAt) {
				return json(
					{
						erro: 'O acesso está desativado. Reative antes de gerar o link.',
						codigo: 'desativada'
					},
					{ status: 409 }
				);
			}
			if (!conta.passwordHash) {
				return json(
					{
						erro: 'Esta pessoa ainda não criou a senha. Reenvie o convite pela ficha dela em Pessoas.',
						codigo: 'sem_senha'
					},
					{ status: 409 }
				);
			}
			const telefone = await telefoneParaContato(banco, alvo.id, conta.phone);
			const emitido = await emitirLinkDeSenha(banco, {
				personId: alvo.id,
				nome: alvo.nome,
				telefoneContato: telefone
			});
			await encerrarPedidoDeSenha(banco, pedido);
			let whatsappEnviado = false;
			let whatsappErro: string | null = null;
			if (dados.enviarWhatsappDireto && telefone) {
				const cfgWpp = await carregarConfigWhatsapp(banco, ctx.actor.teamId);
				if (cfgWpp.ativo && cfgWpp.enviarConvitesESenha) {
					const envio = await enviarMensagemWhatsapp(banco, {
						teamId: ctx.actor.teamId,
						destino: telefone,
						mensagem: emitido.mensagem,
						tipo: 'link_senha',
						actorPersonId: ctx.actor.personId,
						config: cfgWpp
					});
					whatsappEnviado = envio.ok;
					if (!envio.ok) whatsappErro = envio.erro;
				} else {
					whatsappErro = 'Envio direto pelo WhatsApp não está ativo nas integrações.';
				}
			}
			await registrar(banco, ctx, conta, 'auth.link_senha_emitido', {
				expiraEm: emitido.expiraEm.toISOString(),
				...(whatsappEnviado && { enviadoViaWhatsapp: true })
			});
			return json({
				ok: true,
				acao,
				mensagem: whatsappEnviado
					? 'Link gerado e enviado diretamente pelo WhatsApp.'
					: 'Link gerado. Envie para a pessoa pelo WhatsApp.',
				link: emitido.link,
				expiraEm: emitido.expiraEm,
				textoWhatsApp: emitido.mensagem,
				whatsapp: emitido.whatsapp,
				whatsappEnviado,
				whatsappErro,
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'senha_provisoria': {
			// Argon2id custa ~600 ms: limite por quem pede, antes do hash.
			const limite = checkRateLimit(`suporte:senha:${ctx.actor.personId}`, RULES.suportePorAtor);
			if (!limite.allowed) {
				return json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
			}
			if (conta.disabledAt) {
				return json(
					{ erro: 'O acesso está desativado. Reative antes de definir uma senha.' },
					{ status: 409 }
				);
			}
			const problema = validatePassword(dados.senha, alvo.nome);
			if (problema) {
				return json({ erro: PASSWORD_PROBLEM_MESSAGE[problema], campo: 'senha' }, { status: 400 });
			}
			const passwordHash = await hashPassword(dados.senha);
			let encerradas = 0;
			await banco.transaction(async (tx) => {
				await tx
					.update(userAccount)
					.set({
						passwordHash,
						mustChangePassword: true,
						passwordChangedAt: agora,
						failedAttempts: 0,
						lockedUntil: null,
						updatedAt: agora
					})
					.where(eq(userAccount.id, conta.id));
				({ sessoesEncerradas: encerradas } = await encerrarAcessos(tx, {
					personId: alvo.id,
					contaId: conta.id
				}));
			});
			limparLimitesDeLogin(conta);
			await encerrarPedidoDeSenha(banco, pedido);
			await registrar(banco, ctx, conta, 'auth.senha_provisoria', {
				sessoesEncerradas: encerradas
			});
			return json({
				ok: true,
				acao,
				mensagem:
					'Senha provisória definida. Ao entrar, a pessoa será levada a criar a própria senha.',
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'desbloquear': {
			await banco
				.update(userAccount)
				.set({ failedAttempts: 0, lockedUntil: null, updatedAt: agora })
				.where(eq(userAccount.id, conta.id));
			limparLimitesDeLogin(conta);
			await registrar(banco, ctx, conta, 'auth.conta_desbloqueada', {
				tentativasAntes: conta.failedAttempts
			});
			return json({
				ok: true,
				acao,
				mensagem: 'Conta desbloqueada. A pessoa já pode tentar entrar de novo.',
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'desconectar': {
			const { sessoesEncerradas } = await encerrarAcessos(banco, {
				personId: alvo.id,
				contaId: conta.id
			});
			await registrar(banco, ctx, conta, 'auth.sessoes_revogadas', {
				revogadas: sessoesEncerradas,
				porSuporte: true
			});
			return json({
				ok: true,
				acao,
				mensagem:
					sessoesEncerradas === 0
						? 'Nenhum aparelho estava conectado.'
						: sessoesEncerradas === 1
							? '1 aparelho desconectado.'
							: `${sessoesEncerradas} aparelhos desconectados.`,
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'desativar': {
			if (conta.disabledAt) {
				return json({ ok: true, acao, mensagem: 'O acesso já estava desativado.' });
			}
			let encerradas = 0;
			await banco.transaction(async (tx) => {
				await tx
					.update(userAccount)
					.set({ disabledAt: agora, updatedAt: agora })
					.where(eq(userAccount.id, conta.id));
				({ sessoesEncerradas: encerradas } = await encerrarAcessos(tx, {
					personId: alvo.id,
					contaId: conta.id
				}));
			});
			await encerrarPedidoDeSenha(banco, pedido);
			await registrar(banco, ctx, conta, 'auth.acesso_desativado', {
				sessoesEncerradas: encerradas
			});
			return json({
				ok: true,
				acao,
				mensagem: 'Acesso desativado. A pessoa continua no cadastro e pode ser reativada.',
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'reativar': {
			await banco
				.update(userAccount)
				.set({ disabledAt: null, failedAttempts: 0, lockedUntil: null, updatedAt: agora })
				.where(eq(userAccount.id, conta.id));
			await registrar(banco, ctx, conta, 'auth.acesso_reativado');
			return json({
				ok: true,
				acao,
				mensagem: conta.passwordHash
					? 'Acesso reativado. A pessoa entra com a senha de antes.'
					: 'Acesso reativado. Envie um convite para a pessoa criar a senha.',
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'contato': {
			const email = dados.email;
			const telefone = dados.telefone;
			if (!email && !telefone) {
				return json(
					{
						erro: 'Informe o e-mail ou o telefone com que a pessoa vai entrar.',
						campo: 'telefone'
					},
					{ status: 400 }
				);
			}
			const emUso = await buscarContatoEmUso(banco, { email, telefone }, alvo.id);
			if (emUso) {
				return json(
					{
						erro: mensagemContatoEmUso(emUso, ctx.actor.teamId),
						campo: emUso.campo,
						codigo: 'contato_em_uso'
					},
					{ status: 409 }
				);
			}
			const campos = [
				...(email !== conta.email ? ['email'] : []),
				...(telefone !== conta.phone ? ['telefone'] : [])
			];
			if (campos.length === 0) {
				return json({ ok: true, acao, mensagem: 'Nada mudou.' });
			}
			await banco
				.update(userAccount)
				.set({
					email,
					phone: telefone,
					...(email !== conta.email ? { emailVerifiedAt: null } : {}),
					updatedAt: agora
				})
				.where(eq(userAccount.id, conta.id));
			// Só quais campos mudaram: contato não vai para a auditoria (RN-28).
			await registrar(banco, ctx, conta, 'auth.contato_alterado', { campos });
			return json({
				ok: true,
				acao,
				mensagem: 'Contato de login atualizado. Avise a pessoa de como entrar agora.',
				login: { email, telefone: telefone ? formatarTelefone(telefone) : null },
				estado: await estadoAtual(banco, alvo.id)
			});
		}

		case 'remover_acesso': {
			await banco.transaction(async (tx) => {
				await encerrarAcessos(tx, { personId: alvo.id, contaId: conta.id });
				await encerrarPedidoDeSenha(tx, pedido);
				// As sessões caem junto (ON DELETE CASCADE).
				await tx.delete(userAccount).where(eq(userAccount.id, conta.id));
			});
			await registrar(banco, ctx, conta, 'auth.acesso_removido', {
				tinhaSenha: Boolean(conta.passwordHash)
			});
			return json({
				ok: true,
				acao,
				mensagem:
					'Acesso removido. A pessoa continua no cadastro; para voltar a entrar, envie um novo convite.',
				estado: 'sem_acesso'
			});
		}

		case 'dispensar_pedido': {
			if (!conta.passwordRequestedAt) {
				return json({ ok: true, acao, mensagem: 'O pedido já tinha sido resolvido.' });
			}
			await encerrarPedidoDeSenha(banco, pedido);
			await registrar(banco, ctx, conta, 'auth.pedido_senha_dispensado');
			return json({
				ok: true,
				acao,
				mensagem: 'Pedido dispensado. A senha da pessoa continua a mesma.',
				estado: await estadoAtual(banco, alvo.id)
			});
		}
	}
}
