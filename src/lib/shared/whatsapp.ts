/**
 * Link do WhatsApp que abre a conversa com o texto já escrito. Sem número:
 * a pessoa escolhe o grupo ou o contato no próprio WhatsApp.
 */
export function linkWhatsapp(texto: string): string {
	return 'https://wa.me/?text=' + encodeURIComponent(texto.trim());
}
