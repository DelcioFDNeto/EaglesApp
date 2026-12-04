import type { Database } from '../../../src/lib/server/db';
import { processarLote } from '../../../src/lib/server/notificacoes/fila';

/** Envia tudo o que já venceu na fila, sem as pausas do processo em segundo plano. */
export async function esvaziarFila(db: Database, agora = new Date()): Promise<void> {
	for (const canal of ['push', 'whatsapp'] as const) {
		while ((await processarLote(db, canal, agora)) > 0);
	}
}
