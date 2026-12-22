import { json } from '@sveltejs/kit';
import { count, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '$server/db';
import { cadastroPendente, team } from '$server/db/schema';
import { checkRateLimit, RULES } from '$server/auth/ratelimit';
import { avisarRevisores } from '$server/cadastro/fila';
import { normalizarTelefone, telefoneValido } from '$shared/telefone';

/**
 * "Solicitar acesso", na tela de entrada.
 *
 * PERMISSÃO: pública. O app só entra por convite, e o pedido não dá acesso a nada: ele fica na
 * lista que líderes e conselheiros veem em Pessoas › Cadastros (`$server/cadastro/pedidos`).
 *
 * Proteções: limite por IP, armadilha para robôs e teto de pedidos na lista.
 */

/** Teto da lista: protege o banco e a tela da liderança de um envio em massa. */
const MAX_PEDIDOS = 300;

const schema = z.object({
	nome: z.string().trim().min(2, 'Informe seu nome.').max(120, 'Nome longo demais.'),
	email: z.string().trim().toLowerCase().email('Informe um e-mail válido.').max(200),
	telefone: z
		.string()
		.trim()
		.nullish()
		.transform((v) => v || null)
		.refine((v) => v === null || telefoneValido(v), 'Escreva o número com DDD, ou deixe em branco.')
		.transform((v) => (v === null ? null : normalizarTelefone(v))),
	/** Menor de idade não deixa o próprio contato num formulário público (ADR 0003). */
	maior: z.literal(true, 'Confirme que você tem 18 anos ou mais.'),
	/** Armadilha para robôs: campo escondido que gente não preenche. */
	site: z.string().optional()
});

const RECEBIDO = { ok: true, mensagem: 'Pedido enviado. A liderança vai falar com você.' };

export const POST = async ({ request, getClientAddress }) => {
	if (!checkRateLimit(`cadastro:ip:${getClientAddress()}`, RULES.cadastroPorIp).allowed) {
		return json({ erro: 'Muitas solicitações. Tente de novo mais tarde.' }, { status: 429 });
	}

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		return json(
			{ erro: issue?.message ?? 'Confira os dados.', campo: issue?.path[0] ?? null },
			{ status: 400 }
		);
	}

	const { nome, email, telefone, site } = parsed.data;
	// Robô preencheu o campo escondido: responde como se desse certo e não grava.
	if (site) return json(RECEBIDO);

	const banco = db();
	const [{ outros } = { outros: 0 }] = await banco
		.select({ outros: count() })
		.from(cadastroPendente)
		.where(ne(cadastroPendente.email, email));
	if (Number(outros) >= MAX_PEDIDOS) {
		return json(
			{ erro: 'A lista de pedidos está cheia. Fale com alguém da liderança.' },
			{ status: 429 }
		);
	}

	// Quem pede de novo corrige o próprio pedido, e os 90 dias da limpeza recomeçam. A resposta
	// é a mesma: a rota não conta a ninguém quem já pediu.
	await banco
		.insert(cadastroPendente)
		.values({ nome, email, telefone })
		.onConflictDoUpdate({
			target: cadastroPendente.email,
			set: { nome, criadoEm: new Date(), ...(telefone && { telefone }) }
		});

	// O pedido não diz de que equipe é (quem pede ainda não é de nenhuma), e o app serve uma só.
	for (const { id } of await banco.select({ id: team.id }).from(team)) {
		await avisarRevisores(banco, id, {
			chave: 'pedido-acesso',
			titulo: 'Pedidos de acesso ao app',
			texto: 'Há pedidos esperando resposta em Pessoas.'
		});
	}

	return json(RECEBIDO);
};
