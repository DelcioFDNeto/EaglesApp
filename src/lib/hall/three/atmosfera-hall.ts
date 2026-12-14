/**
 * Camada atmosférica WebGL ultraleve para o fundo da Estante de Troféus e dos Cards do
 * Eagles Awards: nebulosa volumétrica em shader + poeira/estrelas/bokeh 3D reativos às
 * cores e luzes configuradas no Estúdio Visual.
 */
import type * as ThreeNS from 'three';
import {
	detectarCapacidadeNavegador,
	resolverPerfilGrafico,
	type ConfigVisualHall
} from '$shared/hall/visual';
import {
	carregarThree,
	criarCampoHiperespaco,
	criarMaterialNebulosaFundo,
	criarMaterialParticulasGPU,
	criarRendererSeguro,
	indiceEstiloParticulas,
	suportaWebGL
} from './ambiente';

export type ControladorAtmosfera3D = {
	atualizar: (config: ConfigVisualHall, calmo: boolean) => void;
	redimensionar: (largura: number, altura: number) => void;
	definirVisivel: (visivel: boolean) => void;
	destruir: () => void;
};

export async function montarAtmosferaHall3D(
	canvas: HTMLCanvasElement,
	configInicial: ConfigVisualHall,
	calmoInicial: boolean
): Promise<ControladorAtmosfera3D | null> {
	if (!suportaWebGL()) return null;
	const THREE = await carregarThree();
	const perfil = resolverPerfilGrafico(
		configInicial.efeitos3d.qualidade,
		detectarCapacidadeNavegador()
	);
	const rendererSeguro = criarRendererSeguro(THREE, canvas, {
		antialias: false,
		dprMax: Math.min(1.25, perfil.dprMax),
		alpha: true
	});
	if (!rendererSeguro) return null;
	const renderer: ThreeNS.WebGLRenderer = rendererSeguro;

	const cena = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 30);
	camera.position.set(0, 0, 6);

	// Plano de fundo com shader volumétrico de névoa/luz
	const fundoGeo = new THREE.PlaneGeometry(16, 10);
	const fundoMat = criarMaterialNebulosaFundo(
		THREE,
		configInicial.cores.fundoPrimario,
		configInicial.cores.fundoSecundario,
		configInicial.luzes.corLuz,
		configInicial.cores.acento
	);
	const fundoMesh = new THREE.Mesh(fundoGeo, fundoMat);
	fundoMesh.position.z = -3;
	cena.add(fundoMesh);

	// Partículas 3D flutuantes
	const MAX = Math.round(64 * perfil.particulasMult);
	const pos = new Float32Array(MAX * 3);
	const tam = new Float32Array(MAX);
	const fas = new Float32Array(MAX);
	const mix = new Float32Array(MAX);
	const velY = new Float32Array(MAX);

	for (let i = 0; i < MAX; i++) {
		pos[i * 3] = (((i * 73) % 100) / 50 - 1) * 5.2;
		pos[i * 3 + 1] = (((i * 41) % 100) / 50 - 1) * 3.2;
		pos[i * 3 + 2] = -1.6 + ((i * 29) % 100) / 45;
		tam[i] = 0.08 + (i % 5) * 0.04;
		fas[i] = (i * 0.37) % 1;
		mix[i] = (i % 10) / 10;
		velY[i] = 0.09 + (i % 6) * 0.032;
	}
	const partGeo = new THREE.BufferGeometry();
	partGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	partGeo.setAttribute('aSize', new THREE.BufferAttribute(tam, 1));
	partGeo.setAttribute('aPhase', new THREE.BufferAttribute(fas, 1));
	partGeo.setAttribute('aMix', new THREE.BufferAttribute(mix, 1));
	const partMat = criarMaterialParticulasGPU(
		THREE,
		configInicial.cores.destaque,
		configInicial.cores.brilho,
		configInicial.cores.acento
	);
	partMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
	const pontos = new THREE.Points(partGeo, partMat);
	cena.add(pontos);

	// Campo estelar de hiperespaço suave (ativo no tema Star Wars ou estilo Hiperespaço)
	const hiperespaco = criarCampoHiperespaco(
		THREE,
		Math.round(64 * perfil.particulasMult),
		configInicial.cores.acento,
		configInicial.cores.destaque,
		5.8
	);
	cena.add(hiperespaco.malha);

	let cfg = configInicial;
	let calmo = calmoInicial;
	let visivel = true;
	let destruido = false;
	let raf = 0;
	let ultimo = 0;
	let tempo = 0;

	function sincronizarUniforms() {
		fundoMat.uniforms.uBg1.value.set(cfg.cores.fundoPrimario);
		fundoMat.uniforms.uBg2.value.set(cfg.cores.fundoSecundario);
		fundoMat.uniforms.uLight.value.set(cfg.luzes.corLuz);
		fundoMat.uniforms.uAccent.value.set(cfg.cores.acento);
		fundoMat.uniforms.uFog.value = cfg.luzes.nevoaVolumetrica;
		fundoMat.uniforms.uBloom.value = cfg.luzes.bloom;
		const ehSw = cfg.efeitos3d.cenarioTema === 'star-wars';
		fundoMat.uniforms.uAlpha.value = ehSw && cfg.efeitos3d.usarAssetsTematicos ? 0.28 : 1.0;

		partMat.uniforms.uColorA.value.set(cfg.cores.destaque);
		partMat.uniforms.uColorB.value.set(cfg.cores.brilho);
		partMat.uniforms.uColorC.value.set(cfg.cores.acento);
		partMat.uniforms.uStyle.value = indiceEstiloParticulas(cfg.particulas.estilo);
		partMat.uniforms.uOpacity.value = Math.min(1, 0.35 + cfg.particulas.densidade * 0.35);

		const qtd = calmo
			? 0
			: Math.min(MAX, Math.round(MAX * Math.min(1, cfg.particulas.densidade * 0.75)));
		partGeo.setDrawRange(0, qtd);
	}

	function quadro(agora: number) {
		raf = 0;
		if (destruido || !visivel || document.hidden) return;
		const dt = ultimo ? Math.min(0.05, Math.max(0.004, (agora - ultimo) / 1000)) : 0.016;
		ultimo = agora;
		tempo += dt * cfg.tempos.velocidadeGeral;

		fundoMat.uniforms.uTime.value = tempo * cfg.luzes.velocidadeLuzes;
		partMat.uniforms.uTime.value = tempo;

		const hiperAtivo =
			(cfg.efeitos3d.cenarioTema === 'star-wars' || cfg.particulas.estilo === 'hiperespaco') &&
			cfg.efeitos3d.hiperespaco > 0.02;
		hiperespaco.atualizar(
			calmo ? 0 : dt,
			0.22 * cfg.efeitos3d.hiperespaco,
			cfg.luzes.velocidadeLuzes * cfg.tempos.velocidadeGeral,
			cfg.cores.acento,
			cfg.cores.destaque,
			hiperAtivo ? Math.min(0.85, 0.52 * cfg.efeitos3d.hiperespaco) : 0
		);

		const qtd = partGeo.drawRange.count;
		if (!calmo && qtd > 0) {
			const attr = partGeo.getAttribute('position') as ThreeNS.BufferAttribute;
			const arr = attr.array as Float32Array;
			for (let i = 0; i < qtd; i++) {
				const idx = i * 3;
				const novoY = arr[idx + 1]! + velY[i]! * dt * cfg.tempos.velocidadeGeral;
				arr[idx + 1] = novoY > 3.2 ? -3.2 : novoY;
				arr[idx] = arr[idx]! + Math.sin(tempo * 0.7 + fas[i]! * 6.28) * 0.06 * dt;
			}
			attr.needsUpdate = true;
		}

		renderer.render(cena, camera);
		if (!calmo) raf = requestAnimationFrame(quadro);
	}

	function iniciar() {
		if (destruido || !visivel || document.hidden) return;
		if (calmo) {
			renderer.render(cena, camera);
			return;
		}
		if (!raf) {
			ultimo = 0;
			raf = requestAnimationFrame(quadro);
		}
	}

	const aoVisDoc = () => {
		if (document.hidden) {
			if (raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
		} else {
			iniciar();
		}
	};
	document.addEventListener('visibilitychange', aoVisDoc);

	sincronizarUniforms();

	function redimensionar(largura: number, altura: number) {
		if (destruido || largura <= 0 || altura <= 0) return;
		renderer.setSize(largura, altura, false);
		camera.aspect = largura / altura;
		camera.updateProjectionMatrix();
		const scaleX = Math.max(1.2, camera.aspect * 1.15);
		fundoMesh.scale.set(scaleX, 1.35, 1);
		renderer.render(cena, camera);
	}

	redimensionar(canvas.clientWidth || 600, canvas.clientHeight || 400);
	iniciar();

	return {
		atualizar(novoCfg, novoCalmo) {
			cfg = novoCfg;
			calmo = novoCalmo;
			sincronizarUniforms();
			if (calmo && raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			}
			iniciar();
		},
		redimensionar,
		definirVisivel(v) {
			visivel = v;
			if (!visivel && raf) {
				cancelAnimationFrame(raf);
				raf = 0;
			} else if (visivel) {
				iniciar();
			}
		},
		destruir() {
			destruido = true;
			if (raf) cancelAnimationFrame(raf);
			document.removeEventListener('visibilitychange', aoVisDoc);
			fundoGeo.dispose();
			fundoMat.dispose();
			partGeo.dispose();
			partMat.dispose();
			hiperespaco.destruir();
			renderer.dispose();
		}
	};
}
