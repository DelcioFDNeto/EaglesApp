import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import {
	resolverConfigWhatsappParaTeste,
	salvarConfigWhatsappSchema
} from '$server/whatsapp/config';
import {
	enviarMensagemWhatsapp,
	listarGruposWhatsapp,
	obterQrCodeWhatsapp,
	verificarConexaoWhatsapp
} from '$server/whatsapp/servico';

const acaoWhatsappSchema = z.discriminatedUnion('acao', [
	z.object({
		acao: z.literal('status'),
		config: salvarConfigWhatsappSchema.partial().optional()
	}),
	z.object({
		acao: z.literal('qr'),
		config: salvarConfigWhatsappSchema.partial().optional()
	}),
	z.object({
		acao: z.literal('grupos'),
		config: salvarConfigWhatsappSchema.partial().optional()
	}),
	z.object({
		acao: z.literal('enviar_teste'),
		destino: z
			.string()
			.trim()
			.min(8, 'Informe o número (DDD + telefone) ou JID do grupo.')
			.max(160),
		mensagem: z.string().trim().max(1000).optional(),
		config: salvarConfigWhatsappSchema.partial().optional()
	})
]);

/**
 * Ações de diagnóstico e pareamento da conexão WhatsApp (exclusivo Master):
 *   - `status`: verifica estado da instância/API;
 *   - `qr`: obtém QR Code / código de pareamento (Evolution / UAZAPI);
 *   - `grupos`: carrega grupos do WhatsApp conectados para mapeamento;
 *   - `enviar_teste`: dispara uma mensagem de teste real.
 */
export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	if (!can(actor, 'settings.manage') || !ehMaster(actor)) {
		return json(
			{ erro: 'Somente o administrador do sistema pode testar a conexão com o WhatsApp.' },
			{ status: 403 }
		);
	}

	const parsed = acaoWhatsappSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json(
			{ erro: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos.' },
			{ status: 400 }
		);
	}

	const dados = parsed.data;
	const resolvido = await resolverConfigWhatsappParaTeste(banco, actor.teamId, dados.config);
	if (!resolvido.ok) {
		return json({ ok: false, erro: resolvido.erro }, { status: 400 });
	}

	if (dados.acao === 'status') {
		const res = await verificarConexaoWhatsapp(resolvido.config);
		return json(res, { status: res.ok ? 200 : 502 });
	}

	if (dados.acao === 'qr') {
		const res = await obterQrCodeWhatsapp(resolvido.config);
		return json(res, { status: res.ok ? 200 : 400 });
	}

	if (dados.acao === 'grupos') {
		const res = await listarGruposWhatsapp(resolvido.config);
		return json(res, { status: res.ok ? 200 : 400 });
	}

	const texto =
		dados.mensagem?.trim() ||
		'Teste de conexão direta do Eagles App. Se esta mensagem chegou, o envio pelo WhatsApp está pronto!';
	const envio = await enviarMensagemWhatsapp(banco, {
		teamId: actor.teamId,
		destino: dados.destino,
		mensagem: texto,
		tipo: 'teste',
		actorPersonId: actor.personId,
		config: resolvido.config
	});

	if (!envio.ok) {
		return json({ ok: false, erro: envio.erro }, { status: 502 });
	}

	return json({ ok: true, mensagem: 'Mensagem de teste enviada pelo WhatsApp.' });
};
