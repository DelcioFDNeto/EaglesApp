import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { pedidosDeSenha } from '$server/contas/recuperacao';
import { listarContas } from '$server/contas/suporte';
import type { EstadoConta } from '$shared/contas';

/**
 * Contas de acesso da equipe, para a liderança dar suporte (Administração →
 * Contas): quem tem acesso, quem está bloqueado, quem nunca entrou, quem
 * pediu senha nova.
 *
 * PERMISSÃO: `account.manage` (reservada a líderes e Master).
 */
export const GET = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });

	const { actor } = auth;
	if (!can(actor, 'account.manage')) {
		return json({ erro: 'Sem permissão para dar suporte a contas.' }, { status: 403 });
	}

	const [contas, pedidos] = await Promise.all([
		listarContas(banco, actor.teamId),
		pedidosDeSenha(banco, actor)
	]);

	const resumo: Record<EstadoConta, number> = {
		ativo: 0,
		convidado: 0,
		sem_acesso: 0,
		bloqueado: 0,
		desativado: 0
	};
	for (const c of contas) resumo[c.estado]++;

	return json({
		contas: contas.map((c) => ({
			...c,
			eu: c.personId === actor.personId,
			pediuSenhaEm: pedidos.get(c.personId) ?? null
		})),
		resumo,
		total: contas.length,
		podeRemoverPessoas: can(actor, 'person.delete'),
		ehMaster: ehMaster(actor)
	});
};
