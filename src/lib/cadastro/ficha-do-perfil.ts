/**
 * Do perfil para a carta de jogador. A carta do cadastro (CartaoEagles) lê uma
 * Ficha; aqui o que a API do perfil devolve vira essa Ficha, incluindo região
 * e talentos quando preenchidos no cadastro.
 */
import type { Perfil } from '$lib/api';
import { FICHA_VAZIA, type Ficha } from './estado';

export function fichaDoPerfil(
	perfil: Pick<Perfil, 'nome' | 'dataNascimento' | 'perfil' | 'atributos'>
): Ficha {
	const dados = perfil.perfil;
	const atributos = perfil.atributos;
	const auto = atributos?.autoavaliacao;
	const nascimento = dados?.dataNascimento ?? perfil.dataNascimento;
	const temRegiao = Boolean(dados?.bairro || dados?.cidade);

	return {
		...FICHA_VAZIA,
		nome: perfil.nome,
		apelido: dados?.apelido ?? '',
		// A API pode mandar a data com hora; a carta (e a idade) só usam o dia.
		nascimento: nascimento ? nascimento.slice(0, 10) : '',
		fotoUrl: dados?.fotoUrl ?? null,
		regiao: temRegiao
			? {
					bairro: dados?.bairro ?? null,
					cidade: dados?.cidade ?? '',
					uf: dados?.uf ?? ''
				}
			: null,
		talentos: [...(dados?.talentos ?? [])],
		alturaCm: atributos?.alturaCm != null ? String(atributos.alturaCm) : '',
		pesoKg: atributos?.pesoKg != null ? String(atributos.pesoKg).replace('.', ',') : '',
		lateralidade: atributos?.lateralidade ?? null,
		tamanhoCamiseta: atributos?.tamanhoCamiseta ?? null,
		pontosFortes: atributos?.pontosFortes ?? '',
		auto: {
			fisico: auto?.fisico ?? null,
			biblico: auto?.biblico ?? null,
			mental: auto?.mental ?? null,
			coordenacaoMotora: auto?.coordenacaoMotora ?? null
		}
	};
}
