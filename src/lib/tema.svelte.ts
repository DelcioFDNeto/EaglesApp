/**
 * Preferência de tema do app (sistema / claro / escuro).
 * Sem script inline (compatível com CSP `script-src 'self'`).
 */

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

const CHAVE = 'eagles:tema';

class EstadoTema {
	atual = $state<PreferenciaTema>('sistema');
	private sistemaEscuro = $state(false);
	private ouvindo = false;

	get efetivo(): 'claro' | 'escuro' {
		if (this.atual === 'claro') return 'claro';
		if (this.atual === 'escuro') return 'escuro';
		return this.sistemaEscuro ? 'escuro' : 'claro';
	}

	iniciar() {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		this.sistemaEscuro = mq.matches;
		if (!this.ouvindo) {
			this.ouvindo = true;
			mq.addEventListener('change', (e) => {
				this.sistemaEscuro = e.matches;
			});
		}
		const salvo = localStorage.getItem(CHAVE);
		if (salvo === 'claro' || salvo === 'escuro' || salvo === 'sistema') {
			this.atual = salvo;
		}
		this.aplicar(this.atual);
	}

	definir(modo: PreferenciaTema) {
		this.atual = modo;
		if (typeof window !== 'undefined') {
			if (modo === 'sistema') localStorage.removeItem(CHAVE);
			else localStorage.setItem(CHAVE, modo);
		}
		this.aplicar(modo);
	}

	alternar() {
		if (typeof window === 'undefined') return;
		this.definir(this.efetivo === 'escuro' ? 'claro' : 'escuro');
	}

	private aplicar(modo: PreferenciaTema) {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		if (modo === 'sistema') {
			delete root.dataset.tema;
		} else {
			root.dataset.tema = modo;
		}
	}
}

export const tema = new EstadoTema();
