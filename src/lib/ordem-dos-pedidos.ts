/**
 * Respostas na ordem em que foram pedidas.
 *
 * Com internet lenta, a resposta de um pedido antigo pode chegar depois da de um novo e devolver à
 * tela o que já mudou. Cada pedido pega a sua vez ao sair, e a resposta só vale se nenhuma mais
 * nova já tiver entrado. Se a mais nova falhar, as anteriores continuam valendo.
 *
 *     const vale = pedir();
 *     const lista = await buscar();
 *     if (vale()) mostrar(lista);
 *
 * Uma mudança feita na própria tela também entra na ordem: `pedir()()` deixa para trás o que já
 * estava pedido.
 */
export function ordemDosPedidos(): () => () => boolean {
	let pedidos = 0;
	let mostrado = 0;
	return () => {
		const este = ++pedidos;
		return () => {
			if (este < mostrado) return false;
			mostrado = este;
			return true;
		};
	};
}

/**
 * Para a lista com filtro: só vale a resposta do último pedido. A de um filtro que a pessoa já
 * trocou não vale nem quando chega antes.
 */
export function soOUltimo(): () => () => boolean {
	let ultimo = 0;
	return () => {
		const este = ++ultimo;
		return () => este === ultimo;
	};
}
