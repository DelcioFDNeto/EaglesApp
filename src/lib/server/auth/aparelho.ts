/**
 * Nome amigável do aparelho a partir do User-Agent, para as telas de
 * "Aparelhos conectados" (a própria pessoa) e de suporte a contas (liderança).
 *
 * Só o tipo de aparelho: o User-Agent completo e o IP não saem do servidor.
 */
export function descreverAparelho(ua: string | null): string {
	if (!ua) return 'Dispositivo desconhecido';
	if (/android/i.test(ua)) return 'Celular Android';
	if (/iphone|ipad/i.test(ua)) return 'iPhone / iPad';
	if (/windows/i.test(ua)) return 'Computador Windows';
	if (/mac os|macintosh/i.test(ua)) return 'Mac';
	if (/cros/i.test(ua)) return 'Chromebook';
	if (/linux/i.test(ua)) return 'Computador Linux';
	return 'Outro dispositivo';
}
