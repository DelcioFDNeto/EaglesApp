/**
 * Os modelos `.glb` dos troféus exclusivos (esculpidos no Sculta).
 *
 * Cada um baixa e é montado uma vez, e fica na memória para o detalhe, a prévia do cadastro e a
 * cerimônia. A falha não fica: na próxima vez que o troféu aparece, o modelo é pedido de novo.
 */
import type * as ThreeNS from 'three';
import { carregarGLTFLoader } from './ambiente';

/** Quanto um modelo pode levar para chegar, o mesmo das fotos da cerimônia. */
export const PRAZO_MODELO_MS = 15_000;

const prontos = new Map<string, Promise<ThreeNS.Group | null>>();

/** O modelo, para clonar. Nunca rejeita: volta `null` quando falha ou passa do prazo. */
export function carregarModeloExclusivo(url: string): Promise<ThreeNS.Group | null> {
	const existente = prontos.get(url);
	if (existente) return existente;
	const promessa = baixarNoPrazo(url).catch(() => {
		prontos.delete(url);
		return null;
	});
	prontos.set(url, promessa);
	return promessa;
}

function baixarNoPrazo(url: string): Promise<ThreeNS.Group> {
	const cancelar = new AbortController();
	let timer: ReturnType<typeof setTimeout> | undefined;
	const prazo = new Promise<never>((_, rejeitar) => {
		timer = setTimeout(() => {
			cancelar.abort();
			rejeitar(new Error(`O modelo ${url} passou do prazo.`));
		}, PRAZO_MODELO_MS);
	});
	return Promise.race([baixar(url, cancelar.signal), prazo]).finally(() => clearTimeout(timer));
}

async function baixar(url: string, sinal: AbortSignal): Promise<ThreeNS.Group> {
	const [GLTFLoader, dados] = await Promise.all([
		carregarGLTFLoader(),
		fetch(url, { signal: sinal }).then((resposta) => {
			if (!resposta.ok) throw new Error(`O modelo ${url} voltou com ${resposta.status}.`);
			return resposta.arrayBuffer();
		})
	]);
	// O arquivo traz tudo dentro dele: não há outro endereço para buscar.
	const { scene } = await new GLTFLoader().parseAsync(dados, '');
	return scene;
}
