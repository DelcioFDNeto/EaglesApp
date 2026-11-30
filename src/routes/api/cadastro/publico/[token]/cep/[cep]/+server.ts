import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { checkRateLimit, RULES } from '$server/auth/ratelimit';
import { linkPorToken } from '$server/cadastro/link';
import { consultarCep } from '$server/cadastro/cep';
import { normalizarCep } from '$shared/cadastro';

/**
 * Bairro e cidade de um CEP, enquanto a pessoa preenche a ficha (público).
 *
 * Exige um link de cadastro válido: sem isso a rota viraria um proxy aberto
 * para o ViaCEP. A consulta é feita pelo servidor, então só o CEP sai do app.
 */
export const GET = async ({ params, getClientAddress }) => {
	if (!checkRateLimit(`cep:ip:${getClientAddress()}`, RULES.cepPorIp).allowed) {
		return json({ erro: 'Muitas consultas. Tente de novo em alguns minutos.' }, { status: 429 });
	}

	const link = await linkPorToken(db(), params.token);
	if (!link) return json({ erro: 'Link de cadastro inválido.' }, { status: 404 });

	const cep = normalizarCep(params.cep);
	if (!cep) return json({ erro: 'O CEP tem 8 números.' }, { status: 400 });

	const regiao = await consultarCep(cep);
	if (regiao === null) return json({ encontrado: false }, { status: 404 });
	// Sem resposta do serviço: a pessoa segue, e a ficha vai só com o CEP.
	if (regiao === undefined) return json({ encontrado: false, indisponivel: true });

	return json({ encontrado: true, ...regiao });
};
