/**
 * Utilitários puros de localização de eventos: CEP, links do Google Maps / Waze
 * e montagem de endereço legível. Compartilhado entre tela e servidor.
 */

export const MAX_LOCAL_URL = 500;

/** Extrai apenas dígitos do CEP (até 8). */
export function normalizarCep(texto: string): string {
	return texto.replace(/\D/g, '').slice(0, 8);
}

/** Formata 8 dígitos como `66000-000` (ou parcial durante a digitação). */
export function formatarCep(texto: string): string {
	const d = normalizarCep(texto);
	return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Monta o endereço principal retornado pelo ViaCEP em uma linha limpa. */
export function formatarEnderecoCep(e: {
	logradouro?: string | null;
	bairro?: string | null;
	cidade: string;
	uf: string;
}): string {
	const partes: string[] = [];
	const rua = e.logradouro?.trim();
	const bairro = e.bairro?.trim();
	const cidadeUf = `${e.cidade.trim()}/${e.uf.trim().toUpperCase()}`;
	if (rua) partes.push(rua);
	if (bairro) partes.push(bairro);
	if (partes.length > 0) return `${partes.join(' - ')}, ${cidadeUf}`;
	return cidadeUf;
}

/**
 * Valida e normaliza uma URL de mapa (`https://` ou `http://`, sem credenciais,
 * sem espaços e até `MAX_LOCAL_URL` caracteres). Devolve `null` se inválida.
 */
export function validarUrlLocal(bruta: string | null | undefined): string | null {
	const texto = bruta?.trim();
	if (!texto || texto.length > MAX_LOCAL_URL) return null;
	try {
		const url = new URL(texto);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
		if (!url.hostname || url.username || url.password) return null;
		const normalizada = url.toString();
		return normalizada.length <= MAX_LOCAL_URL ? normalizada : null;
	} catch {
		return null;
	}
}

/**
 * Extrai um nome ou endereço legível quando a pessoa cola um link completo do
 * Google Maps (ex.: `/maps/place/Rua+das+Ac%C3%A1cias,+100/@-1.45,-48.50` ou `?q=...`).
 * Links encurtados (`maps.app.goo.gl`) ou coordenadas puras devolvem `null`.
 */
export function extrairLocalDeUrlMaps(bruta: string): string | null {
	const valida = validarUrlLocal(bruta);
	if (!valida) return null;
	let url: URL;
	try {
		url = new URL(valida);
	} catch {
		return null;
	}

	const host = url.hostname.toLowerCase();
	const ehGoogleMaps =
		host === 'maps.google.com' ||
		host === 'maps.google.com.br' ||
		((host === 'google.com' ||
			host === 'www.google.com' ||
			host === 'google.com.br' ||
			host === 'www.google.com.br') &&
			url.pathname.startsWith('/maps'));
	if (!ehGoogleMaps) return null;

	const decodificar = (bruto: string | null): string | null => {
		if (!bruto) return null;
		let limpo: string;
		try {
			limpo = decodeURIComponent(bruto.replace(/\+/g, ' ')).trim();
		} catch {
			return null;
		}
		// Ignora coordenadas puras (-1.45, -48.50) ou termos muito curtos.
		if (limpo.length < 4 || /^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(limpo)) {
			return null;
		}
		return limpo.replace(/\s+/g, ' ').slice(0, 200);
	};

	const matchPlace = url.pathname.match(/\/maps\/place\/([^/]+)/i);
	if (matchPlace?.[1]) {
		const nome = decodificar(matchPlace[1]);
		if (nome) return nome;
	}

	const matchSearch = url.pathname.match(/\/maps\/search\/([^/]+)/i);
	if (matchSearch?.[1]) {
		const nome = decodificar(matchSearch[1]);
		if (nome) return nome;
	}

	for (const param of ['query', 'q', 'destination']) {
		const nome = decodificar(url.searchParams.get(param));
		if (nome) return nome;
	}

	return null;
}

/**
 * URL segura para abrir o local no mapa: prioriza o link explícito salvo no
 * evento e, na falta dele, monta a busca direta no Google Maps pelo endereço.
 */
export function urlAbrirNoMapa(
	local: string | null | undefined,
	localUrl?: string | null
): string | null {
	const explicita = validarUrlLocal(localUrl);
	if (explicita) return explicita;
	const texto = local?.trim();
	if (!texto) return null;
	return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(texto)}`;
}
