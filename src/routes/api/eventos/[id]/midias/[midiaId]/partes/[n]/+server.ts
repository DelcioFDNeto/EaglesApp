import { json } from '@sveltejs/kit';
import { db } from '$server/db';
import { autenticarAtor } from '$lib/server/auth/middleware';
import { can } from '$server/policy/policy';
import { clienteMidias } from '$server/midias/cliente';
import { respostaDeFalhaDasMidias } from '$server/midias/resposta';
import { eventoDasMidias, midiaDoEvento, semAcessoAoEvento } from '$server/midias/momentos';
import { TAMANHO_PARTE } from '$shared/midias';

/** Tamanho certo da parte `n`: as do meio têm 5 MB; a última, o que sobra. */
function tamanhoDaParte(n: number, partes: number, bytes: number): number {
	return n < partes - 1 ? TAMANHO_PARTE : bytes - (partes - 1) * TAMANHO_PARTE;
}

/**
 * Uma parte do arquivo (corpo binário de até 5 MB). Só quem começou o envio
 * manda as partes, e só enquanto a mídia está em `enviando`. A parte vai direto
 * para a quarentena do serviço de mídias; a API não abre o arquivo.
 */
export const PUT = async ({ request, params, locals }) => {
	const banco = db();
	const auth = await autenticarAtor(request, banco, locals?.actor);
	if (!auth) {
		return json({ erro: 'Não autenticado' }, { status: 401 });
	}
	const { actor } = auth;
	const evento = await eventoDasMidias(banco, actor, params.id);
	if (evento instanceof Response) return evento;
	const gerencia = can(actor, 'event.manage', { groupId: evento.groupId });
	const negado = await semAcessoAoEvento(banco, actor, evento, gerencia);
	if (negado) return negado;

	const midia = await midiaDoEvento(banco, evento.id, params.midiaId);
	if (midia instanceof Response) return midia;
	if (midia.enviadoPorPersonId !== actor.personId) {
		return json({ erro: 'Este envio é de outra pessoa.' }, { status: 403 });
	}
	if (midia.situacao !== 'enviando') {
		return json({ erro: 'Este arquivo já foi enviado.' }, { status: 409 });
	}

	const n = /^\d{1,3}$/.test(params.n ?? '') ? Number(params.n) : -1;
	if (n < 0 || n >= midia.partesEsperadas) {
		return json({ erro: 'Parte do arquivo inválida.' }, { status: 400 });
	}
	const esperado = tamanhoDaParte(n, midia.partesEsperadas, midia.bytesDeclarados);
	const declarado = Number(request.headers.get('content-length') ?? '0');
	if (declarado > TAMANHO_PARTE) {
		return json({ erro: 'Parte do arquivo maior que 5 MB.' }, { status: 413 });
	}
	const corpo = new Uint8Array(await request.arrayBuffer());
	if (corpo.byteLength !== esperado) {
		return json({ erro: 'Esta parte não tem o tamanho esperado.' }, { status: 400 });
	}

	try {
		await clienteMidias().enviarParte(midia.id, n, corpo);
	} catch (e) {
		const resposta = respostaDeFalhaDasMidias(e, 'o arquivo');
		if (resposta) return resposta;
		throw e;
	}
	return new Response(null, { status: 204 });
};
