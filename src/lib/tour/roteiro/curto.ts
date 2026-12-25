import type { ModuloTour, PassoTour, PlataformaTour, Texto } from './tipos';

/**
 * As cinco paradas do tour rápido, de quem está chegando. São sempre as
 * mesmas, em qualquer papel; só o texto acompanha o que a pessoa abre.
 */
export type Parada = {
	id: string;
	/** De que módulo ela fala: dá o ícone e a cor. */
	modulo: string;
	titulo: Texto;
	texto: Texto;
	rota: string;
	alvo: string;
	/** No celular, abre a gaveta do Menu. */
	gaveta?: boolean;
};

export const PARADAS: readonly Parada[] = [
	{
		id: 'curto.inicio',
		modulo: 'inicio',
		titulo: 'Sua central dos Eagles',
		texto: [
			{
				se: 'attendance.report',
				texto:
					'O dia da equipe começa aqui: o próximo encontro, os números e o que está pendente para você resolver.'
			},
			{
				se: 'person.view',
				texto:
					'O dia começa aqui: o próximo encontro, para você responder com um toque, as suas funções e os últimos avisos.'
			},
			{
				texto:
					'O dia começa aqui: o próximo encontro, para você responder com um toque, e os últimos avisos da equipe.'
			}
		],
		rota: '/inicio',
		alvo: '.saudacao'
	},
	{
		id: 'curto.menu',
		modulo: 'menu',
		titulo: [
			{ em: 'mobile', texto: 'Menu completo de módulos' },
			{ texto: 'Menu lateral com os módulos' }
		],
		texto: [
			{
				em: 'mobile',
				texto:
					'Em "Menu", na barra de baixo, ficam todas as telas que você abre, as que visitou por último e a aparência do app.'
			},
			{
				texto:
					'Todas as telas que você abre ficam aqui, separadas por assunto. Um número ao lado avisa quando algo espera por você.'
			}
		],
		rota: '/inicio',
		alvo: '.gaveta .mapa, #menu-principal',
		gaveta: true
	},
	{
		id: 'curto.eventos',
		modulo: 'eventos',
		titulo: 'Agenda de encontros e PGs',
		texto:
			'Tudo o que a equipe marca aparece aqui, em lista ou no calendário. Toque em um encontro para responder se você vai.',
		rota: '/eventos',
		alvo: 'main .cabecalho-tela'
	},
	{
		id: 'curto.avisos',
		modulo: 'notificacoes',
		titulo: 'Central de notificações',
		texto:
			'Lembretes e avisos se juntam aqui. Para receber também com o app fechado, ligue os alertas neste aparelho.',
		rota: '/notificacoes',
		alvo: 'main .cabecalho-tela'
	},
	{
		id: 'curto.conta',
		modulo: 'conta',
		titulo: [{ se: 'person.view', texto: 'Seu perfil e cartão Eagles' }, { texto: 'Sua conta' }],
		texto: [
			{
				se: 'person.view',
				texto:
					'Aqui ficam a sua carta de jogador, os emblemas que você ganhar, os seus dados, a senha e os aparelhos conectados.'
			},
			{
				texto:
					'Aqui você troca a senha e vê em que aparelhos entrou. O perfil completo abre quando você virar membro.'
			}
		],
		rota: '/perfil',
		alvo: '.perfil-visual, main .cabecalho-tela'
	}
];

const NOTA_DO_FIM: Record<PlataformaTour, string> = {
	mobile: 'O tour completo, com todos os módulos, fica em Menu → Tour guiado.',
	desktop: 'O tour completo, com todos os módulos, fica no rodapé do menu lateral.'
};

/** Cada parada é um passo de apresentar tela, dentro do módulo de que ela fala. */
export function montarParadas(
	modulos: readonly ModuloTour[],
	plataforma: PlataformaTour,
	escolher: (texto: Texto) => string
): PassoTour[] {
	return PARADAS.map((p, i) => {
		const modulo = modulos.find((m) => m.id === p.modulo)!;
		return {
			id: p.id,
			tipo: 'tela',
			titulo: escolher(p.titulo),
			texto: escolher(p.texto),
			nota: i === PARADAS.length - 1 ? NOTA_DO_FIM[plataforma] : undefined,
			modulo,
			indiceModulo: i,
			tela: {
				id: p.id,
				nome: escolher(p.titulo),
				resumo: escolher(p.texto),
				rota: p.rota,
				alvo: p.alvo,
				gaveta: plataforma === 'mobile' && Boolean(p.gaveta),
				botoes: []
			},
			posicao: i + 1,
			totalDoModulo: PARADAS.length
		};
	});
}
