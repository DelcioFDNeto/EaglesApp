import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { checkRateLimit, RULES } from '$server/auth/ratelimit';
import { atenderPedidoDeSenha } from '$server/contas/recuperacao';
import { lerContatoDeLogin } from '$server/pessoas/contato';

/**
 * Pedido de senha nova, com o e-mail ou o telefone de login.
 *
 * PERMISSÃO: pública (quem esqueceu a senha não tem como se autenticar).
 *
 * A resposta é sempre a mesma e sai antes de procurar a conta. Qualquer
 * diferença, até a demora do envio, diria quais contatos têm conta no Eagles.
 */

const RESPOSTA = {
	ok: true,
	mensagem:
		'Se esse contato tiver uma conta, o link chega em alguns minutos por e-mail ou WhatsApp. ' +
		'Se o app não conseguir enviar, a liderança recebe o pedido.'
};

export const POST = async ({ request, getClientAddress }) => {
	const corpo = await request.json().catch(() => null);
	// O app anterior manda `email`.
	const contato = lerContatoDeLogin(corpo?.identificador ?? corpo?.email);
	if (!contato) {
		return json({ erro: 'Informe seu e-mail ou o telefone com DDD.' }, { status: 400 });
	}

	const ip = getClientAddress();
	if (!checkRateLimit(`reset:ip:${ip}`, RULES.resetPorIp).allowed) {
		return json({ erro: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
	}

	void atenderPedidoDeSenha(db(), contato, {
		ip,
		userAgent: request.headers.get('user-agent')
	}).catch((erro) => console.error('[RESET] falha ao atender o pedido de senha', erro));

	return json(RESPOSTA);
};
