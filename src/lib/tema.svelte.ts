/**
 * Preferência de tema do app (sistema / claro / escuro).
 * Sem script inline (compatível com CSP `script-src 'self'`).
 */

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';

export const COR_TEMA_CLARO = '#FBF7F6';
export const COR_TEMA_ESCURO = '#17090C';

const CHAVE = 'eagles:tema';
const SELETOR_META_TEMA = 'meta[name="theme-color"]';

/**
 * Sincroniza `<meta name="theme-color">` e `color-scheme` com o tema escolhido,
 * garantindo que a barra do Safari e o topo do PWA no iOS acompanhem o app.
 */
export function sincronizarTemaNavegador(
	modo: PreferenciaTema,
	doc: Document = document
): void {
	const root = doc.documentElement;
	if (root.style) {
		root.style.colorScheme = modo === 'sistema' ? '' : modo === 'escuro' ? 'dark' : 'light';
	}
	if (root.classList?.contains('arena-ativa')) return;

	const metas = Array.from(doc.querySelectorAll(SELETOR_META_TEMA)) as HTMLMetaElement[];
	for (const meta of metas) {
		if (modo === 'claro') {
			meta.content = COR_TEMA_CLARO;
		} else if (modo === 'escuro') {
			meta.content = COR_TEMA_ESCURO;
		} else {
			meta.content = meta.media?.includes('dark') ? COR_TEMA_ESCURO : COR_TEMA_CLARO;
		}
	}
}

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
				if (this.atual === 'sistema') this.aplicar('sistema');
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
		sincronizarTemaNavegador(modo);
	}
}

export const tema = new EstadoTema();
