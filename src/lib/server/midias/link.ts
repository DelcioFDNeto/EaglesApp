import { createHmac, timingSafeEqual } from 'node:crypto';
import type { VarianteMidia } from '$shared/midias';

/** Quanto tempo um link de foto ou vídeo vale depois de entregue ao app. */
export const VALIDADE_LINK_MS = 30 * 60 * 1000;

const VARIANTES: readonly VarianteMidia[] = ['grande', 'miniatura', 'video', 'capa'];

export type DadosLink = {
	midiaId: string;
	variante: VarianteMidia;
	personId: string;
	/** Instante (ms desde 1970) a partir do qual o link não vale mais. */
	expiraEm: number;
};

function assinatura(payload: string, segredo: string): Buffer {
	return createHmac('sha256', segredo).update(payload).digest();
}

/** `<payload JSON em base64url>.<HMAC-SHA256 do payload em base64url>`. */
export function assinarLink(d: DadosLink, segredo: string): string {
	const payload = Buffer.from(
		JSON.stringify({
			midiaId: d.midiaId,
			variante: d.variante,
			personId: d.personId,
			expiraEm: d.expiraEm
		})
	).toString('base64url');
	return `${payload}.${assinatura(payload, segredo).toString('base64url')}`;
}

/** Os dados do link, ou `null` se a assinatura não confere, se venceu ou se o conteúdo é inválido. */
export function verificarLink(
	token: string,
	segredo: string,
	agora: number = Date.now()
): Omit<DadosLink, 'expiraEm'> | null {
	const partes = token.split('.');
	if (partes.length !== 2) return null;
	const [payload, recebida] = partes as [string, string];
	if (!payload || !recebida) return null;

	const certa = assinatura(payload, segredo);
	const veio = Buffer.from(recebida, 'base64url');
	if (veio.length !== certa.length || !timingSafeEqual(veio, certa)) return null;

	let dados: unknown;
	try {
		dados = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
	} catch {
		return null;
	}
	if (typeof dados !== 'object' || dados === null) return null;
	const { midiaId, variante, personId, expiraEm } = dados as Record<string, unknown>;
	if (
		typeof midiaId !== 'string' ||
		typeof personId !== 'string' ||
		typeof expiraEm !== 'number' ||
		!VARIANTES.includes(variante as VarianteMidia)
	) {
		return null;
	}
	if (agora >= expiraEm) return null;
	return { midiaId, variante: variante as VarianteMidia, personId };
}

/** Caminho da API para uma versão da mídia, com link assinado que vale 30 minutos. */
export function urlDaMidia(
	midiaId: string,
	variante: VarianteMidia,
	personId: string,
	segredo: string,
	agora: number = Date.now()
): string {
	const t = assinarLink(
		{ midiaId, variante, personId, expiraEm: agora + VALIDADE_LINK_MS },
		segredo
	);
	return `/api/midias/${midiaId}/${variante}?t=${t}`;
}
