/**
 * A consulta de bairro e cidade enquanto a pessoa preenche o CEP.
 *
 * Só "não existe" segura a etapa, e só quando a consulta disse isso. Serviço
 * fora, limite ou internet lenta nunca prendem ninguém: a ficha segue com o CEP
 * (C-14).
 */

export type EstadoCep = 'vazio' | 'buscando' | 'achado' | 'nao_existe' | 'indisponivel';
export type Regiao = { bairro: string | null; cidade: string; uf: string };

type Corpo = { encontrado?: boolean; bairro?: string | null; cidade?: string; uf?: string };

export class ConsultaCep {
	estado: EstadoCep = 'vazio';
	#cep: string | null = null;
	#andamento: Promise<void> = Promise.resolve();

	constructor(
		private buscar: (cep: string) => Promise<Response>,
		private aoMudar: (estado: EstadoCep, regiao: Regiao | null) => void
	) {}

	#mudar(estado: EstadoCep, regiao: Regiao | null = null) {
		this.estado = estado;
		this.aoMudar(estado, regiao);
	}

	/** O lugar deste CEP já é conhecido (veio no rascunho). */
	jaSei(cep: string) {
		this.#cep = cep;
		this.estado = 'achado';
	}

	/** Chamado a cada mudança do campo; `null` enquanto faltam números. */
	conferir(cep: string | null) {
		if (cep === this.#cep) return;
		this.#cep = cep;
		if (!cep) {
			this.#mudar('vazio');
			return;
		}
		this.#mudar('buscando');
		this.#andamento = this.#consultar(cep);
	}

	async #consultar(cep: string) {
		let estado: EstadoCep = 'indisponivel';
		let regiao: Regiao | null = null;
		try {
			const res = await this.buscar(cep);
			const d = (await res.json().catch(() => ({}))) as Corpo;
			if (res.ok && d.encontrado && d.cidade && d.uf) {
				estado = 'achado';
				regiao = { bairro: d.bairro ?? null, cidade: d.cidade, uf: d.uf };
			} else if (res.status === 404 && d.encontrado === false) {
				estado = 'nao_existe';
			}
		} catch {
			// Sem rede: indisponível.
		}
		if (cep !== this.#cep) return; // a pessoa já mudou o CEP
		// Falhou: mexer no campo, mesmo para o mesmo CEP, tenta de novo.
		if (estado === 'indisponivel') this.#cep = null;
		this.#mudar(estado, regiao);
	}

	/** Espera a consulta em andamento por até `ms` e diz como ela está. */
	async esperar(ms: number): Promise<EstadoCep> {
		let relogio: ReturnType<typeof setTimeout> | undefined;
		const prazo = new Promise<void>((ok) => (relogio = setTimeout(ok, ms)));
		await Promise.race([this.#andamento, prazo]);
		clearTimeout(relogio);
		return this.estado;
	}
}
