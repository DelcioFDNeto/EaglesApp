/**
 * Sistema leve de notificações temporárias (toasts).
 * Sem biblioteca externa: estado reativo mínimo + transições CSS no Toaster.
 */

export type TomToast = 'info' | 'sucesso' | 'aviso' | 'erro';

export type ToastItem = {
	id: string;
	texto: string;
	tom: TomToast;
	duracao: number;
	saindo?: boolean;
};

let seq = 0;

class FilaToasts {
	itens = $state<ToastItem[]>([]);
	private timers = new Map<string, ReturnType<typeof setTimeout>>();
	private pausado = false;

	mostrar(texto: string, tom: TomToast = 'info', duracao = 3600): string {
		const id = `t-${++seq}`;
		const item: ToastItem = { id, texto, tom, duracao };
		// Máximo de 3 toasts simultâneos para nunca poluir telas pequenas.
		this.itens = [...this.itens.slice(-2), item];
		if (!this.pausado && duracao > 0) {
			this.agendar(id, duracao);
		}
		return id;
	}

	sucesso(texto: string, duracao = 3200) {
		return this.mostrar(texto, 'sucesso', duracao);
	}

	erro(texto: string, duracao = 4800) {
		return this.mostrar(texto, 'erro', duracao);
	}

	aviso(texto: string, duracao = 4000) {
		return this.mostrar(texto, 'aviso', duracao);
	}

	info(texto: string, duracao = 3400) {
		return this.mostrar(texto, 'info', duracao);
	}

	dispensar(id: string) {
		const t = this.timers.get(id);
		if (t) {
			clearTimeout(t);
			this.timers.delete(id);
		}
		this.itens = this.itens.map((x) => (x.id === id ? { ...x, saindo: true } : x));
		setTimeout(() => {
			this.itens = this.itens.filter((x) => x.id !== id);
		}, 240);
	}

	pausarTodos() {
		this.pausado = true;
		for (const t of this.timers.values()) clearTimeout(t);
		this.timers.clear();
	}

	retomarTodos() {
		this.pausado = false;
		for (const item of this.itens) {
			if (!item.saindo && item.duracao > 0 && !this.timers.has(item.id)) {
				this.agendar(item.id, Math.min(item.duracao, 2400));
			}
		}
	}

	private agendar(id: string, ms: number) {
		const prev = this.timers.get(id);
		if (prev) clearTimeout(prev);
		this.timers.set(
			id,
			setTimeout(() => {
				this.timers.delete(id);
				this.dispensar(id);
			}, ms)
		);
	}
}

export const toasts = new FilaToasts();
