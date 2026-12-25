import type { Regra } from '$shared/emblemas';

/** Uma tela, o tour ou, em `campo`, um campo do próprio perfil. */
type Onde = { rotulo: string } & (
	{ href: string } | { tour: true } | { campo: 'fotoArquivo' | 'altura' }
);

const ENCONTROS: Onde = { rotulo: 'Ver os encontros', href: '/eventos' };

const ONDE: Record<Regra, Onde | null> = {
	foto: { rotulo: 'Colocar a foto', campo: 'fotoArquivo' },
	respostas: ENCONTROS,
	instalou: { rotulo: 'Instalar pelo Menu', href: '/menu' },
	alertas: { rotulo: 'Ligar os lembretes', href: '/notificacoes#alertas' },
	chegada: null,
	tour: { rotulo: 'Fazer o tour', tour: true },
	'ficha-draft': { rotulo: 'Completar a ficha', campo: 'altura' },
	presencas: ENCONTROS,
	servicos: { rotulo: 'Ver suas escalas', href: '/responsabilidades' },
	momentos: ENCONTROS,
	tarefas: { rotulo: 'Ver as tarefas', href: '/tarefas' },
	anos: null,
	'app-pronto': { rotulo: 'Ver o que falta', href: '/inicio' }
};

/** Onde se faz o que o emblema pede. */
export const ondeGanhar = (regra: string | null): Onde | null =>
	regra && Object.hasOwn(ONDE, regra) ? ONDE[regra as Regra] : null;
