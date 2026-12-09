/**
 * Física determinística/leve para as partículas em Canvas do palco da cerimônia:
 *  - Poeira dourada contínua no ar (campo suave com deriva senoidal);
 *  - Explosões físicas com gravidade, arrasto e brilho metálico na revelação do vencedor,
 *    na ignição da águia da categoria e nas reações ao vivo.
 */

export type TipoExplosaoPalco = 'vencedor' | 'categoria' | 'ouro' | 'festa' | 'drama' | 'comedia';

export type DisparoPalco = {
	chave: number;
	tipo: TipoExplosaoPalco;
	x?: number;
	y?: number;
};

export type PoeiraPalco = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	raio: number;
	fase: number;
	opacidade: number;
};

export type ParticulaExplosao = {
	x: number;
	y: number;
	vx: number;
	vy: number;
	gravidade: number;
	arrasto: number;
	largura: number;
	altura: number;
	rotacao: number;
	velRotacao: number;
	cor: string;
	forma: 'papel' | 'estrela' | 'faisca';
	vida: number;
	vidaMax: number;
};

export const LARGURA_PALCO = 1280;
export const ALTURA_PALCO = 720;

const CORES_OURO = ['#fff8d6', '#fff1b8', '#f2c14e', '#d9a43a', '#c8902a'];
const CORES_FESTA = ['#fff1b8', '#f2c14e', '#ef5a66', '#ff8a65', '#ffffff'];
const CORES_DRAMA = ['#f2c14e', '#c8902a', '#a83244', '#7a4f10'];
const CORES_COMEDIA = ['#fff8d6', '#f2c14e', '#ffba52', '#ef5a66'];

export function criarPoeiraInicial(quantidade = 30): PoeiraPalco[] {
	const lista: PoeiraPalco[] = [];
	for (let i = 0; i < quantidade; i++) {
		const fracao = (i + 0.5) / quantidade;
		lista.push({
			x: 70 + fracao * (LARGURA_PALCO - 140) + Math.sin(i * 2.3) * 28,
			y: 120 + ((i * 97) % (ALTURA_PALCO - 160)),
			vx: ((i % 5) - 2) * 3.5,
			vy: -(10 + (i % 6) * 3.4),
			raio: 1.2 + (i % 4) * 0.65,
			fase: i * 0.85,
			opacidade: 0.25 + (i % 5) * 0.11
		});
	}
	return lista;
}

export function avancarPoeira(lista: PoeiraPalco[], dt: number, tempo: number) {
	for (const p of lista) {
		p.x += (p.vx + Math.sin(tempo * 0.9 + p.fase) * 8) * dt;
		p.y += p.vy * dt;
		if (p.y < 70) {
			p.y = ALTURA_PALCO - 18;
			p.x = 70 + ((p.x + 190) % (LARGURA_PALCO - 140));
		}
		if (p.x < 40) p.x = LARGURA_PALCO - 40;
		if (p.x > LARGURA_PALCO - 40) p.x = 40;
	}
}

function emitirLeque(
	destino: ParticulaExplosao[],
	origemX: number,
	origemY: number,
	quantidade: number,
	cores: readonly string[],
	cfg: {
		angMin: number;
		angMax: number;
		velMin: number;
		velMax: number;
		gravidade: number;
		arrasto: number;
		vidaMin: number;
		vidaMax: number;
		proporcaoPapel: number;
		proporcaoEstrela: number;
	}
) {
	for (let i = 0; i < quantidade; i++) {
		const t = quantidade > 1 ? i / (quantidade - 1) : 0.5;
		const jitter = (Math.random() - 0.5) * 0.24;
		const ang = cfg.angMin + (cfg.angMax - cfg.angMin) * t + jitter;
		const vel = cfg.velMin + Math.random() * (cfg.velMax - cfg.velMin);
		const r = Math.random();
		const forma: ParticulaExplosao['forma'] =
			r < cfg.proporcaoPapel
				? 'papel'
				: r < cfg.proporcaoPapel + cfg.proporcaoEstrela
					? 'estrela'
					: 'faisca';
		destino.push({
			x: origemX + (Math.random() - 0.5) * 26,
			y: origemY + (Math.random() - 0.5) * 20,
			vx: Math.cos(ang) * vel,
			vy: Math.sin(ang) * vel,
			gravidade: cfg.gravidade,
			arrasto: cfg.arrasto,
			largura: forma === 'papel' ? 6 + Math.random() * 6 : 3 + Math.random() * 4,
			altura: forma === 'papel' ? 9 + Math.random() * 7 : 3 + Math.random() * 4,
			rotacao: Math.random() * Math.PI * 2,
			velRotacao: (Math.random() - 0.5) * 9,
			cor: cores[i % cores.length]!,
			forma,
			vida: 0,
			vidaMax: cfg.vidaMin + Math.random() * (cfg.vidaMax - cfg.vidaMin)
		});
	}
}

export function criarExplosao(
	tipo: TipoExplosaoPalco,
	origemX?: number,
	origemY?: number
): ParticulaExplosao[] {
	const saida: ParticulaExplosao[] = [];
	const cx = origemX ?? 640;
	const cy = origemY ?? 356;

	switch (tipo) {
		case 'vencedor':
			// Explosão radial saindo de trás do card do vencedor + duas rajadas laterais.
			emitirLeque(saida, cx, cy, 46, CORES_FESTA, {
				angMin: -Math.PI,
				angMax: Math.PI,
				velMin: 180,
				velMax: 520,
				gravidade: 440,
				arrasto: 0.985,
				vidaMin: 1.5,
				vidaMax: 2.8,
				proporcaoPapel: 0.52,
				proporcaoEstrela: 0.24
			});
			emitirLeque(saida, 160, 620, 14, CORES_OURO, {
				angMin: -1.35,
				angMax: -0.65,
				velMin: 420,
				velMax: 680,
				gravidade: 520,
				arrasto: 0.986,
				vidaMin: 1.4,
				vidaMax: 2.3,
				proporcaoPapel: 0.65,
				proporcaoEstrela: 0.2
			});
			emitirLeque(saida, 1120, 620, 14, CORES_OURO, {
				angMin: -Math.PI + 0.65,
				angMax: -Math.PI + 1.35,
				velMin: 420,
				velMax: 680,
				gravidade: 520,
				arrasto: 0.986,
				vidaMin: 1.4,
				vidaMax: 2.3,
				proporcaoPapel: 0.65,
				proporcaoEstrela: 0.2
			});
			break;
		case 'categoria':
			emitirLeque(saida, cx, origemY ?? 245, 22, CORES_OURO, {
				angMin: -Math.PI,
				angMax: Math.PI,
				velMin: 90,
				velMax: 250,
				gravidade: 110,
				arrasto: 0.96,
				vidaMin: 0.85,
				vidaMax: 1.5,
				proporcaoPapel: 0,
				proporcaoEstrela: 0.45
			});
			break;
		case 'festa':
			emitirLeque(saida, 200, 640, 24, CORES_FESTA, {
				angMin: -1.35,
				angMax: -0.55,
				velMin: 420,
				velMax: 720,
				gravidade: 520,
				arrasto: 0.985,
				vidaMin: 1.4,
				vidaMax: 2.4,
				proporcaoPapel: 0.6,
				proporcaoEstrela: 0.25
			});
			emitirLeque(saida, 1080, 640, 24, CORES_FESTA, {
				angMin: -Math.PI + 0.55,
				angMax: -Math.PI + 1.35,
				velMin: 420,
				velMax: 720,
				gravidade: 520,
				arrasto: 0.985,
				vidaMin: 1.4,
				vidaMax: 2.4,
				proporcaoPapel: 0.6,
				proporcaoEstrela: 0.25
			});
			break;
		case 'comedia':
			emitirLeque(saida, 640, 260, 28, CORES_COMEDIA, {
				angMin: -Math.PI * 0.9,
				angMax: -Math.PI * 0.1,
				velMin: 180,
				velMax: 420,
				gravidade: 520,
				arrasto: 0.982,
				vidaMin: 1.0,
				vidaMax: 1.9,
				proporcaoPapel: 0.3,
				proporcaoEstrela: 0.4
			});
			break;
		case 'drama':
			emitirLeque(saida, 640, 340, 20, CORES_DRAMA, {
				angMin: -Math.PI,
				angMax: Math.PI,
				velMin: 40,
				velMax: 140,
				gravidade: 85,
				arrasto: 0.975,
				vidaMin: 1.2,
				vidaMax: 2.1,
				proporcaoPapel: 0,
				proporcaoEstrela: 0.25
			});
			break;
		case 'ouro':
		default:
			emitirLeque(saida, 320, 660, 18, CORES_OURO, {
				angMin: -1.45,
				angMax: -0.7,
				velMin: 340,
				velMax: 580,
				gravidade: 360,
				arrasto: 0.985,
				vidaMin: 1.2,
				vidaMax: 2.1,
				proporcaoPapel: 0.25,
				proporcaoEstrela: 0.4
			});
			emitirLeque(saida, 960, 660, 18, CORES_OURO, {
				angMin: -Math.PI + 0.7,
				angMax: -Math.PI + 1.45,
				velMin: 340,
				velMax: 580,
				gravidade: 360,
				arrasto: 0.985,
				vidaMin: 1.2,
				vidaMax: 2.1,
				proporcaoPapel: 0.25,
				proporcaoEstrela: 0.4
			});
			break;
	}

	return saida;
}

/** Avança todas as partículas ativas por `dt` segundos e devolve as que continuam vivas. */
export function avancarExplosoes(lista: ParticulaExplosao[], dt: number): ParticulaExplosao[] {
	const vivas: ParticulaExplosao[] = [];
	const fator = Math.pow(0.985, dt * 60);
	for (const p of lista) {
		p.vida += dt;
		if (p.vida >= p.vidaMax) continue;
		const arr = p.arrasto === 0.985 ? fator : Math.pow(p.arrasto, dt * 60);
		p.vx *= arr;
		p.vy = p.vy * arr + p.gravidade * dt;
		p.x += p.vx * dt;
		p.y += p.vy * dt;
		p.rotacao += p.velRotacao * dt;
		if (p.y > ALTURA_PALCO + 40) continue;
		vivas.push(p);
	}
	return vivas;
}
