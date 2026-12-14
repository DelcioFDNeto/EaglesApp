/**
 * Consulta de CEP no ViaCEP (decisão do usuário, 30/11/2026).
 *
 * Feita pelo servidor, nunca pelo navegador: só o CEP sai do app, sem o IP
 * nem nada de quem está preenchendo. Serviço público e gratuito, sem chave.
 *
 * Falhar aqui nunca impede o cadastro: sem resposta, guarda-se só o CEP.
 */

export type Regiao = { bairro: string | null; cidade: string; uf: string };
export type EnderecoCep = Regiao & { logradouro: string | null };

const TEMPO_MAXIMO_MS = 3000;
const VALIDADE_CACHE_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE = 1000;

const cache = new Map<string, { em: number; endereco: EnderecoCep | null }>();

/**
 * Endereço completo (logradouro, bairro, cidade e UF) de um CEP de 8 dígitos.
 *   - `EnderecoCep`: encontrado;
 *   - `null`: o CEP não existe;
 *   - `undefined`: não deu para consultar agora (rede, tempo, serviço fora).
 */
export async function consultarEnderecoCep(
	cep: string,
	buscar: typeof fetch = fetch,
	agora: number = Date.now()
): Promise<EnderecoCep | null | undefined> {
	if (!/^\d{8}$/.test(cep)) return null;

	const guardado = cache.get(cep);
	if (guardado && agora - guardado.em < VALIDADE_CACHE_MS) return guardado.endereco;

	const controle = new AbortController();
	const relogio = setTimeout(() => controle.abort(), TEMPO_MAXIMO_MS);
	try {
		const resposta = await buscar(`https://viacep.com.br/ws/${cep}/json/`, {
			signal: controle.signal,
			headers: { Accept: 'application/json' }
		});
		if (!resposta.ok) return resposta.status === 400 ? null : undefined;

		const dados = (await resposta.json()) as {
			erro?: boolean | string;
			logradouro?: string;
			bairro?: string;
			localidade?: string;
			uf?: string;
		};
		const endereco: EnderecoCep | null =
			dados.erro || !dados.localidade || !dados.uf
				? null
				: {
						logradouro: dados.logradouro?.trim() || null,
						bairro: dados.bairro?.trim() || null,
						cidade: dados.localidade.trim(),
						uf: dados.uf.trim().toUpperCase()
					};

		if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
		cache.set(cep, { em: agora, endereco });
		return endereco;
	} catch {
		return undefined;
	} finally {
		clearTimeout(relogio);
	}
}

/**
 * Bairro, cidade e UF de um CEP de 8 dígitos (já normalizado).
 *   - `Regiao`: encontrado;
 *   - `null`: o CEP não existe;
 *   - `undefined`: não deu para consultar agora (rede, tempo, serviço fora).
 */
export async function consultarCep(
	cep: string,
	buscar: typeof fetch = fetch,
	agora: number = Date.now()
): Promise<Regiao | null | undefined> {
	const endereco = await consultarEnderecoCep(cep, buscar, agora);
	if (!endereco) return endereco;
	return { bairro: endereco.bairro, cidade: endereco.cidade, uf: endereco.uf };
}

/** Só para testes. */
export function limparCacheCep(): void {
	cache.clear();
}
