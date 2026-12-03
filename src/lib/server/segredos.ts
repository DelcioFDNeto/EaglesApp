import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Criptografia autenticada (AES-256-GCM) para segredos de integrações guardados
 * na tabela `setting` (chaves de provedores de IA, chave privada VAPID e tokens
 * da conexão direta com WhatsApp).
 *
 * A chave simétrica de 32 bytes é derivada via HKDF-SHA256 de `APP_ENCRYPTION_KEY`
 * (preferencial) ou `JWT_SECRET` (já obrigatório em produção na VPS). Em
 * desenvolvimento/testes sem variável definida, gera um segredo efêmero por
 * processo — idêntico ao padrão de `$server/auth/jwt`.
 */

const PREFIXO = 'enc:v1:';
const ALGORITMO = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

let chaveDevEfemera: Buffer | null = null;

function chaveMestra(): Buffer {
	const bruto = process.env.APP_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim();
	if (bruto && bruto.length >= 16) {
		return Buffer.from(
			hkdfSync('sha256', Buffer.from(bruto, 'utf8'), 'eagles-integracoes-v1', 'aes-256-gcm', 32)
		);
	}

	if (process.env.NODE_ENV !== 'production') {
		chaveDevEfemera ??= randomBytes(32);
		return chaveDevEfemera;
	}

	throw new Error(
		'APP_ENCRYPTION_KEY ou JWT_SECRET precisa estar definida em produção para proteger segredos de integrações.'
	);
}

/** Criptografa uma string secreta em texto cifrado autenticado `enc:v1:<iv>:<tag>:<ct>`. */
export function criptografarSegredo(texto: string): string {
	const limpo = texto.trim();
	if (!limpo) return '';
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv(ALGORITMO, chaveMestra(), iv);
	const cifrado = Buffer.concat([cipher.update(limpo, 'utf8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return `${PREFIXO}${iv.toString('base64')}:${tag.toString('base64')}:${cifrado.toString('base64')}`;
}

/**
 * Descriptografa um segredo gerado por `criptografarSegredo`.
 * Retorna `null` se o valor estiver vazio, corrompido ou cifrado com outra chave.
 */
export function descriptografarSegredo(valor: string | null | undefined): string | null {
	if (!valor || typeof valor !== 'string') return null;
	if (!valor.startsWith(PREFIXO)) return null;

	const partes = valor.slice(PREFIXO.length).split(':');
	if (partes.length !== 3) return null;

	try {
		const iv = Buffer.from(partes[0]!, 'base64');
		const tag = Buffer.from(partes[1]!, 'base64');
		const ct = Buffer.from(partes[2]!, 'base64');
		if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) return null;

		const decipher = createDecipheriv(ALGORITMO, chaveMestra(), iv);
		decipher.setAuthTag(tag);
		const aberto = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
		return aberto.length > 0 ? aberto : null;
	} catch {
		return null;
	}
}

/**
 * Mascara uma chave para exibição segura na tela do Master (nunca devolve o valor inteiro).
 */
export function mascararSegredo(segredo: string | null | undefined): string | null {
	if (!segredo) return null;
	const limpo = segredo.trim();
	if (!limpo) return null;
	if (limpo.length <= 6) return '••••••';
	return `••••${limpo.slice(-4)}`;
}

/**
 * Valida URL de serviço externo ou container interno (Ollama, Evolution API, Webhook).
 *
 * Permite `https://` e `http://` (necessário para Ollama/Evolution na rede interna
 * do Docker/Easypanel ou localhost em desenvolvimento), mas bloqueia endereços de
 * metadados de nuvem (169.254.0.0/16, fd00:ec2::254, fe80::, 0.0.0.0) e esquemas
 * perigosos (`file:`, `javascript:`, `gopher:`, etc.).
 */
export function validarUrlIntegracao(
	urlBruta: string,
	options?: { exigirHttps?: boolean }
): { ok: true; url: string } | { ok: false; erro: string } {
	const limpa = urlBruta.trim().replace(/\/+$/, '');
	if (!limpa) return { ok: false, erro: 'Informe a URL do serviço.' };

	let parsed: URL;
	try {
		parsed = new URL(limpa);
	} catch {
		return { ok: false, erro: 'URL inválida. Use o formato https://... ou http://...' };
	}

	if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
		return { ok: false, erro: 'A URL precisa começar com https:// ou http://.' };
	}
	if (options?.exigirHttps && parsed.protocol !== 'https:') {
		return { ok: false, erro: 'Este provedor exige conexão HTTPS.' };
	}
	if (parsed.username || parsed.password) {
		return {
			ok: false,
			erro: 'Não inclua credenciais na URL; informe a chave/token no campo próprio.'
		};
	}

	const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
	if (
		!host ||
		host === '0.0.0.0' ||
		host === '::' ||
		host.startsWith('169.254.') ||
		host.startsWith('fe80:') ||
		host === 'metadata.google.internal' ||
		host === 'metadata' ||
		host === 'fd00:ec2::254'
	) {
		return { ok: false, erro: 'Endereço de destino bloqueado por segurança.' };
	}

	return { ok: true, url: limpa };
}
