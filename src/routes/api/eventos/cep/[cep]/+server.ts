import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can, groupsWhere } from '$server/policy/policy';
import { consultarEnderecoCep } from '$server/cadastro/cep';
import { formatarCep, formatarEnderecoCep, normalizarCep } from '$shared/local-evento';

/**
 * Consulta de CEP para preenchimento do local de eventos (via servidor/ViaCEP).
 * Exige permissão `event.manage` (global ou de subgrupo).
 */
export const GET = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}

	const { actor } = auth;
	const podeGerenciar = can(actor, 'event.manage') || groupsWhere(actor, 'event.manage').length > 0;
	if (!podeGerenciar) {
		return json({ erro: 'Sem permissão para consultar endereço de eventos.' }, { status: 403 });
	}

	const digitos = normalizarCep(params.cep ?? '');
	if (digitos.length !== 8) {
		return json({ erro: 'Informe um CEP com 8 dígitos.' }, { status: 400 });
	}

	const endereco = await consultarEnderecoCep(digitos);
	if (endereco === undefined) {
		return json(
			{ erro: 'Não foi possível consultar o CEP agora. Preencha o local manualmente.' },
			{ status: 503 }
		);
	}
	if (endereco === null) {
		return json({ erro: 'CEP não encontrado.' }, { status: 404 });
	}

	return json({
		cep: formatarCep(digitos),
		logradouro: endereco.logradouro,
		bairro: endereco.bairro,
		cidade: endereco.cidade,
		uf: endereco.uf,
		formatado: formatarEnderecoCep(endereco)
	});
};
