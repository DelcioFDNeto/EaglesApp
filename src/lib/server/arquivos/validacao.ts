/**
 * Validação e sanitização segura de uploads (§8, §11, §13, §25).
 *
 * Princípios:
 *   - Limite rígido de 3 MB (bate com o CHECK do banco em `file_asset`).
 *   - O MIME confiável é SEMPRE derivado dos magic bytes reais do arquivo,
 *     nunca da extensão nem apenas do header Content-Type enviado pelo cliente.
 *   - Se o cliente informar um MIME incompatível com os magic bytes, rejeitamos.
 *   - Escopo restringe os tipos aceitos (`perfil_foto` e os do Hall aceitam só imagens).
 *   - Nome do arquivo é sanitizado para impedir path traversal e quebra de header.
 */

export const MAX_BYTES = 3 * 1024 * 1024; // 3 MB (3.145.728 bytes)
export const MAX_BYTES_AUDIO_AWARD = 12 * 1024 * 1024; // 12 MB (12.582.912 bytes)

export function limiteBytesDoEscopo(scope?: unknown): number {
	return scope === 'award_audio' ? MAX_BYTES_AUDIO_AWARD : MAX_BYTES;
}

function mensagemLimiteBytes(limite: number): string {
	const mb = Math.round(limite / (1024 * 1024));
	return `O arquivo excede o limite máximo de ${mb} MB.`;
}

export const ESCOPOS_VALIDOS = [
	'perfil_foto',
	'comprovante',
	'evento_anexo',
	'consentimento',
	// Hall da Fama: a arte do evento no quadro do troféu, as fotos do troféu e os áudios do Awards.
	'trofeu_arte',
	'trofeu_foto',
	'award_audio',
	// Arte do convite do evento: só entra pela rota do convite, já limpa pelo container de mídias.
	'evento_convite',
	// Foto de quem não tem cadastro no Eagles Awards: só entra por /api/hall/fotos, já limpa.
	'award_foto',
	// Foto de um retrato do Hall dos Líderes: entra pela mesma rota.
	'lider_foto'
] as const;
export type EscopoArquivo = (typeof ESCOPOS_VALIDOS)[number];

/** A arte e as fotos dos troféus: só imagens, comprimidas para 1200 px. */
export function ehEscopoDoHall(scope: string): scope is 'trofeu_arte' | 'trofeu_foto' {
	return scope === 'trofeu_arte' || scope === 'trofeu_foto';
}

/** A foto de um nome digitado do Eagles Awards (quem não tem cadastro no app). */
export function ehEscopoFotoAward(scope: string): scope is 'award_foto' {
	return scope === 'award_foto';
}

/** A foto de um retrato do Hall dos Líderes. */
export function ehEscopoFotoLider(scope: string): scope is 'lider_foto' {
	return scope === 'lider_foto';
}

/** Áudios personalizados da cerimônia do Eagles Awards (MP3, WAV, OGG, M4A, WebM). */
export function ehEscopoAudioHall(scope: string): scope is 'award_audio' {
	return scope === 'award_audio';
}

export const MIMES_PERMITIDOS = [
	'image/jpeg',
	'image/png',
	'image/webp',
	'application/pdf',
	'audio/mpeg',
	'audio/wav',
	'audio/ogg',
	'audio/mp4',
	'audio/webm'
] as const;
export type MimePermitido = (typeof MIMES_PERMITIDOS)[number];

export const MIMES_IMAGEM: readonly MimePermitido[] = ['image/jpeg', 'image/png', 'image/webp'];
export const MIMES_DOCUMENTO: readonly MimePermitido[] = [
	'image/jpeg',
	'image/png',
	'image/webp',
	'application/pdf'
];
export const MIMES_AUDIO: readonly MimePermitido[] = [
	'audio/mpeg',
	'audio/wav',
	'audio/ogg',
	'audio/mp4',
	'audio/webm'
];

export const MIMES_POR_ESCOPO: Record<EscopoArquivo, readonly MimePermitido[]> = {
	perfil_foto: MIMES_IMAGEM,
	comprovante: MIMES_DOCUMENTO,
	evento_anexo: MIMES_DOCUMENTO,
	// Termo de consentimento assinado: foto do papel ou PDF (ADR 0003).
	consentimento: MIMES_DOCUMENTO,
	trofeu_arte: MIMES_IMAGEM,
	trofeu_foto: MIMES_IMAGEM,
	award_audio: MIMES_AUDIO,
	evento_convite: MIMES_IMAGEM,
	award_foto: MIMES_IMAGEM,
	lider_foto: MIMES_IMAGEM
};

const EXTENSAO_POR_MIME: Record<MimePermitido, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'application/pdf': 'pdf',
	'audio/mpeg': 'mp3',
	'audio/wav': 'wav',
	'audio/ogg': 'ogg',
	'audio/mp4': 'm4a',
	'audio/webm': 'webm'
};

export const ARQUIVO_URL_INTERNA_RE =
	/^\/api\/arquivos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ehEscopoArquivo(valor: unknown): valor is EscopoArquivo {
	return typeof valor === 'string' && (ESCOPOS_VALIDOS as readonly string[]).includes(valor);
}

/**
 * Valida URL de foto de perfil: aceita vazio (para remover), caminho interno
 * seguro `/api/arquivos/<uuid>` ou URL externa `http://`/`https://`.
 */
export function ehUrlFotoValida(valor: string): boolean {
	if (valor === '') return true;
	if (ARQUIVO_URL_INTERNA_RE.test(valor)) return true;
	try {
		const url = new URL(valor);
		return url.protocol === 'https:' || url.protocol === 'http:';
	} catch {
		return false;
	}
}

/**
 * Detecta o MIME real inspecionando os magic bytes iniciais do buffer:
 *   - JPEG: FF D8 FF
 *   - PNG:  89 50 4E 47 0D 0A 1A 0A
 *   - WebP: "RIFF" (0..3) e "WEBP" (8..11)
 *   - PDF:  "%PDF-" (0..4)
 */
export function detectarMimePorMagicBytes(bytes: Uint8Array): MimePermitido | null {
	if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return 'image/jpeg';
	}

	if (
		bytes.length >= 8 &&
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47 &&
		bytes[4] === 0x0d &&
		bytes[5] === 0x0a &&
		bytes[6] === 0x1a &&
		bytes[7] === 0x0a
	) {
		return 'image/png';
	}

	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 && // R
		bytes[1] === 0x49 && // I
		bytes[2] === 0x46 && // F
		bytes[3] === 0x46 && // F
		bytes[8] === 0x57 && // W
		bytes[9] === 0x45 && // E
		bytes[10] === 0x42 && // B
		bytes[11] === 0x50 // P
	) {
		return 'image/webp';
	}

	if (
		bytes.length >= 5 &&
		bytes[0] === 0x25 && // %
		bytes[1] === 0x50 && // P
		bytes[2] === 0x44 && // D
		bytes[3] === 0x46 && // F
		bytes[4] === 0x2d // -
	) {
		return 'application/pdf';
	}

	// WAV: "RIFF" (0..3) e "WAVE" (8..11)
	if (
		bytes.length >= 12 &&
		bytes[0] === 0x52 &&
		bytes[1] === 0x49 &&
		bytes[2] === 0x46 &&
		bytes[3] === 0x46 &&
		bytes[8] === 0x57 &&
		bytes[9] === 0x41 &&
		bytes[10] === 0x56 &&
		bytes[11] === 0x45
	) {
		return 'audio/wav';
	}

	// OGG: "OggS" (0..3)
	if (
		bytes.length >= 4 &&
		bytes[0] === 0x4f &&
		bytes[1] === 0x67 &&
		bytes[2] === 0x67 &&
		bytes[3] === 0x53
	) {
		return 'audio/ogg';
	}

	// WebM / Matroska: EBML header 1A 45 DF A3
	if (
		bytes.length >= 4 &&
		bytes[0] === 0x1a &&
		bytes[1] === 0x45 &&
		bytes[2] === 0xdf &&
		bytes[3] === 0xa3
	) {
		return 'audio/webm';
	}

	// M4A / MP4 áudio: "ftyp" (4..7) com brand ISO/M4A conhecido
	if (
		bytes.length >= 12 &&
		bytes[4] === 0x66 &&
		bytes[5] === 0x74 &&
		bytes[6] === 0x79 &&
		bytes[7] === 0x70
	) {
		const brand = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
		if (
			brand === 'M4A ' ||
			brand === 'M4B ' ||
			brand === 'isom' ||
			brand === 'iso2' ||
			brand === 'mp41' ||
			brand === 'mp42' ||
			brand === 'dash' ||
			brand === '3gp4' ||
			brand === '3gp5'
		) {
			return 'audio/mp4';
		}
	}

	// MP3 com tag ID3v2 ("ID3")
	if (
		bytes.length >= 5 &&
		bytes[0] === 0x49 &&
		bytes[1] === 0x44 &&
		bytes[2] === 0x33 &&
		bytes[3]! <= 4 &&
		bytes[4] === 0
	) {
		return 'audio/mpeg';
	}

	// MP3 sem tag ID3 (frame sync MPEG válido; JPEG FF D8 FF já foi descartado acima)
	if (
		bytes.length >= 4 &&
		bytes[0] === 0xff &&
		(bytes[1]! & 0xe0) === 0xe0 &&
		(bytes[1]! & 0x18) !== 0x08 &&
		(bytes[1]! & 0x06) !== 0x00 &&
		(bytes[2]! & 0xf0) !== 0xf0 &&
		(bytes[2]! & 0x0c) !== 0x0c
	) {
		return 'audio/mpeg';
	}

	return null;
}

/**
 * Sanitiza o nome de arquivo enviado pelo usuário:
 *   - remove separadores de caminho e segmentos de diretório (`/` e `\`)
 *   - remove caracteres de controle (0x00–0x1F, 0x7F)
 *   - mantém apenas caracteres ASCII/latinos seguros (`a-z`, `A-Z`, `0-9`, `À-ÿ`, `.`, `-`, `_`, espaço)
 *   - impede sequências `..` e limita o comprimento a 120 caracteres.
 */
export function sanitizarNomeArquivo(nome: string, mimeFallback?: MimePermitido): string {
	const somenteBase = nome.split(/[/\\]/).pop() ?? '';

	const limpo = somenteBase
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.replace(/[^a-zA-Z0-9\u00C0-\u00FF._ -]/g, '_')
		.replace(/\.{2,}/g, '.')
		.replace(/\s+/g, ' ')
		.replace(/^[.\s_-]+/, '')
		.replace(/[\s.]+$/, '');

	if (!limpo) {
		const ext = mimeFallback ? `.${EXTENSAO_POR_MIME[mimeFallback]}` : '';
		return `arquivo${ext}`;
	}

	if (limpo.length <= 120) {
		return limpo;
	}

	const ultimoPonto = limpo.lastIndexOf('.');
	if (ultimoPonto > 0 && limpo.length - ultimoPonto <= 10) {
		const ext = limpo.slice(ultimoPonto);
		const base = limpo.slice(0, 120 - ext.length).replace(/[\s.]+$/, '');
		return `${base || 'arquivo'}${ext}`;
	}

	return limpo.slice(0, 120).replace(/[\s.]+$/, '') || 'arquivo';
}

/**
 * Gera valor seguro para o cabeçalho `Content-Disposition: inline` (RFC 6266).
 * O parâmetro `filename` usa apenas ASCII seguro para evitar erro de ByteString.
 */
export function cabecalhoContentDisposition(filename: string): string {
	const seguro = sanitizarNomeArquivo(filename);
	const ascii =
		seguro
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^a-zA-Z0-9._ -]/g, '_')
			.trim() || 'arquivo';

	if (ascii === seguro) {
		return `inline; filename="${ascii}"`;
	}
	return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(seguro)}`;
}

function normalizarMimeDeclarado(mimeType: string | undefined | null): string | null {
	if (!mimeType) return null;
	const base = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
	if (!base || base === 'application/octet-stream') return null;
	if (base === 'image/jpg') return 'image/jpeg';
	if (base === 'audio/mp3' || base === 'audio/x-mpeg' || base === 'audio/mpeg3') {
		return 'audio/mpeg';
	}
	if (base === 'audio/x-wav' || base === 'audio/wave' || base === 'audio/vnd.wave') {
		return 'audio/wav';
	}
	if (
		base === 'audio/x-m4a' ||
		base === 'audio/m4a' ||
		base === 'audio/aac' ||
		base === 'video/mp4'
	) {
		return 'audio/mp4';
	}
	if (base === 'application/ogg' || base === 'audio/opus') {
		return 'audio/ogg';
	}
	if (base === 'video/webm') {
		return 'audio/webm';
	}
	return base;
}

export type ResultadoValidacaoArquivo =
	| {
			ok: true;
			bytes: Uint8Array;
			dataBase64: string;
			mimeType: MimePermitido;
			filename: string;
			sizeBytes: number;
	  }
	| {
			ok: false;
			erro: string;
	  };

/**
 * Valida conteúdo binário, tamanho, magic bytes, coerência de MIME e escopo.
 */
export function validarArquivo(params: {
	bytes: Uint8Array;
	filename: string;
	mimeType?: string | null;
	scope: EscopoArquivo;
}): ResultadoValidacaoArquivo {
	const { bytes, filename, mimeType, scope } = params;

	if (bytes.length === 0) {
		return { ok: false, erro: 'O arquivo enviado está vazio.' };
	}

	const limite = limiteBytesDoEscopo(scope);
	if (bytes.length > limite) {
		return { ok: false, erro: mensagemLimiteBytes(limite) };
	}

	const mimeReal = detectarMimePorMagicBytes(bytes);
	if (!mimeReal) {
		return {
			ok: false,
			erro: 'Formato de arquivo não permitido ou conteúdo incompatível com um arquivo válido.'
		};
	}

	const mimeDeclarado = normalizarMimeDeclarado(mimeType);
	if (mimeDeclarado && mimeDeclarado !== mimeReal) {
		return {
			ok: false,
			erro: 'O tipo MIME informado não corresponde ao conteúdo real do arquivo.'
		};
	}

	if (!MIMES_POR_ESCOPO[scope].includes(mimeReal)) {
		return {
			ok: false,
			erro:
				scope === 'perfil_foto'
					? 'Foto de perfil aceita apenas imagens JPEG, PNG ou WebP.'
					: ehEscopoDoHall(scope)
						? 'O Hall da Fama aceita apenas imagens JPEG, PNG ou WebP.'
						: ehEscopoAudioHall(scope)
							? 'Áudio do Eagles Awards aceita apenas MP3, WAV, OGG, M4A ou WebM.'
							: 'Tipo de arquivo não permitido para este escopo.'
		};
	}

	const nomeSeguro = sanitizarNomeArquivo(filename, mimeReal);
	const dataBase64 = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString(
		'base64'
	);

	return {
		ok: true,
		bytes,
		dataBase64,
		mimeType: mimeReal,
		filename: nomeSeguro,
		sizeBytes: bytes.length
	};
}

export type DecodificacaoBase64 = { ok: true; bytes: Uint8Array } | { ok: false; erro: string };

function maxBase64Chars(maxBytes: number): number {
	return Math.ceil((maxBytes + 1) * (4 / 3)) + 16;
}

/**
 * Decodifica string base64 (com ou sem prefixo data URI), rejeitando payloads
 * vazios, malformados ou acima do limite antes de alocar grandes buffers.
 */
export function decodificarBase64(bruto: string, maxBytes = MAX_BYTES): DecodificacaoBase64 {
	const semPrefixo = bruto.trim().replace(/^data:[a-z0-9/+.-]+;base64,/i, '');
	const limpo = semPrefixo.replace(/\s+/g, '');

	if (limpo.length === 0) {
		return { ok: false, erro: 'O arquivo enviado está vazio.' };
	}

	if (limpo.length > maxBase64Chars(maxBytes)) {
		return { ok: false, erro: mensagemLimiteBytes(maxBytes) };
	}

	if (limpo.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(limpo)) {
		return { ok: false, erro: 'Conteúdo do arquivo em base64 inválido.' };
	}

	const buf = Buffer.from(limpo, 'base64');
	if (buf.length === 0) {
		return { ok: false, erro: 'O arquivo enviado está vazio.' };
	}

	if (buf.length > maxBytes) {
		return { ok: false, erro: mensagemLimiteBytes(maxBytes) };
	}

	return { ok: true, bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
}

export type EntradaUploadBruta =
	| {
			ok: true;
			bytes: Uint8Array;
			filename: string;
			mimeType: string | null;
			scope?: unknown;
			titulo?: string;
	  }
	| {
			ok: false;
			erro: string;
	  };

/**
 * Lê upload tanto de `multipart/form-data` (navegador) quanto de JSON
 * (`{ filename, mimeType?, dataBase64, scope?, titulo? }`).
 */
export async function lerEntradaUpload(request: Request): Promise<EntradaUploadBruta> {
	const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';

	if (contentType.includes('multipart/form-data')) {
		let formData: FormData;
		try {
			formData = await request.formData();
		} catch {
			return { ok: false, erro: 'Formulário de envio inválido.' };
		}

		const entradaArquivo = formData.get('file');
		if (!entradaArquivo || typeof entradaArquivo === 'string') {
			return { ok: false, erro: 'Nenhum arquivo foi enviado.' };
		}

		const scopeRaw = formData.get('scope');
		const scope = typeof scopeRaw === 'string' ? scopeRaw.trim() : undefined;
		const limite = limiteBytesDoEscopo(scope);

		if (entradaArquivo.size === 0) {
			return { ok: false, erro: 'O arquivo enviado está vazio.' };
		}
		if (entradaArquivo.size > limite) {
			return { ok: false, erro: mensagemLimiteBytes(limite) };
		}

		const tituloRaw = formData.get('titulo');
		const bytes = new Uint8Array(await entradaArquivo.arrayBuffer());

		return {
			ok: true,
			bytes,
			filename: entradaArquivo.name || 'arquivo',
			mimeType: entradaArquivo.type || null,
			scope,
			titulo: typeof tituloRaw === 'string' ? tituloRaw.trim() : undefined
		};
	}

	let corpo: unknown;
	try {
		corpo = await request.json();
	} catch {
		return { ok: false, erro: 'Corpo da requisição inválido.' };
	}

	if (!corpo || typeof corpo !== 'object') {
		return { ok: false, erro: 'Corpo da requisição inválido.' };
	}

	const obj = corpo as Record<string, unknown>;
	if (typeof obj.dataBase64 !== 'string') {
		return { ok: false, erro: 'Campo dataBase64 é obrigatório.' };
	}

	const decodificado = decodificarBase64(obj.dataBase64, limiteBytesDoEscopo(obj.scope));
	if (!decodificado.ok) {
		return decodificado;
	}

	const filename = typeof obj.filename === 'string' ? obj.filename : 'arquivo';
	const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType : null;
	const titulo = typeof obj.titulo === 'string' ? obj.titulo.trim() : undefined;

	return {
		ok: true,
		bytes: decodificado.bytes,
		filename,
		mimeType,
		scope: obj.scope,
		titulo
	};
}
