/**
 * Motor 3D WebGL (Three.js + PBR + HDRI procedural + Shaders GLSL) para os Troféus do Hall da Fama.
 *
 * Modela proceduralmente cada forma (`taca`, `medalha`, `escudo`) e emblema (`barraca`, `igreja`,
 * `estrela`, `chama`) em geometria 3D real com chanfros, acabamento metálico físico (`ouro`,
 * `prata`, `bronze`), pedestal de galeria, feixe volumétrico superior, partículas 3D orbitando e
 * controle tátil 360° com inércia.
 */
import type * as ThreeNS from 'three';
import {
	modeloExclusivoDaForma,
	type Emblema,
	type Forma,
	type Metal
} from '$shared/hall/colecao';
import {
	detectarCapacidadeNavegador,
	misturarHex,
	resolverPerfilGrafico,
	type ConfigVisualHall
} from '$shared/hall/visual';
import {
	carregarGLTFLoader,
	carregarThree,
	criarAmbienteEstudio,
	criarMaterialFeixeVolumetrico,
	criarMaterialParticulasGPU,
	criarMonitorFps,
	criarRendererSeguro,
	indiceEstiloParticulas,
	suportaWebGL,
	type ThreeLib
} from './ambiente';

export type ParametrosTrofeu3D = {
	forma: Forma;
	emblema: Emblema;
	metal: Metal;
	config: ConfigVisualHall;
	calmo: boolean;
};

export type ControladorTrofeu3D = {
	atualizar: (params: ParametrosTrofeu3D) => void;
	redimensionar: (largura: number, altura: number) => void;
	resetarAngulo: () => void;
	definirVisivel: (visivel: boolean) => void;
	aplicarImpulsoEntrada: (direcao?: -1 | 0 | 1) => void;
	destruir: () => void;
};

function coresDoMetal3D(metal: Metal, corDestaque: string) {
	if (metal === 'prata') {
		return { base: '#e5ecf5', acento: '#b8c4d4', gravura: '#344150', emissivo: '#7084a0' };
	}
	if (metal === 'bronze') {
		return { base: '#d9915b', acento: '#9c5a28', gravura: '#3e200d', emissivo: '#6e3614' };
	}
	// Ouro respeita o tom metálico principal customizado no Estúdio Visual!
	return {
		base: corDestaque,
		acento: misturarHex(corDestaque, '#000000', 0.28),
		gravura: misturarHex(corDestaque, '#000000', 0.62),
		emissivo: misturarHex(corDestaque, '#000000', 0.5)
	};
}

/** Constrói geometria 3D extrudada do emblema escolhido para fixar na frente do troféu. */
function criarEmblema3D(
	THREE: ThreeLib,
	emblema: Emblema,
	material: ThreeNS.Material
): ThreeNS.Group {
	const grupo = new THREE.Group();
	const extrudeCfg: ThreeNS.ExtrudeGeometryOptions = {
		depth: 0.055,
		bevelEnabled: true,
		bevelThickness: 0.015,
		bevelSize: 0.012,
		bevelSegments: 2
	};

	if (emblema === 'estrela') {
		const shape = new THREE.Shape();
		const pontas = 5;
		const rExt = 0.24;
		const rInt = 0.1;
		for (let i = 0; i < pontas * 2; i++) {
			const ang = (i * Math.PI) / pontas + Math.PI / 2;
			const r = i % 2 === 0 ? rExt : rInt;
			const x = Math.cos(ang) * r;
			const y = Math.sin(ang) * r;
			if (i === 0) shape.moveTo(x, y);
			else shape.lineTo(x, y);
		}
		shape.closePath();
		const geo = new THREE.ExtrudeGeometry(shape, extrudeCfg);
		geo.center();
		grupo.add(new THREE.Mesh(geo, material));
		return grupo;
	}

	if (emblema === 'chama') {
		const shape = new THREE.Shape();
		shape.moveTo(0, -0.24);
		shape.bezierCurveTo(0.22, -0.22, 0.24, 0.02, 0.04, 0.26);
		shape.bezierCurveTo(0.06, 0.12, -0.02, 0.06, -0.04, 0.16);
		shape.bezierCurveTo(-0.22, 0.02, -0.22, -0.22, 0, -0.24);
		const geo = new THREE.ExtrudeGeometry(shape, extrudeCfg);
		geo.center();
		grupo.add(new THREE.Mesh(geo, material));
		return grupo;
	}

	if (emblema === 'barraca') {
		const shape = new THREE.Shape();
		shape.moveTo(0, 0.24);
		shape.lineTo(0.26, -0.2);
		shape.lineTo(0.09, -0.2);
		shape.lineTo(0, -0.02);
		shape.lineTo(-0.09, -0.2);
		shape.lineTo(-0.26, -0.2);
		shape.closePath();
		const geo = new THREE.ExtrudeGeometry(shape, extrudeCfg);
		geo.center();
		grupo.add(new THREE.Mesh(geo, material));
		return grupo;
	}

	// Igreja: corpo + telhado + cruz
	const corpo = new THREE.Shape();
	corpo.moveTo(-0.2, -0.2);
	corpo.lineTo(0.2, -0.2);
	corpo.lineTo(0.2, 0.02);
	corpo.lineTo(0, 0.16);
	corpo.lineTo(-0.2, 0.02);
	corpo.closePath();
	const geoCorpo = new THREE.ExtrudeGeometry(corpo, extrudeCfg);
	geoCorpo.translate(0, 0, -0.028);
	grupo.add(new THREE.Mesh(geoCorpo, material));

	const cruzV = new THREE.BoxGeometry(0.048, 0.16, 0.06);
	const mV = new THREE.Mesh(cruzV, material);
	mV.position.set(0, 0.22, 0);
	grupo.add(mV);

	const cruzH = new THREE.BoxGeometry(0.14, 0.042, 0.06);
	const mH = new THREE.Mesh(cruzH, material);
	mH.position.set(0, 0.24, 0);
	grupo.add(mH);

	return grupo;
}

type ResultadoMalhaTrofeu = {
	raiz: ThreeNS.Group;
	materiaisMetal: ThreeNS.MeshPhysicalMaterial[];
	materiaisAcento: ThreeNS.MeshStandardMaterial[];
	materiaisExclusivos: ThreeNS.MeshStandardMaterial[];
	materialPedestal: ThreeNS.MeshPhysicalMaterial | null;
	ehExclusivo: boolean;
};

/** Cache em memória dos modelos `.glb` esculpidos no Sculta (evita baixar/parsear de novo). */
const cacheGlb = new Map<string, Promise<ThreeNS.Group | null>>();

function carregarTemplateGlb(url: string): Promise<ThreeNS.Group | null> {
	const existente = cacheGlb.get(url);
	if (existente) return existente;
	const promessa = carregarGLTFLoader()
		.then(
			(GLTFLoader) =>
				new Promise<ThreeNS.Group | null>((resolve) => {
					const loader = new GLTFLoader();
					loader.load(
						url,
						(gltf) => resolve(gltf.scene),
						undefined,
						() => resolve(null)
					);
				})
		)
		.catch(() => null);
	cacheGlb.set(url, promessa);
	return promessa;
}

/** Instancia um modelo 3D exclusivo `.glb` (Sculta) com materiais PBR refinados para o estúdio HDRI. */
async function construirMalhaExclusiva(
	THREE: ThreeLib,
	glbUrl: string,
	cfg: ConfigVisualHall
): Promise<ResultadoMalhaTrofeu | null> {
	const template = await carregarTemplateGlb(glbUrl);
	if (!template) return null;

	const raiz = new THREE.Group();
	const clone = template.clone(true);
	const materiaisExclusivos: ThreeNS.MeshStandardMaterial[] = [];
	const reflexo = Math.max(0.55, cfg.cores.intensidadeReflexo);

	clone.traverse((obj) => {
		if (!(obj instanceof THREE.Mesh)) return;
		obj.geometry = obj.geometry.clone();
		const origem = Array.isArray(obj.material) ? obj.material[0] : obj.material;
		if (origem instanceof THREE.MeshStandardMaterial) {
			const nome = origem.name || '';
			const ehEsmalte = nome.includes('enamel') || nome.includes('obsidian');
			const ehCromo = nome.includes('silver') || nome.includes('chrome') || nome.includes('platinum');
			const ehAcento = nome.includes('accent');
			const novoMat = new THREE.MeshPhysicalMaterial({
				color: origem.color.clone(),
				metalness: origem.metalness,
				roughness: origem.roughness,
				emissive: origem.emissive.clone(),
				emissiveIntensity: ehAcento
					? Math.max(0.35, origem.emissiveIntensity) * Math.max(0.6, cfg.luzes.bloom)
					: origem.emissiveIntensity,
				clearcoat: ehEsmalte ? 0.92 : ehCromo ? 0.35 : 0.18,
				clearcoatRoughness: ehEsmalte ? 0.08 : 0.18,
				envMapIntensity: (ehCromo ? 1.55 : ehEsmalte ? 1.25 : 1.35) * reflexo
			});
			novoMat.name = nome;
			obj.material = novoMat;
			materiaisExclusivos.push(novoMat);
		} else if (origem) {
			obj.material = origem.clone();
		}
	});

	raiz.add(clone);
	return {
		raiz,
		materiaisMetal: [],
		materiaisAcento: [],
		materiaisExclusivos,
		materialPedestal: null,
		ehExclusivo: true
	};
}

/** Constrói a escultura 3D completa do troféu + pedestal (genérico procedural ou exclusivo `.glb`). */
function construirMalhaTrofeu(
	THREE: ThreeLib,
	forma: Forma,
	emblema: Emblema,
	metal: Metal,
	cfg: ConfigVisualHall
): ResultadoMalhaTrofeu {
	const raiz = new THREE.Group();
	const cores = coresDoMetal3D(metal, cfg.cores.destaque);

	const matMetal = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color(cores.base),
		metalness: cfg.cores.metalicidade,
		roughness: cfg.cores.rugosidade,
		clearcoat: 0.45,
		clearcoatRoughness: Math.max(0.08, cfg.cores.rugosidade * 0.6),
		envMapIntensity: 1.35 * Math.max(0.5, cfg.cores.intensidadeReflexo),
		emissive: new THREE.Color(cores.emissivo),
		emissiveIntensity: 0.08 * cfg.luzes.bloom
	});

	const matAcento = new THREE.MeshStandardMaterial({
		color: new THREE.Color(cores.acento),
		metalness: Math.min(1, cfg.cores.metalicidade + 0.04),
		roughness: Math.min(0.92, cfg.cores.rugosidade + 0.1),
		envMapIntensity: 1.2 * Math.max(0.5, cfg.cores.intensidadeReflexo)
	});

	const matGravura = new THREE.MeshStandardMaterial({
		color: new THREE.Color(misturarHex(cores.gravura, cores.base, 0.28)),
		metalness: Math.min(1, cfg.cores.metalicidade * 0.78),
		roughness: Math.min(0.75, cfg.cores.rugosidade + 0.12),
		emissive: new THREE.Color(cores.emissivo),
		emissiveIntensity: 0.06,
		envMapIntensity: 1.15
	});

	const matPedestal = new THREE.MeshPhysicalMaterial({
		color: new THREE.Color(misturarHex(cfg.cores.fundoSecundario, '#18090c', 0.45)),
		metalness: 0.25,
		roughness: 0.22,
		clearcoat: 0.75,
		clearcoatRoughness: 0.18,
		envMapIntensity: 0.9
	});

	// ---- Pedestal escultural compartilhado (base octogonal chanfrada + aro dourado) ----
	const pedestalGrupo = new THREE.Group();
	const baseInf = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.24, 24), matPedestal);
	baseInf.position.y = -1.22;
	pedestalGrupo.add(baseInf);

	const baseSup = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.74, 0.18, 24), matPedestal);
	baseSup.position.y = -1.02;
	pedestalGrupo.add(baseSup);

	const aroSup = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.028, 14, 48), matMetal);
	aroSup.rotation.x = Math.PI / 2;
	aroSup.position.y = -0.93;
	pedestalGrupo.add(aroSup);

	const aroBase = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.022, 12, 48), matAcento);
	aroBase.rotation.x = Math.PI / 2;
	aroBase.position.y = -1.32;
	pedestalGrupo.add(aroBase);

	raiz.add(pedestalGrupo);

	const materiaisMetal = [matMetal];
	const materiaisAcento = [matAcento, matGravura];

	if (forma === 'taca') {
		// Perfil torneado de taça real (LatheGeometry)
		const pontos: ThreeNS.Vector2[] = [
			new THREE.Vector2(0.001, -0.92),
			new THREE.Vector2(0.46, -0.92),
			new THREE.Vector2(0.44, -0.82),
			new THREE.Vector2(0.32, -0.74),
			new THREE.Vector2(0.16, -0.62),
			new THREE.Vector2(0.12, -0.44),
			new THREE.Vector2(0.18, -0.34),
			new THREE.Vector2(0.13, -0.24),
			new THREE.Vector2(0.16, -0.1),
			new THREE.Vector2(0.48, 0.14),
			new THREE.Vector2(0.65, 0.56),
			new THREE.Vector2(0.73, 1.04),
			new THREE.Vector2(0.79, 1.15),
			new THREE.Vector2(0.74, 1.18),
			new THREE.Vector2(0.64, 1.02),
			new THREE.Vector2(0.5, 0.42),
			new THREE.Vector2(0.14, 0.04),
			new THREE.Vector2(0.001, 0.02)
		];
		const tacaGeo = new THREE.LatheGeometry(pontos, 40);
		const tacaMesh = new THREE.Mesh(tacaGeo, matMetal);
		raiz.add(tacaMesh);

		// Anéis decorativos no cálice
		const anelCintura = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.032, 14, 32), matAcento);
		anelCintura.rotation.x = Math.PI / 2;
		anelCintura.position.y = -0.34;
		raiz.add(anelCintura);

		const anelBoca = new THREE.Mesh(new THREE.TorusGeometry(0.755, 0.026, 14, 48), matMetal);
		anelBoca.rotation.x = Math.PI / 2;
		anelBoca.position.y = 1.15;
		raiz.add(anelBoca);

		// Alças laterais esculturais em TubeGeometry
		for (const lado of [-1, 1]) {
			const curva = new THREE.CatmullRomCurve3([
				new THREE.Vector3(lado * 0.69, 0.96, 0),
				new THREE.Vector3(lado * 1.08, 0.95, 0),
				new THREE.Vector3(lado * 1.12, 0.58, 0),
				new THREE.Vector3(lado * 0.92, 0.26, 0),
				new THREE.Vector3(lado * 0.46, 0.15, 0)
			]);
			const alcaGeo = new THREE.TubeGeometry(curva, 28, 0.055, 14, false);
			raiz.add(new THREE.Mesh(alcaGeo, matAcento));
		}

		// Emblema em alto-relevo na frente do cálice
		const emb = criarEmblema3D(THREE, emblema, matGravura);
		emb.position.set(0, 0.56, 0.64);
		emb.scale.setScalar(0.95);
		raiz.add(emb);
	} else if (forma === 'medalha') {
		// Haste de suporte sobre o pedestal
		const suporte = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.42, 20), matAcento);
		suporte.position.y = -0.72;
		raiz.add(suporte);

		// Fita em V no topo (vermelho Eagles / acento customizado)
		const matFita = new THREE.MeshPhysicalMaterial({
			color: new THREE.Color(cfg.cores.cortina),
			roughness: 0.48,
			metalness: 0.12,
			clearcoat: 0.2
		});
		const fitaE = new THREE.Shape();
		fitaE.moveTo(-0.46, 1.24);
		fitaE.lineTo(-0.14, 1.24);
		fitaE.lineTo(0.06, 0.44);
		fitaE.lineTo(-0.22, 0.44);
		fitaE.closePath();
		const geoFitaE = new THREE.ExtrudeGeometry(fitaE, {
			depth: 0.05,
			bevelEnabled: true,
			bevelSize: 0.01,
			bevelThickness: 0.01
		});
		geoFitaE.translate(0, 0, -0.025);
		const meshFitaE = new THREE.Mesh(geoFitaE, matFita);
		meshFitaE.position.z = -0.03;
		raiz.add(meshFitaE);

		const meshFitaD = meshFitaE.clone();
		meshFitaD.scale.x = -1;
		meshFitaD.position.z = 0.02;
		raiz.add(meshFitaD);

		// Argola de conexão
		const argola = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 12, 28), matMetal);
		argola.position.y = 0.54;
		raiz.add(argola);

		// Disco da medalha com bordas chanfradas
		const discoShape = new THREE.Shape();
		discoShape.absarc(0, 0, 0.68, 0, Math.PI * 2, false);
		const discoGeo = new THREE.ExtrudeGeometry(discoShape, {
			depth: 0.11,
			curveSegments: 44,
			bevelEnabled: true,
			bevelThickness: 0.035,
			bevelSize: 0.035,
			bevelSegments: 4
		});
		discoGeo.center();
		const disco = new THREE.Mesh(discoGeo, matMetal);
		disco.position.y = -0.06;
		raiz.add(disco);

		// Aros fresados frente e verso
		for (const zLado of [-1, 1]) {
			const aro = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.026, 12, 48), matAcento);
			aro.position.set(0, -0.06, zLado * 0.09);
			raiz.add(aro);

			const emb = criarEmblema3D(THREE, emblema, matGravura);
			emb.position.set(0, -0.06, zLado * 0.1);
			if (zLado < 0) emb.rotation.y = Math.PI;
			emb.scale.setScalar(1.22);
			raiz.add(emb);
		}
	} else {
		// Escudo heráldico 3D chanfrado
		const suporte = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 0.34, 20), matAcento);
		suporte.position.y = -0.77;
		raiz.add(suporte);

		const escudoShape = new THREE.Shape();
		escudoShape.moveTo(0, 1.05);
		escudoShape.lineTo(0.74, 0.78);
		escudoShape.lineTo(0.74, 0.18);
		escudoShape.bezierCurveTo(0.74, -0.35, 0.38, -0.74, 0, -0.96);
		escudoShape.bezierCurveTo(-0.38, -0.74, -0.74, -0.35, -0.74, 0.18);
		escudoShape.lineTo(-0.74, 0.78);
		escudoShape.closePath();

		const escudoGeo = new THREE.ExtrudeGeometry(escudoShape, {
			depth: 0.13,
			curveSegments: 24,
			bevelEnabled: true,
			bevelThickness: 0.055,
			bevelSize: 0.045,
			bevelSegments: 4
		});
		escudoGeo.center();
		const escudoMesh = new THREE.Mesh(escudoGeo, matMetal);
		escudoMesh.position.y = 0.2;
		raiz.add(escudoMesh);

		// Placa interna rebaixada em veludo escuro + aro interno
		const internoShape = new THREE.Shape();
		internoShape.moveTo(0, 0.8);
		internoShape.lineTo(0.54, 0.59);
		internoShape.lineTo(0.54, 0.15);
		internoShape.bezierCurveTo(0.54, -0.25, 0.27, -0.54, 0, -0.7);
		internoShape.bezierCurveTo(-0.27, -0.54, -0.54, -0.25, -0.54, 0.15);
		internoShape.lineTo(-0.54, 0.59);
		internoShape.closePath();
		const internoGeo = new THREE.ExtrudeGeometry(internoShape, {
			depth: 0.03,
			bevelEnabled: true,
			bevelThickness: 0.014,
			bevelSize: 0.012,
			bevelSegments: 2
		});
		internoGeo.center();
		const internoMesh = new THREE.Mesh(internoGeo, matPedestal);
		internoMesh.position.set(0, 0.2, 0.115);
		raiz.add(internoMesh);

		const emb = criarEmblema3D(THREE, emblema, matMetal);
		emb.position.set(0, 0.22, 0.175);
		emb.scale.setScalar(1.3);
		raiz.add(emb);
	}

	return {
		raiz,
		materiaisMetal,
		materiaisAcento,
		materiaisExclusivos: [],
		materialPedestal: matPedestal,
		ehExclusivo: false
	};
}

async function resolverMalhaTrofeu(
	THREE: ThreeLib,
	forma: Forma,
	emblema: Emblema,
	metal: Metal,
	cfg: ConfigVisualHall
): Promise<ResultadoMalhaTrofeu> {
	const exclusivo = modeloExclusivoDaForma(forma);
	if (exclusivo) {
		const carregado = await construirMalhaExclusiva(THREE, exclusivo.glbUrl, cfg);
		if (carregado) return carregado;
	}
	return construirMalhaTrofeu(THREE, forma, emblema, metal, cfg);
}

function descartarGrupo(THREE: ThreeLib, grupo: ThreeNS.Object3D) {
	grupo.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			obj.geometry.dispose();
			if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
			else obj.material.dispose();
		}
	});
}

/**
 * Monta a cena 3D completa do troféu no `<canvas>` fornecido.
 * Retorna `null` se WebGL não estiver disponível (o componente faz fallback automático).
 */
export async function montarCenaTrofeu3D(
	canvas: HTMLCanvasElement,
	inicial: ParametrosTrofeu3D
): Promise<ControladorTrofeu3D | null> {
	if (!suportaWebGL()) return null;
	const THREE = await carregarThree();
	const perfil = resolverPerfilGrafico(
		inicial.config.efeitos3d.qualidade,
		detectarCapacidadeNavegador()
	);
	const rendererSeguro = criarRendererSeguro(THREE, canvas, {
		antialias: perfil.antialias,
		dprMax: perfil.dprMax,
		alpha: true
	});
	if (!rendererSeguro) return null;
	const renderer: ThreeNS.WebGLRenderer = rendererSeguro;

	const cena = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
	camera.position.set(0, 0.22, 5.1);
	camera.lookAt(0, -0.05, 0);

	let envTex = criarAmbienteEstudio(
		THREE,
		renderer,
		inicial.config.luzes.corLuz,
		inicial.config.luzes.corRecorte,
		inicial.config.cores.fundoPrimario
	);
	cena.environment = envTex;

	// ---- Iluminação cinematográfica 3 pontos ----
	const luzAmbiente = new THREE.AmbientLight(
		inicial.config.luzes.corLuz,
		inicial.config.luzes.ambiente * 0.75
	);
	cena.add(luzAmbiente);

	const luzChave = new THREE.DirectionalLight(
		inicial.config.luzes.corLuz,
		inicial.config.luzes.holofotes * 1.9
	);
	luzChave.position.set(2.4, 5.2, 4.2);
	cena.add(luzChave);

	const luzRecorte = new THREE.PointLight(
		inicial.config.luzes.corRecorte,
		inicial.config.luzes.holofotes * 6.5,
		14,
		1.6
	);
	luzRecorte.position.set(-2.8, 1.8, -2.4);
	cena.add(luzRecorte);

	const luzPiso = new THREE.PointLight(
		inicial.config.cores.destaque,
		inicial.config.luzes.bloom * 3.4,
		9,
		1.8
	);
	luzPiso.position.set(0, -1.35, 1.4);
	cena.add(luzPiso);

	// ---- Feixe volumétrico superior ----
	const feixeGeo = new THREE.ConeGeometry(1.75, 4.2, 32, 1, true);
	const feixeMat = criarMaterialFeixeVolumetrico(
		THREE,
		inicial.config.luzes.corLuz,
		inicial.config.luzes.feixesVolumetricos ? 0.22 * inicial.config.luzes.holofotes : 0
	);
	const feixeMesh = new THREE.Mesh(feixeGeo, feixeMat);
	feixeMesh.position.set(0, 0.65, -0.25);
	cena.add(feixeMesh);

	// ---- Anel luminoso refletivo sob o pedestal ----
	const haloGeo = new THREE.RingGeometry(0.76, 1.32, 48);
	const haloMat = new THREE.MeshBasicMaterial({
		color: new THREE.Color(inicial.config.cores.destaque),
		transparent: true,
		opacity: 0.22 * inicial.config.luzes.bloom,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		depthWrite: false
	});
	const haloPiso = new THREE.Mesh(haloGeo, haloMat);
	haloPiso.rotation.x = -Math.PI / 2;
	haloPiso.position.y = -1.33;
	cena.add(haloPiso);

	// ---- Holoprojetor Jedi 3D (anéis holográficos sob e ao redor do troféu no cenário Star Wars) ----
	const holoAtivoInicial =
		inicial.config.efeitos3d.cenarioTema === 'star-wars' &&
		inicial.config.efeitos3d.holograma > 0.02;
	const holoGrupo = new THREE.Group();
	holoGrupo.visible = holoAtivoInicial;
	const holoAnelGeo1 = new THREE.RingGeometry(1.06, 1.12, 48);
	const holoAnelGeo2 = new THREE.RingGeometry(1.36, 1.4, 36);
	const holoMat = new THREE.MeshBasicMaterial({
		color: new THREE.Color(inicial.config.cores.acento),
		transparent: true,
		opacity: holoAtivoInicial ? Math.min(0.65, 0.38 * inicial.config.efeitos3d.holograma) : 0,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		depthWrite: false
	});
	const holoAnel1 = new THREE.Mesh(holoAnelGeo1, holoMat);
	holoAnel1.rotation.x = -Math.PI / 2;
	holoAnel1.position.y = -1.31;
	const holoAnel2 = new THREE.Mesh(holoAnelGeo2, holoMat);
	holoAnel2.rotation.x = -Math.PI / 2;
	holoAnel2.position.y = -1.29;
	const holoCilindroGeo = new THREE.CylinderGeometry(1.08, 1.14, 2.75, 24, 1, true);
	const holoCilindroMat = new THREE.MeshBasicMaterial({
		color: new THREE.Color(inicial.config.cores.acento),
		wireframe: true,
		transparent: true,
		opacity: holoAtivoInicial ? Math.min(0.18, 0.09 * inicial.config.efeitos3d.holograma) : 0,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});
	const holoCilindro = new THREE.Mesh(holoCilindroGeo, holoCilindroMat);
	holoCilindro.position.y = 0.05;
	holoGrupo.add(holoAnel1, holoAnel2, holoCilindro);
	cena.add(holoGrupo);

	// ---- Partículas 3D orbitando o troféu ----
	const MAX_PARTICULAS = Math.round(70 * perfil.particulasMult);
	const posicoes = new Float32Array(MAX_PARTICULAS * 3);
	const tamanhos = new Float32Array(MAX_PARTICULAS);
	const fases = new Float32Array(MAX_PARTICULAS);
	const misturas = new Float32Array(MAX_PARTICULAS);
	const raiosOrbita = new Float32Array(MAX_PARTICULAS);
	const velocidadesY = new Float32Array(MAX_PARTICULAS);

	for (let i = 0; i < MAX_PARTICULAS; i++) {
		const ang = (i / Math.max(1, MAX_PARTICULAS)) * Math.PI * 2 + (i % 7) * 0.4;
		const r = 0.95 + ((i * 37) % 100) / 85;
		raiosOrbita[i] = r;
		posicoes[i * 3] = Math.cos(ang) * r;
		posicoes[i * 3 + 1] = -1.25 + ((i * 53) % 100) / 38;
		posicoes[i * 3 + 2] = Math.sin(ang) * r;
		tamanhos[i] = 0.08 + (i % 5) * 0.038;
		fases[i] = (i * 0.618) % 1;
		misturas[i] = (i % 10) / 10;
		velocidadesY[i] = 0.14 + (i % 6) * 0.045;
	}
	const partGeo = new THREE.BufferGeometry();
	partGeo.setAttribute('position', new THREE.BufferAttribute(posicoes, 3));
	partGeo.setAttribute('aSize', new THREE.BufferAttribute(tamanhos, 1));
	partGeo.setAttribute('aPhase', new THREE.BufferAttribute(fases, 1));
	partGeo.setAttribute('aMix', new THREE.BufferAttribute(misturas, 1));
	const partMat = criarMaterialParticulasGPU(
		THREE,
		inicial.config.cores.destaque,
		inicial.config.cores.brilho,
		inicial.config.cores.acento
	);
	partMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
	partMat.uniforms.uStyle.value = indiceEstiloParticulas(inicial.config.particulas.estilo);
	const particulas = new THREE.Points(partGeo, partMat);
	cena.add(particulas);

	// ---- Pivô do troféu ----
	const pivo = new THREE.Group();
	cena.add(pivo);

	let estado = inicial;
	let assinaturaEnv = `${inicial.config.luzes.corLuz}|${inicial.config.luzes.corRecorte}|${inicial.config.cores.fundoPrimario}`;
	let assinaturaMalha = `${inicial.forma}|${inicial.emblema}|${inicial.metal}|${inicial.config.cores.cortina}`;
	let geracaoMalha = 0;
	let trofeuAtual = await resolverMalhaTrofeu(
		THREE,
		inicial.forma,
		inicial.emblema,
		inicial.metal,
		inicial.config
	);
	pivo.add(trofeuAtual.raiz);

	// ---- Controle 360° tátil + mouse com inércia ----
	let rotY = 0;
	let rotX = 0.08;
	let velY = 0;
	let velX = 0;
	let escalaEntrada = 1;
	let alvoEscalaEntrada = 1;
	let arrastando = false;
	let pointerIdAtivo: number | null = null;
	let ultimoX = 0;
	let ultimoY = 0;

	const aoBaixar = (e: PointerEvent) => {
		if (!estado.config.efeitos3d.orbitarTrofeu || estado.calmo) return;
		if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
		arrastando = true;
		pointerIdAtivo = e.pointerId;
		ultimoX = e.clientX;
		ultimoY = e.clientY;
		velY = 0;
		velX = 0;
		canvas.setPointerCapture?.(e.pointerId);
		e.stopPropagation();
	};

	const aoMover = (e: PointerEvent) => {
		if (!arrastando || e.pointerId !== pointerIdAtivo) return;
		const dx = e.clientX - ultimoX;
		const dy = e.clientY - ultimoY;
		ultimoX = e.clientX;
		ultimoY = e.clientY;
		rotY += dx * 0.0115;
		rotX = Math.max(-0.48, Math.min(0.55, rotX + dy * 0.0085));
		velY = dx * 0.01;
		velX = dy * 0.006;
		e.stopPropagation();
	};

	const aoSoltar = (e: PointerEvent) => {
		if (!arrastando || e.pointerId !== pointerIdAtivo) return;
		arrastando = false;
		pointerIdAtivo = null;
		try {
			canvas.releasePointerCapture?.(e.pointerId);
		} catch {
			// Ignora caso o elemento tenha perdido captura.
		}
	};

	canvas.addEventListener('pointerdown', aoBaixar);
	canvas.addEventListener('pointermove', aoMover);
	canvas.addEventListener('pointerup', aoSoltar);
	canvas.addEventListener('pointercancel', aoSoltar);

	// ---- Loop adaptativo ----
	let raf = 0;
	let ultimoTempo = 0;
	let tempoTotal = 0;
	let visivel = true;
	let destruido = false;
	let dprFator = 1;

	const monitorFps = criarMonitorFps((fator) => {
		dprFator = fator;
		const p = resolverPerfilGrafico(
			estado.config.efeitos3d.qualidade,
			detectarCapacidadeNavegador()
		);
		const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, p.dprMax) * dprFator);
		renderer.setPixelRatio(dpr);
		partMat.uniforms.uPixelRatio.value = dpr;
	});

	function renderizarUnicoQuadro() {
		if (destruido) return;
		pivo.rotation.set(rotX, rotY, 0);
		pivo.scale.setScalar(escalaEntrada);
		if (!estado.calmo && holoGrupo.visible) {
			holoAnel1.rotation.z = tempoTotal * 0.45;
			holoAnel2.rotation.z = -tempoTotal * 0.32;
			holoCilindro.rotation.y = tempoTotal * 0.18;
		}

		renderer.render(cena, camera);
	}

	function passo(agora: number) {
		raf = 0;
		if (destruido || !visivel || document.hidden) return;
		const dt = ultimoTempo ? Math.min(0.05, Math.max(0.004, (agora - ultimoTempo) / 1000)) : 0.016;
		ultimoTempo = agora;
		monitorFps.registrar(dt);

		const cfg = estado.config;
		const ritmo = cfg.tempos.velocidadeGeral;
		tempoTotal += dt * ritmo;

		if (!arrastando) {
			rotY += velY;
			rotX = Math.max(-0.48, Math.min(0.55, rotX + velX));
			velY *= Math.pow(0.92, dt * 60);
			velX *= Math.pow(0.9, dt * 60);
			if (!estado.calmo && cfg.efeitos3d.rotacaoAutomatica) {
				rotY += cfg.efeitos3d.velocidadeRotacao * dt * ritmo;
			}
			// Suave retorno de inclinação vertical para o ângulo heróico
			rotX += (0.08 - rotX) * Math.min(1, dt * 1.4);
		}

		// Suavização da entrada
		escalaEntrada += (alvoEscalaEntrada - escalaEntrada) * Math.min(1, dt * 7.5);
		const flutuacao = estado.calmo
			? 0
			: Math.sin(tempoTotal * 1.65) * 0.045 * cfg.efeitos3d.profundidade;
		pivo.position.y = flutuacao;
		pivo.rotation.set(rotX, rotY, 0);
		pivo.scale.setScalar(escalaEntrada);

		// Respiração sutil da câmera
		const camAmp = estado.calmo ? 0 : cfg.efeitos3d.cameraDinamica;
		camera.position.x = Math.sin(tempoTotal * 0.45) * 0.16 * camAmp;
		camera.position.y = 0.22 + Math.cos(tempoTotal * 0.35) * 0.07 * camAmp;
		camera.lookAt(0, -0.04, 0);

		// Luz de recorte orbitando suavemente para realçar chanfros metálicos
		const angLuz = tempoTotal * 0.55 * cfg.luzes.velocidadeLuzes;
		luzRecorte.position.x = Math.cos(angLuz) * 2.9;
		luzRecorte.position.z = Math.sin(angLuz) * 2.6 - 0.8;

		feixeMat.uniforms.uTime.value = tempoTotal * cfg.luzes.velocidadeLuzes;
		feixeMat.uniforms.uPulse.value = 0.9 + 0.1 * Math.sin(tempoTotal * 1.8);

		// Partículas 3D subindo em espiral suave
		const densidade = Math.max(0, Math.min(2, cfg.particulas.densidade));
		const qtdVisivel = Math.min(
			MAX_PARTICULAS,
			Math.round(MAX_PARTICULAS * Math.min(1, densidade))
		);
		partGeo.setDrawRange(0, estado.calmo ? 0 : qtdVisivel);
		if (!estado.calmo && qtdVisivel > 0) {
			const posAttr = partGeo.getAttribute('position') as ThreeNS.BufferAttribute;
			const arr = posAttr.array as Float32Array;
			for (let i = 0; i < qtdVisivel; i++) {
				const idx = i * 3;
				const novoY = arr[idx + 1]! + velocidadesY[i]! * dt * ritmo;
				arr[idx + 1] = novoY > 1.55 ? -1.35 : novoY;
				const ang = tempoTotal * 0.22 + fases[i]! * Math.PI * 2;
				arr[idx] = Math.cos(ang) * raiosOrbita[i]!;
				arr[idx + 2] = Math.sin(ang) * raiosOrbita[i]!;
			}
			posAttr.needsUpdate = true;
			partMat.uniforms.uTime.value = tempoTotal;
		}

		if (!estado.calmo && holoGrupo.visible) {
			holoAnel1.rotation.z = tempoTotal * 0.45;
			holoAnel2.rotation.z = -tempoTotal * 0.32;
			holoCilindro.rotation.y = tempoTotal * 0.18;
		}

		renderer.render(cena, camera);
		if (!estado.calmo) {
			raf = requestAnimationFrame(passo);
		}
	}

	function garantirLoop() {
		if (destruido || !visivel || document.hidden) return;
		if (estado.calmo) {
			renderizarUnicoQuadro();
			return;
		}
		if (!raf) {
			ultimoTempo = 0;
			raf = requestAnimationFrame(passo);
		}
	}

	const aoVisibilidadeDoc = () => {
		if (document.hidden) {
			if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
		} else {
			garantirLoop();
		}
	};
	document.addEventListener('visibilitychange', aoVisibilidadeDoc);

	function redimensionar(largura: number, altura: number) {
		if (destruido || largura <= 0 || altura <= 0) return;
		const p = resolverPerfilGrafico(
			estado.config.efeitos3d.qualidade,
			detectarCapacidadeNavegador()
		);
		const dpr = Math.max(0.75, Math.min(window.devicePixelRatio || 1, p.dprMax) * dprFator);
		renderer.setPixelRatio(dpr);
		renderer.setSize(largura, altura, false);
		camera.aspect = largura / altura;
		camera.updateProjectionMatrix();
		partMat.uniforms.uPixelRatio.value = dpr;
		renderizarUnicoQuadro();
	}

	function atualizar(novo: ParametrosTrofeu3D) {
		if (destruido) return;
		estado = novo;
		const cfg = novo.config;

		// Atualiza malha se forma/emblema/metal/cor da fita mudaram
		const novaAssMalha = `${novo.forma}|${novo.emblema}|${novo.metal}|${cfg.cores.cortina}`;
		if (novaAssMalha !== assinaturaMalha) {
			assinaturaMalha = novaAssMalha;
			const minhaGeracao = ++geracaoMalha;
			const exclusivo = modeloExclusivoDaForma(novo.forma);
			if (exclusivo) {
				void resolverMalhaTrofeu(THREE, novo.forma, novo.emblema, novo.metal, cfg).then(
					(novaMalha) => {
						if (destruido || minhaGeracao !== geracaoMalha) {
							descartarGrupo(THREE, novaMalha.raiz);
							return;
						}
						pivo.remove(trofeuAtual.raiz);
						descartarGrupo(THREE, trofeuAtual.raiz);
						trofeuAtual = novaMalha;
						pivo.add(trofeuAtual.raiz);
						renderizarUnicoQuadro();
					}
				);
			} else {
				pivo.remove(trofeuAtual.raiz);
				descartarGrupo(THREE, trofeuAtual.raiz);
				trofeuAtual = construirMalhaTrofeu(THREE, novo.forma, novo.emblema, novo.metal, cfg);
				pivo.add(trofeuAtual.raiz);
			}
		} else if (trofeuAtual.ehExclusivo) {
			const reflexo = Math.max(0.55, cfg.cores.intensidadeReflexo);
			for (const m of trofeuAtual.materiaisExclusivos) {
				const nome = m.name || '';
				const ehCromo =
					nome.includes('silver') || nome.includes('chrome') || nome.includes('platinum');
				const ehEsmalte = nome.includes('enamel') || nome.includes('obsidian');
				m.envMapIntensity = (ehCromo ? 1.55 : ehEsmalte ? 1.25 : 1.35) * reflexo;
				if (nome.includes('accent')) {
					m.emissiveIntensity = 0.55 * Math.max(0.6, cfg.luzes.bloom);
				}
			}
		} else {
			// Atualização ao vivo de cores e propriedades PBR sem recriar geometria!
			const cores = coresDoMetal3D(novo.metal, cfg.cores.destaque);
			for (const m of trofeuAtual.materiaisMetal) {
				m.color.set(cores.base);
				m.metalness = cfg.cores.metalicidade;
				m.roughness = cfg.cores.rugosidade;
				m.clearcoatRoughness = Math.max(0.08, cfg.cores.rugosidade * 0.6);
				m.envMapIntensity = 1.35 * Math.max(0.5, cfg.cores.intensidadeReflexo);
				m.emissive.set(cores.emissivo);
				m.emissiveIntensity = 0.08 * cfg.luzes.bloom;
			}
			for (const m of trofeuAtual.materiaisAcento) {
				m.metalness = Math.min(1, cfg.cores.metalicidade);
				m.roughness = Math.min(0.92, cfg.cores.rugosidade + 0.12);
				m.envMapIntensity = 1.1 * Math.max(0.5, cfg.cores.intensidadeReflexo);
			}
			trofeuAtual.materialPedestal?.color.set(
				misturarHex(cfg.cores.fundoSecundario, '#18090c', 0.45)
			);
		}

		// Recompila HDRI de estúdio apenas se as cores das luzes mudaram
		const novaAssEnv = `${cfg.luzes.corLuz}|${cfg.luzes.corRecorte}|${cfg.cores.fundoPrimario}`;
		if (novaAssEnv !== assinaturaEnv) {
			assinaturaEnv = novaAssEnv;
			const novoEnv = criarAmbienteEstudio(
				THREE,
				renderer,
				cfg.luzes.corLuz,
				cfg.luzes.corRecorte,
				cfg.cores.fundoPrimario
			);
			cena.environment = novoEnv;
			envTex.dispose();
			envTex = novoEnv;
		}

		luzAmbiente.color.set(cfg.luzes.corLuz);
		luzAmbiente.intensity = cfg.luzes.ambiente * 0.75;
		luzChave.color.set(cfg.luzes.corLuz);
		luzChave.intensity = cfg.luzes.holofotes * 1.9;
		luzRecorte.color.set(cfg.luzes.corRecorte);
		luzRecorte.intensity = cfg.luzes.holofotes * 6.5;
		luzPiso.color.set(cfg.cores.destaque);
		luzPiso.intensity = cfg.luzes.bloom * 3.4;

		feixeMat.uniforms.uColor.value.set(cfg.luzes.corLuz);
		feixeMat.uniforms.uOpacity.value = cfg.luzes.feixesVolumetricos
			? 0.22 * cfg.luzes.holofotes
			: 0;
		haloMat.color.set(cfg.cores.destaque);
		haloMat.opacity = 0.22 * cfg.luzes.bloom;

		const ehSw = cfg.efeitos3d.cenarioTema === 'star-wars' && cfg.efeitos3d.holograma > 0.02;
		holoGrupo.visible = ehSw;
		holoMat.color.set(cfg.cores.acento);
		holoMat.opacity = ehSw ? Math.min(0.65, 0.38 * cfg.efeitos3d.holograma) : 0;
		holoCilindroMat.color.set(cfg.cores.acento);
		holoCilindroMat.opacity = ehSw ? Math.min(0.18, 0.09 * cfg.efeitos3d.holograma) : 0;

		partMat.uniforms.uColorA.value.set(cfg.cores.destaque);
		partMat.uniforms.uColorB.value.set(cfg.cores.brilho);
		partMat.uniforms.uColorC.value.set(cfg.cores.acento);
		partMat.uniforms.uStyle.value = indiceEstiloParticulas(cfg.particulas.estilo);
		partMat.uniforms.uOpacity.value = Math.min(1, 0.55 + cfg.particulas.densidade * 0.35);

		if (novo.calmo && raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		}
		garantirLoop();
	}

	function aplicarImpulsoEntrada(direcao: -1 | 0 | 1 = 0) {
		if (estado.calmo) return;
		escalaEntrada = 0.76;
		alvoEscalaEntrada = 1;
		velY = (direcao === 0 ? 1 : direcao) * 0.12;
	}

	function resetarAngulo() {
		rotY = 0;
		rotX = 0.08;
		velY = 0;
		velX = 0;
		renderizarUnicoQuadro();
	}

	function definirVisivel(v: boolean) {
		visivel = v;
		if (!visivel && raf) {
			cancelAnimationFrame(raf);
			raf = 0;
		} else if (visivel) {
			garantirLoop();
		}
	}

	function destruir() {
		destruido = true;
		if (raf) cancelAnimationFrame(raf);
		document.removeEventListener('visibilitychange', aoVisibilidadeDoc);
		canvas.removeEventListener('pointerdown', aoBaixar);
		canvas.removeEventListener('pointermove', aoMover);
		canvas.removeEventListener('pointerup', aoSoltar);
		canvas.removeEventListener('pointercancel', aoSoltar);
		descartarGrupo(THREE, trofeuAtual.raiz);
		feixeGeo.dispose();
		feixeMat.dispose();
		haloGeo.dispose();
		haloMat.dispose();
		holoAnelGeo1.dispose();
		holoAnelGeo2.dispose();
		holoCilindroGeo.dispose();
		holoMat.dispose();
		holoCilindroMat.dispose();
		partGeo.dispose();
		partMat.dispose();
		envTex.dispose();
		renderer.dispose();
	}

	redimensionar(canvas.clientWidth || 240, canvas.clientHeight || 240);
	garantirLoop();

	return {
		atualizar,
		redimensionar,
		resetarAngulo,
		definirVisivel,
		aplicarImpulsoEntrada,
		destruir
	};
}
