import { describe, expect, it } from 'vitest';
import { responderSobreSi, semChamar, semModelo } from '$server/ia/apresentacao';
import { responderSobreBiblia } from '$server/ia/biblia';
import { lerConversa } from '$server/ia/leitura';

/** O assistente se chama Asa: atende pelo nome, se apresenta e não se confunde com o rei Asa. */

const AGORA = new Date('2026-12-23T15:00:00.000Z');
const lendo = (texto: string) => lerConversa([texto], AGORA);

describe('chamar pelo nome', () => {
	it('não muda a pergunta', () => {
		for (const [chamando, sem] of [
			['Asa, quem está na escala?', 'quem está na escala?'],
			['asa quem ta na escala', 'quem ta na escala'],
			['ASA: quem está na escala?', 'quem está na escala?'],
			['Quem está na escala, Asa?', 'Quem está na escala?'],
			['quem ta na escala asa', 'quem ta na escala'],
			['Asa… quem prega?', 'quem prega?'],
			['Oi Asa, quem está na escala?', 'Oi quem está na escala?'],
			['Olá, Asa! Quando é o próximo PG?', 'Olá, Quando é o próximo PG?'],
			['Oi Asa, tudo bem? Quando é o próximo PG?', 'Oi tudo bem? Quando é o próximo PG?'],
			['Bom dia, Asa! Quais são as minhas tarefas?', 'Bom dia, Quais são as minhas tarefas?'],
			['Por favor, Asa, quem prega?', 'Por favor, quem prega?'],
			['Obrigado, Asa! E quem vai?', 'Obrigado, E quem vai?'],
			['Muito obrigada, Asa! E quem vai?', 'Muito obrigada! E quem vai?'],
			['Entendi. Asa, quem prega?', 'Entendi. quem prega?']
		] as const) {
			expect([chamando, semChamar(chamando)]).toEqual([chamando, sem]);
		}
	});

	it('o app entende igual, com ou sem o nome', () => {
		for (const pergunta of [
			'Quem está na escala de sábado?',
			'Quando é o próximo PG?',
			'Quais são as minhas tarefas?',
			'Qual o saldo do caixa?',
			'Quem faz aniversário hoje?'
		]) {
			const semNome = lendo(pergunta);
			expect(semNome[0]!.sobra).toEqual([]);
			for (const chamando of [
				`Asa, ${pergunta}`,
				`Oi, Asa! ${pergunta}`,
				`E aí, Asa, tudo bem? ${pergunta}`,
				pergunta.replace('?', ', Asa?'),
				`asa ${pergunta.toLowerCase()}`
			]) {
				expect([chamando, lendo(semChamar(chamando))]).toEqual([chamando, semNome]);
			}
		}
		for (const pedido of ['Asa, João 3:16', 'João 3:16, Asa']) {
			expect([pedido, responderSobreBiblia(semChamar(pedido))?.passagens.length]).toEqual([
				pedido,
				1
			]);
		}
	});

	it('o rei Asa, a asa da águia e a casa não são chamado', () => {
		for (const texto of [
			'Quem foi Asa?',
			'Quem foi o rei Asa?',
			'Quem é Asa?',
			'Fale sobre Asa',
			'O que a Bíblia diz do rei Asa?',
			'Me conta a história de Asa',
			'Davi e Asa',
			'Asas como águias',
			'O que a Bíblia diz sobre asas de águia?',
			'O encontro é na casa?',
			'casa, comida e oração',
			'O Asafe vai?',
			'Quem está na escala?'
		]) {
			expect(semChamar(texto)).toBe(texto);
		}
	});
});

describe('o que ele diz de si', () => {
	const diz = (texto: string, comModelo = true) => responderSobreSi(semChamar(texto), comModelo);

	it('quem cumprimenta recebe o cumprimento e sabe com quem fala', () => {
		for (const oi of [
			'Oi',
			'Oi, Asa',
			'Oie, Asa!',
			'Olá!',
			'E aí, Asa, beleza?',
			'Fala, Asa!',
			'Asa',
			'Asa?',
			'Tudo bem?',
			'Oi Asa, como você está?'
		]) {
			expect([oi, diz(oi)]).toEqual([oi, expect.stringMatching(/^Oi! Sou o Asa/)]);
		}
		expect(diz('Bom dia, Asa')).toMatch(/^Bom dia! Sou o Asa/);
		expect(diz('Boa tarde')).toMatch(/^Boa tarde! Sou o Asa/);
		expect(diz('Boa noite, Asa, tudo bem?')).toMatch(/^Boa noite! Sou o Asa/);
		expect(diz('A paz do Senhor, Asa!')).toMatch(/^A paz! Sou o Asa/);
	});

	it('quem agradece não recebe a apresentação de novo', () => {
		for (const obrigado of [
			'Obrigado!',
			'Obrigada, Asa',
			'valeu asa',
			'Muito obrigada pela ajuda, Asa!',
			'Bom dia e obrigado'
		]) {
			expect([obrigado, diz(obrigado)]).toEqual([obrigado, expect.stringMatching(/^Por nada!/)]);
		}
	});

	it('quem é, o que faz e o que não faz', () => {
		for (const pergunta of [
			'Quem é você?',
			'quem eh vc',
			'Quem é o Asa?',
			'Quem é a Asa?',
			'Quem é Asa?',
			'O que é a Asa?',
			'Oi Asa, quem é você?',
			'Qual é o seu nome?',
			'Como você se chama?',
			'O que você faz?',
			'o que vc sabe fazer?',
			'O que você consegue responder?',
			'Como você pode me ajudar?',
			'Em que você me ajuda, Asa?',
			'O que eu posso te perguntar?',
			'O que posso perguntar para a Asa?',
			'Para que serve a Asa?',
			'Como você funciona?',
			'Você é um robô?',
			'Você é uma pessoa de verdade?'
		]) {
			const texto = diz(pergunta);
			expect([pergunta, texto]).toEqual([pergunta, expect.stringMatching(/^Sou o Asa/)]);
			expect(texto).toMatch(/um programa, e não uma pessoa/);
			expect(texto).toMatch(/dentro do que você pode ver/);
			expect(texto).toMatch(/é sempre com você/);
		}
	});

	it('diz como falar em vez de escrever, sem prometer o que o modelo ligado não faz', () => {
		for (const pergunta of [
			'Você ouve áudio?',
			'vc escuta audio',
			'Asa, você me ouve?',
			'Você consegue me ouvir?',
			'Você entende áudio?',
			'Você aceita mensagem de voz?',
			'O Asa escuta?',
			'Posso mandar áudio?',
			'Posso te mandar um áudio?',
			'Dá para mandar áudio?',
			'Dá pra falar com você por voz?',
			'Posso falar por áudio?',
			'Como mando um áudio?',
			'Como eu falo com você por voz?',
			'Oi Asa, posso gravar um áudio para você?'
		]) {
			const texto = diz(pergunta);
			expect([pergunta, texto]).toEqual([pergunta, expect.stringMatching(/microfone/)]);
			expect(texto).toMatch(/você confere antes de enviar/);
			expect(texto).toMatch(/só ao nosso servidor e não fica guardada/);
			expect(texto).toMatch(/Se ele não aparece/);
		}
		for (const outra of [
			'Deus me ouve?',
			'Você me entende?',
			'Posso falar com você?',
			'Como ouvir a voz de Deus?',
			'Quem cuida do áudio no PG?',
			'Posso mandar o áudio do louvor para o Fulano?'
		]) {
			expect([outra, diz(outra)]).toEqual([outra, null]);
		}
	});

	it('no app que mostra o cartão, diz o que preenche e quem grava', () => {
		const fazer = ['a sua resposta a um encontro', 'encontro novo'];
		const texto = responderSobreSi('O que você faz?', true, fazer);
		expect(texto).toMatch(/• a sua resposta a um encontro\n• encontro novo\n/);
		expect(texto).toMatch(/nada é gravado antes de você tocar no botão/);
		expect(texto).toMatch(/"Confirma que eu vou no PG"/);
		expect(texto).not.toMatch(/é sempre com você/);
		expect(responderSobreSi('Oi', true, fazer)).toMatch(/"confirma que eu vou"/);
		expect(responderSobreSi('Oi', true)).not.toMatch(/confirma/);
		expect(semModelo(fazer)).toMatch(/• encontro novo/);
		expect(semModelo()).not.toMatch(/tocar no botão/);
	});

	it('só promete conversa quando há um modelo ligado', () => {
		for (const pergunta of ['Oi, Asa', 'O que você faz?']) {
			expect(diz(pergunta, true)).toMatch(/ideias/);
			expect(diz(pergunta, true)).not.toMatch(/Configurar IA/);
			expect(diz(pergunta, false)).not.toMatch(/ideias/);
			expect(diz(pergunta, false)).toMatch(/João 3:16/);
		}
		expect(diz('O que você faz?', false)).toMatch(/Configurar IA/);
	});

	it('o resto segue o caminho de sempre', () => {
		for (const texto of [
			'Quem foi Asa?',
			'Quem foi o rei Asa?',
			'Quem é você para Deus?',
			'O que você acha de Jó?',
			'O que você faz quando está triste?',
			'Como você explicaria a graça?',
			'Você é cristão?',
			'Preciso de ajuda',
			'Me ajuda com uma dinâmica',
			'Boa noite de jogos',
			'Bom dia para um retiro',
			'Tudo bem faltar no PG?',
			'Obrigado por quê?',
			'Quem está na escala?',
			'Oi, quem prega?',
			'João 3:16',
			'?'
		]) {
			expect([texto, diz(texto)]).toEqual([texto, null]);
		}
	});
});
