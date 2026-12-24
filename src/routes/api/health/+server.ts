import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '$server/db';
import { modeloDePe } from '$server/ia/local';
import type { RequestHandler } from './$types';

/**
 * Verificação de saúde.
 *
 * PERMISSÃO: pública por necessidade — o Caddy, o CI e o vigia do n8n
 * consultam sem credencial.
 *
 * Por isso não devolve versão, host, contagem de registros nem nada que ajude
 * alguém a mapear o sistema. Só responde "de pé" ou "não".
 *
 * Com `?ia=1`, diz o mesmo do modelo que roda no servidor (`null` se ninguém o
 * usa). Só o vigia pede: a verificação do container não pode esperar por ele.
 */
export const GET: RequestHandler = async ({ url }) => {
	const inicio = Date.now();

	try {
		await db().execute(sql`select 1`);
	} catch {
		return json({ status: 'degradado', banco: false }, { status: 503 });
	}
	const latenciaMs = Date.now() - inicio;
	const ia = url.searchParams.has('ia') ? { ia: await modeloDePe(db()) } : {};

	return json(
		{ status: 'ok', banco: true, latenciaMs, ...ia },
		{ headers: { 'cache-control': 'no-store' } }
	);
};
