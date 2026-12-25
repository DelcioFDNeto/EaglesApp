/**
 * O "voltar" do Android.
 *
 * Ele já fecha as outras janelas do app, que são `<dialog>`. O tour não é uma:
 * ele fica por cima da gaveta do Menu, com a tela de trás viva. Este é o recurso
 * do navegador para quem não usa a janela nativa. Sem ele, em quem abriu o app
 * agora, o "voltar" sairia do app no meio do tour.
 *
 * Onde o recurso não existe, o "voltar" é uma volta no histórico, que o
 * `beforeNavigate` da tela do tour segura quando há para onde voltar.
 */
interface Vigia extends EventTarget {
	destroy(): void;
}

export function aoPedirParaFechar({
	antes,
	fechar
}: {
	/** Fecha o que estiver aberto por cima e responde `true`: o pedido para ali. */
	antes: () => boolean;
	fechar: () => void;
}): () => void {
	const { CloseWatcher } = globalThis as { CloseWatcher?: new () => Vigia };
	if (!CloseWatcher) return () => {};
	const vigia = new CloseWatcher();
	vigia.addEventListener('cancel', (e) => {
		if (antes()) e.preventDefault();
	});
	vigia.addEventListener('close', fechar);
	return () => vigia.destroy();
}
