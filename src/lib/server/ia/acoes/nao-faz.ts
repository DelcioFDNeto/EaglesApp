/** O que ele ainda não faz: diz isso e abre a tela certa, com o nome dos botões dela. */
import { itensNavegacao } from '$lib/navegacao';
import { permissoesFinanceiro } from '$server/financeiro/visibilidade';
import { can } from '$server/policy/policy';
import type { Atalho } from '$shared/conversa-ia';
import { diasAte, type Pedido } from '../direto/comum';
import { abrir, encontrosPedidos, type Encontro } from '../direto/encontros';
import { cuidaDaEscala } from '../direto/servico';
import type { NaoFaz } from './pedido';
import { alvos, pode, soTexto, type Proposta } from './proposta';

/** "Abrir Tarefas", com o nome do menu. */
function tela({ actor }: Pedido, href: string): Atalho[] {
	const permissoes = [...new Set(actor.assignments.flatMap((a) => [...a.permissions]))];
	const item = itensNavegacao(permissoes).find((i) => i.href === href);
	return item ? [{ rotulo: `Abrir ${item.rotulo}`, href }] : [];
}

/** `onde`: a aba ou a parte dela. */
const paginaDe = (p: Pedido, e: Encontro | undefined, onde = ''): Atalho[] => {
	if (!e) return tela(p, '/eventos');
	const { rotulo, href } = abrir(p, e);
	return [{ rotulo, href: href + onde }];
};

/** "Convida a Beltrana para o PG", "as fotos do PG nos momentos": o que não é do título não conta. */
const semOResto = async (p: Pedido): Promise<Pedido> =>
	(await alvos(p)) ? p : p.com({ sobra: [] });

/** O de hoje ou o último que passou: no que ainda vem não há quem chamar nem o que fotografar. */
async function jaFoi(cru: Pedido): Promise<Encontro | undefined> {
	const p = await semOResto(cru);
	const achados = (await alvos(p)) ?? [];
	const hoje = achados.find((e) => diasAte(e.inicio, p.agora) <= 0);
	const passados = hoje || p.l.periodo ? null : await encontrosPedidos(p.com({ ultimo: true }));
	return hoje ?? passados?.[0] ?? achados[0];
}

const TEXTOS: Record<NaoFaz, (p: Pedido) => Promise<Proposta>> = {
	async encontro(p) {
		const organiza = (e: Encontro) => can(p.actor, 'event.manage', { groupId: e.groupId });
		const alvo = ((await alvos(p)) ?? []).find((e) => e.status !== 'cancelled');
		if (alvo ? !organiza(alvo) : !pode(p.actor, 'event.manage')) {
			return soTexto('Mudar ou cancelar um encontro é com quem organiza.');
		}
		return soTexto(
			'Ainda não mudo nem cancelo encontros. Na página dele, isso fica nos botões Editar e Cancelar evento.',
			...paginaDe(p, alvo)
		);
	},
	async tarefa(p) {
		return soTexto(
			pode(p.actor, 'responsibility.manage')
				? 'Ainda não mudo tarefas. Na tela Tarefas dá para concluir, reabrir ou cancelar; para mudar outra coisa, cancele e crie de novo.'
				: 'Ainda não mudo tarefas. Na tela Tarefas dá para concluir e reabrir as suas.',
			...tela(p, '/tarefas')
		);
	},
	async escala(p) {
		if (!pode(p.actor, 'responsibility.manage')) {
			return soTexto(
				'Mudar a escala é com quem cuida dela. Se você não pode servir, escreva “não posso servir” e o dia, que eu preencho a sua resposta.'
			);
		}
		const [escalas] = tela(p, '/responsabilidades');
		const e = ((await alvos(p)) ?? []).find((x) => cuidaDaEscala(p, x));
		return soTexto(
			'Na escala, eu só coloco alguém. Para trocar, remover ou confirmar, use a tela Escalas, em Escala por encontro.',
			...(escalas ? [{ ...escalas, href: `${escalas.href}${e ? `?eventoId=${e.id}` : ''}` }] : [])
		);
	},
	async presenca(p) {
		const chama = pode(p.actor, 'attendance.record');
		return soTexto(
			`Cada pessoa confirma a própria presença, na página do encontro.${chama ? ' Para marcar quem veio, use a aba Chamada.' : ''}`,
			...paginaDe(p, ((await alvos(p)) ?? [])[0])
		);
	},
	async chamada(p) {
		if (!pode(p.actor, 'attendance.record')) return soTexto('A chamada é com a liderança.');
		return soTexto(
			'Ainda não faço a chamada. Na página do encontro, ela fica na aba Chamada.',
			...paginaDe(p, await jaFoi(p), '?aba=chamada')
		);
	},
	async aviso(p) {
		return pode(p.actor, 'announcement.create')
			? soTexto(
					'Ainda não envio avisos. Na tela Avisos, use o botão Novo aviso.',
					...tela(p, '/comunicacao')
				)
			: soTexto('Enviar aviso é com a liderança.');
	},
	async dinheiro(p) {
		const { podeLancar, podePedir } = await permissoesFinanceiro(p.banco, p.actor);
		if (!podeLancar && !podePedir) {
			return soTexto('Lançar no financeiro é com quem cuida dele.');
		}
		return soTexto(
			podeLancar
				? 'Ainda não lanço no financeiro. Na tela Financeiro, o botão + abre o lançamento.'
				: 'Ainda não lanço no financeiro. Na tela Financeiro, o botão + abre o pedido de reembolso.',
			...tela(p, '/financeiro')
		);
	},
	async pessoa(p) {
		return pode(p.actor, 'person.create')
			? soTexto(
					'Ainda não cadastro pessoas. Na tela Pessoas, use o botão Cadastrar pessoa.',
					...tela(p, '/pessoas')
				)
			: soTexto('Cadastrar pessoa é com a liderança.');
	},
	async conta(p) {
		return soTexto(
			'Ainda não mudo os seus dados. No seu perfil, use o botão Editar perfil; a senha muda em Alterar senha.',
			...tela(p, '/perfil'),
			...tela(p, '/conta/senha')
		);
	},
	async subgrupo(p) {
		return can(p.actor, 'group.manage')
			? soTexto(
					'Ainda não crio subgrupos. Na tela Subgrupos, use o botão Criar subgrupo.',
					...tela(p, '/grupos')
				)
			: soTexto('Criar subgrupo é com a liderança.');
	},
	async acesso(p) {
		return pode(p.actor, 'person.create')
			? soTexto('Ainda não respondo pedidos de acesso. Eles ficam na tela Cadastros pelo link.', {
					rotulo: 'Abrir Cadastros pelo link',
					href: '/pessoas/cadastros'
				})
			: soTexto('Responder pedido de acesso é com a liderança.');
	},
	async convite(p) {
		return soTexto(
			'Ainda não envio convites. Na página do encontro, use o botão Enviar convite.',
			...paginaDe(p, ((await alvos(await semOResto(p))) ?? [])[0])
		);
	},
	async recado() {
		return soTexto('Ainda não mando recado para ninguém: esse é com você.');
	},
	async fotos(p) {
		return soTexto(
			'Ainda não envio fotos. Elas ficam na página do encontro, em Momentos, e quem foi adiciona as suas ali.',
			...paginaDe(p, await jaFoi(p), '#momentos')
		);
	},
	async trofeu(p) {
		return pode(p.actor, 'hall.manage')
			? soTexto(
					'Ainda não cadastro troféus. No Hall da Fama, use o botão Cadastrar troféu.',
					...tela(p, '/hall-da-fama')
				)
			: soTexto('Cadastrar troféu é com a liderança.');
	},
	async emblema(p) {
		return pode(p.actor, 'emblem.manage')
			? soTexto(
					'Ainda não cuido dos emblemas. Na tela Emblemas, abra o que você quer e use o botão Entregar.',
					...tela(p, '/emblemas')
				)
			: soTexto('Entregar emblema é com a liderança.');
	},
	async alertas() {
		return soTexto(
			'Ainda não ligo nem desligo alertas. Na tela Notificações, eles ficam em Alertas neste aparelho.',
			{ rotulo: 'Abrir Notificações', href: '/notificacoes#alertas' }
		);
	},
	async aparencia() {
		return soTexto(
			'Ainda não mudo a aparência. Toque na lua ou no sol: no alto da tela, no celular; no menu, no computador.'
		);
	}
};

export const naoFaz = (p: Pedido, oque: NaoFaz): Promise<Proposta> => TEXTOS[oque](p);
