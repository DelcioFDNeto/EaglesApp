import type { MOTIVO_SEMELHANTE } from '$shared/cadastro';
import { linkWhatsApp, telefoneValido } from '$shared/telefone';

/**
 * Pedido de acesso ("Solicitar acesso", na tela de entrada): o que o formulário confere, como a
 * liderança responde e o resumo que aparece no Início e em Pessoas.
 */

/** Como a API devolve o pedido à liderança (`/api/cadastro/pedidos`). */
export type PedidoDeAcesso = {
	id: string;
	nome: string;
	email: string;
	telefone: string | null;
	criadoEm: string;
	cadastros: Array<{
		id: string;
		nome: string;
		motivo: keyof typeof MOTIVO_SEMELHANTE;
		removida: boolean;
	}>;
	fichaId: string | null;
};

export type DadosDoPedido = { nome: string; email: string; telefone: string; maior: boolean };
export type ErrosDoPedido = Partial<Record<keyof DadosDoPedido, string>>;

/**
 * Confere antes de enviar, para mostrar tudo de uma vez e não gastar o limite de envios por hora.
 * O servidor confere de novo, com os mesmos textos (há teste comparando os dois).
 */
export function errosDoPedido(dados: DadosDoPedido): ErrosDoPedido {
	const erros: ErrosDoPedido = {};
	if (dados.nome.trim().length < 2) erros.nome = 'Informe seu nome.';
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email.trim())) {
		erros.email = 'Informe um e-mail válido.';
	}
	if (dados.telefone.trim() && !telefoneValido(dados.telefone)) {
		erros.telefone = 'Escreva o número com DDD, ou deixe em branco.';
	}
	if (!dados.maior) erros.maior = 'Confirme que você tem 18 anos ou mais.';
	return erros;
}

/** Como mandar a ficha a quem pediu: pelo WhatsApp ou, sem um telefone que sirva, por e-mail. */
export function formaDeResponder(
	pedido: Pick<PedidoDeAcesso, 'nome' | 'email' | 'telefone'>,
	urlDaFicha: string
): { rotulo: string; href: string } {
	const primeiroNome = pedido.nome.trim().split(/\s+/)[0];
	const texto = `Oi, ${primeiroNome}! Recebemos seu pedido de acesso ao app dos Eagles. O próximo passo é preencher sua ficha por este link (leva uns 3 minutos): ${urlDaFicha}`;
	if (pedido.telefone && telefoneValido(pedido.telefone)) {
		return { rotulo: 'Mandar ficha no WhatsApp', href: linkWhatsApp(texto, pedido.telefone) };
	}
	const assunto = encodeURIComponent('Seu pedido de acesso aos Eagles');
	return {
		rotulo: 'Mandar ficha por e-mail',
		href: `mailto:${pedido.email}?subject=${assunto}&body=${encodeURIComponent(texto)}`
	};
}

/** "1 pedido de acesso, 2 fichas" */
export function resumoDeCadastros(pedidos: number, fichas: number): string {
	const partes: string[] = [];
	if (pedidos > 0) partes.push(`${pedidos} ${pedidos === 1 ? 'pedido' : 'pedidos'} de acesso`);
	if (fichas > 0) partes.push(`${fichas} ${fichas === 1 ? 'ficha' : 'fichas'}`);
	return partes.join(', ');
}
