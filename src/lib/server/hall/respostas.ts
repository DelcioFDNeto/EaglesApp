/**
 * Respostas da API do Hall da Fama: o resultado dos serviços, a resposta de falha, o corpo
 * validado pelo zod e o ano que vem na rota.
 */
import { json } from '@sveltejs/kit';
import type { z } from 'zod';

export type Resultado<T> =
	| { ok: true; valor: T }
	| { ok: false; status: 400 | 404 | 409; erro: string; problemas?: string[] };

export type Falha = Extract<Resultado<unknown>, { ok: false }>;

export function falha(status: Falha['status'], erro: string, problemas?: string[]): Falha {
	return problemas ? { ok: false, status, erro, problemas } : { ok: false, status, erro };
}

export function responderFalha(f: Falha): Response {
	return json(f.problemas ? { erro: f.erro, problemas: f.problemas } : { erro: f.erro }, {
		status: f.status
	});
}

/**
 * O corpo JSON validado, ou a resposta 400 pronta. Com `dizerQual`, o erro é a primeira mensagem
 * do esquema, escrita para a pessoa ler; sem ele, "Dados inválidos." e os campos em `detalhes`.
 */
export async function lerCorpo<E extends z.ZodType>(
	request: Request,
	esquema: E,
	{ dizerQual = false } = {}
): Promise<{ ok: true; dados: z.infer<E> } | { ok: false; resposta: Response }> {
	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return {
			ok: false,
			resposta: json({ erro: 'Corpo da requisição inválido.' }, { status: 400 })
		};
	}
	const lido = esquema.safeParse(corpo);
	if (!lido.success) {
		return {
			ok: false,
			resposta: json(
				dizerQual
					? { erro: lido.error.issues[0]!.message }
					: { erro: 'Dados inválidos.', detalhes: lido.error.flatten().fieldErrors },
				{ status: 400 }
			)
		};
	}
	return { ok: true, dados: lido.data };
}

/** O ano de uma rota (`/premiacoes/2025`) ou de `?ano=`: um inteiro de 4 dígitos, ou null. */
export function lerAnoDaRota(param: string | undefined): number | null {
	return param !== undefined && /^\d{4}$/.test(param) ? Number(param) : null;
}
