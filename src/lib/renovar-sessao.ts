import { api } from '$lib/api';
import { lerToken } from '$lib/token';

const CHAVE = 'eagles_token';
const HORA = 3_600_000;

let respondidaEm = -Infinity;
let emAndamento = false;

/**
 * Estende a sessão de quem está usando o app, para a senha não ser pedida de novo. No primeiro uso
 * de cada dia: o dia vem do próprio token, que diz quando foi emitido.
 *
 * Chamar à vontade. Sem internet fica para a próxima; com resposta sem token novo (senha
 * provisória, API antiga), só tenta de novo uma hora depois.
 */
export async function renovarSessao(): Promise<void> {
	const token = localStorage.getItem(CHAVE);
	const emitido = lerToken(token)?.iat;
	if (emAndamento || typeof emitido !== 'number') return;
	const agora = Date.now();
	if (new Date(emitido * 1000).toDateString() === new Date(agora).toDateString()) return;
	if (agora - respondidaEm < HORA) return;

	emAndamento = true;
	try {
		const res = await api.post('/api/auth/renovar');
		respondidaEm = agora;
		const novo = res.ok ? ((await res.json()) as { token?: string | null }).token : null;
		// Quem saiu, ou deu lugar a outra pessoa, enquanto a resposta vinha não volta a entrar.
		if (novo && localStorage.getItem(CHAVE) === token) localStorage.setItem(CHAVE, novo);
	} catch {
		// Sem internet, ou resposta que não dá para ler: a sessão de antes continua valendo.
	} finally {
		emAndamento = false;
	}
}
