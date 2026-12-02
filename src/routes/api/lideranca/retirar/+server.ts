import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { ehMaster } from '$server/lideranca/regras';
import { retirarLiderancaDaPessoa } from '$server/lideranca/mandatos';

/**
 * Retira a liderança de uma pessoa imediatamente, sem exigir sucessor.
 *
 * PERMISSÃO: `rbac.manage` + exclusivo do Master (`ehMaster`). Encerra o
 * mandato aberto (se houver), remove o papel `lider` e garante o retorno a
 * `membro`, tudo auditado em `lideranca.encerrado`.
 */

const schema = z.object({
	personId: z.string().uuid('Pessoa inválida.')
});

export const POST = async ({ request, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) return json({ erro: 'Não autenticado' }, { status: 401 });
	if (!can(auth.actor, 'rbac.manage') || !ehMaster(auth.actor)) {
		return json(
			{ erro: 'Só o Master pode retirar a liderança diretamente.', codigo: 'apenas_master' },
			{ status: 403 }
		);
	}

	const parsed = schema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return json({ erro: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }, { status: 400 });
	}

	const resultado = await retirarLiderancaDaPessoa(banco, auth.actor, parsed.data.personId);
	if (!resultado.ok) {
		return json({ erro: resultado.erro, codigo: resultado.codigo }, { status: resultado.status });
	}

	const primeiro = resultado.nome.trim().split(/\s+/)[0] ?? resultado.nome;
	return json({
		ok: true,
		mensagem: `Liderança de ${primeiro} retirada. A pessoa voltou a ter acesso de membro.`
	});
};
