/** "1 pedido de acesso, 2 fichas" */
export function resumoDeCadastros(pedidos: number, fichas: number): string {
	const partes: string[] = [];
	if (pedidos > 0) partes.push(`${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'} de acesso`);
	if (fichas > 0) partes.push(`${fichas} ${fichas === 1 ? 'ficha' : 'fichas'}`);
	return partes.join(', ');
}
